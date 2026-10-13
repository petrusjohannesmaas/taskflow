use keepass::db::{Entry, TOTPAlgorithm};
use serde::Serialize;
use totp_rs::{Algorithm, Builder};

/// Which fields the TOTP settings came from.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TotpSource {
    /// KeePassXC 2.7 and newer: one `otp` field holding an `otpauth://` URL.
    OtpField,
    /// Older KeePassXC and the KeePass TOTP plugin: `TOTP Seed` plus `TOTP Settings`.
    LegacyFields,
}

/// A TOTP code, ready to show or copy.
#[derive(Debug, Clone, Serialize)]
pub struct TotpCode {
    /// The digits to enter.
    pub code: String,
    /// Seconds left before the code rolls over.
    pub valid_for: u64,
    /// Length of one code's life in seconds.
    pub period: u64,
    /// Which fields this entry stores its settings in.
    pub source: TotpSource,
}

/// The settings and secret read out of an entry, before a code is made from them.
pub struct Config {
    source: TotpSource,
    secret: Vec<u8>,
    algorithm: Algorithm,
    digits: u8,
    period: u64,
}

/// Reads the TOTP settings an entry already has, or `None` when it has none.
///
/// Both storage formats are tried, newest first, so no entry needs changing.
pub fn config(entry: &Entry) -> Option<Config> {
    if let Some(otp) = entry.get_otp().ok()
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
    /// Generates the code for right now.
    pub fn generate(&self) -> TotpCode {
        // `build` refuses a secret under 128 bits, which RFC 4226 recommends
        // but never requires. Plenty of real entries carry a 10 byte seed, and
        // those still produce the codes their site expects, so the check is
        // skipped rather than the entry being dropped.
        let totp = Builder::new()
            .with_algorithm(self.algorithm)
            .with_digits(self.digits)
            .with_secret(self.secret.clone())
            .with_step_duration(self.period)
            .build_noncompliant();

        TotpCode {
            code: totp.generate_current().to_string(),
            valid_for: totp.ttl(),
            period: self.period,
            source: self.source,
        }
    }
}

/// Reads a field by name, ignoring case, so older key spellings still match.
fn field<'a>(entry: &'a Entry, key: &str) -> Option<&'a str> {
    entry
        .fields
        .iter()
        .find(|(name, _)| name.eq_ignore_ascii_case(key))
        .map(|(_, value)| value.as_str())
        .filter(|v| !v.trim().is_empty())
}

/// Turns a stored base32 secret into bytes. Separators and padding are dropped
/// first, because KeePass stores the secret both ways.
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

/// Reads a `TOTP Settings` value, which is `period;digits;algorithm` with every
/// part after the first optional. Missing parts fall back to the usual 30;6;SHA1.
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
        .unwrap_or(30);
    let digits = parts
        .next()
        .and_then(|d| d.parse::<u8>().ok())
        .map(clamp_digits)
        .unwrap_or(6);
    let algorithm = match parts.next().map(str::to_uppercase).as_deref() {
        Some("SHA256") => Algorithm::SHA256,
        Some("SHA512") => Algorithm::SHA512,
        _ => Algorithm::SHA1,
    };

    (period, digits, algorithm)
}

/// Keeps the digit count inside the range RFC 6238 allows.
fn clamp_digits(digits: impl Into<u64>) -> u8 {
    digits.into().clamp(6, 8) as u8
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
}
