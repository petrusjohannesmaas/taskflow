use std::time::{SystemTime, UNIX_EPOCH};

use keepass::db::{Entry, TOTPAlgorithm};
use serde::Serialize;
use totp_rs::{Algorithm, Builder};

/// Used when an entry's settings leave a part out.
const DEFAULT_PERIOD: u64 = 30;
const DEFAULT_DIGITS: u8 = 6;
/// The digit counts a code may have.
const MIN_DIGITS: u64 = 6;
const MAX_DIGITS: u64 = 8;

/// Where an entry stores its TOTP settings.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TotpSource {
    /// One `otp` field with an `otpauth://` URL, as KeePassXC 2.7 and newer write it.
    OtpField,
    /// A `TOTP Seed` field and a `TOTP Settings` field, as older KeePassXC and the KeePass plugin write them.
    LegacyFields,
}

/// A TOTP code, ready to show or copy.
#[derive(Debug, Clone, Serialize)]
pub struct TotpCode {
    pub code: String,
    /// Seconds before the code changes.
    pub valid_for: u64,
    /// How long one code lasts, in seconds.
    pub period: u64,
    pub source: TotpSource,
}

/// The secret and settings read from an entry.
pub struct Config {
    source: TotpSource,
    secret: Vec<u8>,
    algorithm: Algorithm,
    digits: u8,
    period: u64,
}

/// Reads an entry's TOTP settings, trying the `otp` field before the older
/// fields. Returns `None` when the entry has neither.
pub fn config(entry: &Entry) -> Option<Config> {
    if let Ok(otp) = entry.get_otp()
        && let Some(secret) = decode_secret(&otp.get_secret())
    {
        return Some(Config {
            source: TotpSource::OtpField,
            secret,
            algorithm: match otp.algorithm {
                TOTPAlgorithm::Sha256 => Algorithm::SHA256,
                TOTPAlgorithm::Sha512 => Algorithm::SHA512,
                // `TOTPAlgorithm` is `#[non_exhaustive]`, so SHA1 is the fallback.
                _ => Algorithm::SHA1,
            },
            digits: clamp_digits(otp.digits),
            period: otp.period.max(1),
        });
    }

    let seed = field(entry, "TOTP Seed")?;
    let secret = decode_secret(seed)?;
    let (period, digits, algorithm) = settings(field(entry, "TOTP Settings"));

    Some(Config {
        source: TotpSource::LegacyFields,
        secret,
        algorithm,
        digits,
        period,
    })
}

impl Config {
    /// Makes the code for the current time.
    pub fn generate(&self) -> TotpCode {
        let now = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |elapsed| elapsed.as_secs());

        self.generate_at(now)
    }

    /// Makes the code for a time given in seconds since the Unix epoch.
    pub fn generate_at(&self, unix_seconds: u64) -> TotpCode {
        // `build` refuses secrets under 128 bits, but many real entries carry a
        // 10 byte seed and their sites expect the code anyway.
        let totp = Builder::new()
            .with_algorithm(self.algorithm)
            .with_digits(self.digits)
            .with_secret(self.secret.clone())
            .with_step_duration(self.period)
            .build_noncompliant();

        TotpCode {
            code: totp.generate(unix_seconds).to_string(),
            valid_for: self.period - unix_seconds % self.period,
            period: self.period,
            source: self.source,
        }
    }
}

/// Reads a field by name, ignoring case. Blank values count as missing.
fn field<'a>(entry: &'a Entry, key: &str) -> Option<&'a str> {
    entry
        .fields
        .iter()
        .find(|(name, _)| name.eq_ignore_ascii_case(key))
        .map(|(_, value)| value.as_str())
        .filter(|v| !v.trim().is_empty())
}

/// Decodes a base32 secret, ignoring spaces, dashes and padding.
fn decode_secret(encoded: &str) -> Option<Vec<u8>> {
    let cleaned: String = encoded
        .chars()
        .filter(|c| !c.is_whitespace() && !matches!(c, '=' | '-' | ' '))
        .collect();
    if cleaned.is_empty() {
        return None;
    }

    base32::decode(base32::Alphabet::Rfc4648 { padding: false }, &cleaned.to_uppercase())
}

/// Reads a `TOTP Settings` value, `period;digits;algorithm`. A missing or
/// invalid part falls back to 30, 6 and SHA1.
fn settings(raw: Option<&str>) -> (u64, u8, Algorithm) {
    let mut parts = raw
        .unwrap_or_default()
        .split(';')
        .map(str::trim)
        .filter(|part| !part.is_empty());

    let period = parts
        .next()
        .and_then(|p| p.parse().ok())
        .filter(|p| *p > 0)
        .unwrap_or(DEFAULT_PERIOD);
    let digits = parts
        .next()
        .and_then(|d| d.parse::<u8>().ok())
        .map(clamp_digits)
        .unwrap_or(DEFAULT_DIGITS);
    let algorithm = match parts.next().map(str::to_uppercase).as_deref() {
        Some("SHA256") => Algorithm::SHA256,
        Some("SHA512") => Algorithm::SHA512,
        _ => Algorithm::SHA1,
    };

    (period, digits, algorithm)
}

/// Keeps the digit count between the minimum and the maximum.
fn clamp_digits(digits: impl Into<u64>) -> u8 {
    digits.into().clamp(MIN_DIGITS, MAX_DIGITS) as u8
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settings_reads_the_period_the_digits_and_the_algorithm() {
        assert_eq!(settings(Some("60;8;SHA256")), (60, 8, Algorithm::SHA256));
        assert_eq!(settings(Some("30;6;sha512")), (30, 6, Algorithm::SHA512));
    }

    #[test]
    fn settings_falls_back_to_thirty_six_and_sha1() {
        assert_eq!(settings(None), (30, 6, Algorithm::SHA1));
        assert_eq!(settings(Some("")), (30, 6, Algorithm::SHA1));
        assert_eq!(settings(Some("45")), (45, 6, Algorithm::SHA1));
        assert_eq!(settings(Some("0;x;nonsense")), (30, 6, Algorithm::SHA1));
    }

    #[test]
    fn digits_stay_between_six_and_eight() {
        assert_eq!(clamp_digits(4u8), 6);
        assert_eq!(clamp_digits(7u8), 7);
        assert_eq!(clamp_digits(10u8), 8);
    }

    #[test]
    fn a_secret_is_read_with_spaces_dashes_padding_and_lower_case() {
        let plain = decode_secret("JBSWY3DPEHPK3PXP").unwrap();

        assert_eq!(decode_secret("jbsw y3dp-ehpk 3pxp==").unwrap(), plain);
    }

    #[test]
    fn a_blank_or_invalid_secret_is_none() {
        assert!(decode_secret("  ").is_none());
        assert!(decode_secret("not base32 !").is_none());
    }

    // The secrets and expected codes are the SHA1, SHA256 and SHA512 test values
    // in the appendix of RFC 6238, which use 8 digits and a 30 second step.
    const RFC_SHA1: &[u8] = b"12345678901234567890";
    const RFC_SHA256: &[u8] = b"12345678901234567890123456789012";
    const RFC_SHA512: &[u8] = b"1234567890123456789012345678901234567890123456789012345678901234";

    fn config_for(algorithm: Algorithm, secret: &[u8], digits: u8) -> Config {
        Config { source: TotpSource::OtpField, secret: secret.to_vec(), algorithm, digits, period: 30 }
    }

    #[test]
    fn a_code_matches_the_rfc_6238_test_values_for_every_algorithm() {
        assert_eq!(config_for(Algorithm::SHA1, RFC_SHA1, 8).generate_at(59).code, "94287082");
        assert_eq!(config_for(Algorithm::SHA256, RFC_SHA256, 8).generate_at(59).code, "46119246");
        assert_eq!(config_for(Algorithm::SHA512, RFC_SHA512, 8).generate_at(59).code, "90693936");
    }

    #[test]
    fn a_code_keeps_its_leading_zero() {
        assert_eq!(config_for(Algorithm::SHA1, RFC_SHA1, 8).generate_at(1_111_111_109).code, "07081804");
    }

    #[test]
    fn a_six_digit_code_is_the_last_six_digits_of_the_eight_digit_one() {
        assert_eq!(config_for(Algorithm::SHA1, RFC_SHA1, 6).generate_at(59).code, "287082");
    }

    #[test]
    fn the_seconds_left_count_down_to_the_next_step() {
        let config = config_for(Algorithm::SHA1, RFC_SHA1, 6);

        assert_eq!(config.generate_at(59).valid_for, 1);
        assert_eq!(config.generate_at(60).valid_for, 30);
        assert_eq!(config.generate_at(75).valid_for, 15);
    }
}
