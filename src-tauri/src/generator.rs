//! Password and passphrase generation, with the entropy and quality the
//! Generator screen shows. Every choice comes from the thread's CSPRNG.

use std::sync::OnceLock;

use rand::{RngExt, rng};
use serde::{Deserialize, Serialize};

use crate::error::AppError;

/// 7776 words, so each one carries log2(7776) = 12.925 bits.
const WORD_LIST: &str = include_str!("words.txt");

/// Limits on a single request.
const MAX_LENGTH: usize = 1024;
const MAX_WORDS: usize = 50;
/// A passphrase number is drawn from 0 up to, not including, this.
const NUMBER_RANGE: u32 = 100;

const UPPER: &str = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const LOWER: &str = "abcdefghijklmnopqrstuvwxyz";
const DIGITS: &str = "0123456789";
const SYMBOLS: &str = "!#$%&'()*+,-./:;<=>?@[]^_`{|}~\"";
/// The accented Latin-1 letters, which KeePass calls extended ASCII.
const EXTENDED: &str = "ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõöøùúûüýþÿ";

/// Which character types the password is drawn from.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PasswordOptions {
    pub length: usize,
    pub upper: bool,
    pub lower: bool,
    pub digits: bool,
    pub symbols: bool,
    pub extended: bool,
}

/// How the passphrase is put together.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PassphraseOptions {
    pub words: usize,
    pub separator: String,
    /// Uppercases the first letter of every word.
    pub capitalise: bool,
    /// Appends a number from 0 to 99, joined with the separator.
    pub include_number: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Quality {
    Weak,
    Fair,
    Good,
    Excellent,
}

#[derive(Debug, Clone, Serialize)]
pub struct Generated {
    pub value: String,
    /// Bits of entropy, rounded for display.
    pub entropy: f64,
    pub quality: Quality,
}

/// Draws a password from the selected character types.
pub fn password(options: &PasswordOptions) -> Result<Generated, AppError> {
    let pool = pool(options);

    if pool.is_empty() {
        return Err(AppError::invalid("Choose at least one character type"));
    }

    let length = options.length.clamp(1, MAX_LENGTH);
    let mut rng = rng();
    let value: String = (0..length).map(|_| pool[rng.random_range(0..pool.len())]).collect();

    Ok(measure(value, length as f64 * (pool.len() as f64).log2()))
}

/// Draws a passphrase from the bundled word list.
pub fn passphrase(options: &PassphraseOptions) -> Result<Generated, AppError> {
    let words = words();
    let count = options.words.clamp(1, MAX_WORDS);
    let mut rng = rng();

    let chosen: Vec<String> = (0..count)
        .map(|_| words[rng.random_range(0..words.len())].to_string())
        .map(|word| {
            if options.capitalise {
                capitalise(&word)
            } else {
                word
            }
        })
        .collect();

    let mut value = chosen.join(&options.separator);

    // The number adds log2 of its range in bits.
    let mut entropy = count as f64 * (words.len() as f64).log2();
    if options.include_number {
        value.push_str(&options.separator);
        value.push_str(&rng.random_range(0..NUMBER_RANGE).to_string());
        entropy += f64::from(NUMBER_RANGE).log2();
    }

    Ok(measure(value, entropy))
}

/// The characters the options select.
fn pool(options: &PasswordOptions) -> Vec<char> {
    [
        options.upper.then_some(UPPER),
        options.lower.then_some(LOWER),
        options.digits.then_some(DIGITS),
        options.symbols.then_some(SYMBOLS),
        options.extended.then_some(EXTENDED),
    ]
    .into_iter()
    .flatten()
    .flat_map(str::chars)
    .collect()
}

/// The word list, split once. Blank lines are skipped.
fn words() -> &'static [&'static str] {
    static CACHE: OnceLock<Vec<&'static str>> = OnceLock::new();

    CACHE.get_or_init(|| WORD_LIST.lines().map(str::trim).filter(|line| !line.is_empty()).collect())
}

fn capitalise(word: &str) -> String {
    let mut chars = word.chars();

    match chars.next() {
        Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
        None => String::new(),
    }
}

/// Rounds the entropy for display and names its quality band. The cut-offs
/// are KeePass's.
fn measure(value: String, entropy: f64) -> Generated {
    let quality = match entropy {
        e if e < 30.0 => Quality::Weak,
        e if e < 50.0 => Quality::Fair,
        e if e < 70.0 => Quality::Good,
        _ => Quality::Excellent,
    };

    Generated {
        value,
        entropy: (entropy * 100.0).round() / 100.0,
        quality,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn all_types(length: usize) -> PasswordOptions {
        PasswordOptions {
            length,
            upper: true,
            lower: true,
            digits: true,
            symbols: true,
            extended: true,
        }
    }

    #[test]
    fn password_is_the_requested_length_and_only_uses_the_selected_types() {
        let options = PasswordOptions {
            length: 64,
            upper: true,
            lower: true,
            digits: false,
            symbols: false,
            extended: false,
        };

        let generated = password(&options).unwrap();

        assert_eq!(generated.value.chars().count(), 64);
        assert!(generated.value.chars().all(|c| c.is_ascii_alphabetic()));
    }

    #[test]
    fn entropy_follows_the_pool_and_the_length() {
        // 26 letters in each case, so log2(52) per character.
        let options = PasswordOptions { extended: false, symbols: false, digits: false, ..all_types(16) };

        let generated = password(&options).unwrap();

        assert!((generated.entropy - 16.0 * 52f64.log2()).abs() < 0.01);
        assert_eq!(generated.quality, Quality::Excellent);
    }

    #[test]
    fn a_short_password_from_one_type_is_weak() {
        // Six letters is log2(26) * 6 = 28 bits, under the 30 bit cut-off.
        let options = PasswordOptions {
            length: 6,
            upper: false,
            lower: true,
            digits: false,
            symbols: false,
            extended: false,
        };

        assert_eq!(password(&options).unwrap().quality, Quality::Weak);
    }

    #[test]
    fn no_character_type_is_refused_rather_than_returning_nothing() {
        let options = PasswordOptions { length: 16, upper: false, lower: false, digits: false, symbols: false, extended: false };

        assert_eq!(password(&options).unwrap_err(), AppError::invalid("Choose at least one character type"));
    }

    #[test]
    fn passphrase_uses_the_requested_words_and_joins_them() {
        let options = PassphraseOptions {
            words: 6,
            separator: "-".to_string(),
            capitalise: false,
            include_number: false,
        };

        let generated = passphrase(&options).unwrap();

        assert_eq!(generated.value.split('-').count(), 6);
        assert!(generated.value.split('-').all(|word| word.chars().all(|c| c.is_ascii_lowercase())));
        assert!((generated.entropy - 6.0 * 7776f64.log2()).abs() < 0.01);
    }

    #[test]
    fn capitalise_and_include_number_change_the_value_not_the_word_count() {
        let options = PassphraseOptions {
            words: 5,
            separator: " ".to_string(),
            capitalise: true,
            include_number: true,
        };

        let generated = passphrase(&options).unwrap();

        assert_eq!(generated.value.split_whitespace().count(), 6);
        assert!(generated.value.split_whitespace().take(5).all(|w| w.starts_with(|c: char| c.is_uppercase())));
        assert!((generated.entropy - 5.0 * 7776f64.log2() - f64::from(NUMBER_RANGE).log2()).abs() < 0.01);
    }

    #[test]
    fn the_number_is_joined_with_the_chosen_separator() {
        let options = PassphraseOptions {
            words: 3,
            separator: "-".to_string(),
            capitalise: false,
            include_number: true,
        };

        let generated = passphrase(&options).unwrap();
        let parts: Vec<&str> = generated.value.split('-').collect();

        assert_eq!(parts.len(), 4);
        assert!(parts[3].parse::<u32>().is_ok_and(|number| number < NUMBER_RANGE));
    }

    #[test]
    fn an_empty_separator_leaves_no_space_before_the_number() {
        let options = PassphraseOptions {
            words: 3,
            separator: String::new(),
            capitalise: false,
            include_number: true,
        };

        let generated = passphrase(&options).unwrap();

        assert!(!generated.value.contains(' '));
        assert!(generated.value.ends_with(|c: char| c.is_ascii_digit()));
    }

    #[test]
    fn the_word_list_is_the_size_the_entropy_assumes() {
        let words = words();

        assert_eq!(words.len(), 7776);
        assert!(words.iter().all(|word| word.chars().all(|c| c.is_ascii_lowercase())));
    }

    #[test]
    fn a_length_below_one_gives_one_character_and_one_above_the_limit_gives_the_limit() {
        assert_eq!(password(&all_types(0)).unwrap().value.chars().count(), 1);
        assert_eq!(password(&all_types(5000)).unwrap().value.chars().count(), MAX_LENGTH);
    }

    #[test]
    fn a_word_count_below_one_gives_one_word_and_one_above_the_limit_gives_the_limit() {
        let options = |words| PassphraseOptions { words, separator: "-".to_string(), capitalise: false, include_number: false };

        let one = passphrase(&options(0)).unwrap().value;

        assert!(!one.is_empty() && !one.contains('-'));
        assert_eq!(passphrase(&options(500)).unwrap().value.split('-').count(), MAX_WORDS);
    }

    #[test]
    fn the_quality_changes_at_30_50_and_70_bits() {
        let quality = |entropy| measure(String::new(), entropy).quality;

        assert_eq!(quality(29.99), Quality::Weak);
        assert_eq!(quality(30.0), Quality::Fair);
        assert_eq!(quality(49.99), Quality::Fair);
        assert_eq!(quality(50.0), Quality::Good);
        assert_eq!(quality(69.99), Quality::Good);
        assert_eq!(quality(70.0), Quality::Excellent);
    }
}
