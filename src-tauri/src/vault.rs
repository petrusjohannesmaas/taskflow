//! Reads a KeePass database. The file is only read, never changed.

use std::{
    fs::File,
    path::{Path, PathBuf},
};

use keepass::{
    Database, DatabaseKey,
    db::{EntryRef, GroupRef},
    error::{DatabaseKeyError, DatabaseOpenError},
};
use serde::{Deserialize, Serialize};

use crate::error::AppError;
use crate::totp::{self, TotpCode};

/// Which stored field of an entry to read.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Field {
    Username,
    Password,
}

impl Field {
    fn name(self) -> &'static str {
        match self {
            Field::Username => "username",
            Field::Password => "password",
        }
    }
}

/// An entry as the list shows it, without its secrets.
#[derive(Debug, Clone, Serialize)]
pub struct EntrySummary {
    pub id: String,
    pub title: String,
    pub username: String,
    /// The folders above the entry, joined with `/`. Empty at the top level.
    pub group: String,
    pub has_totp: bool,
}

/// A `.kdbx` file. It stays closed until `unlock` is called.
pub struct Vault {
    path: PathBuf,
    db: Option<Database>,
}

impl Vault {
    /// Points at a file without reading it. A missing file fails here, so the
    /// screen can report it before asking for the master password.
    pub fn open(path: impl Into<PathBuf>) -> Result<Self, AppError> {
        let path = path.into();
        File::open(&path).map_err(|e| unreadable(&path, e))?;

        Ok(Self { path, db: None })
    }

    /// Decrypts the file with the master password and keeps it in memory.
    pub fn unlock(&mut self, password: &str) -> Result<(), AppError> {
        let mut file = File::open(&self.path).map_err(|e| unreadable(&self.path, e))?;

        let db = Database::open(&mut file, DatabaseKey::new().with_password(password)).map_err(|e| match e {
            DatabaseOpenError::Key(DatabaseKeyError::IncorrectKey) => AppError::invalid("Wrong master password"),
            other => AppError::storage(format!("Could not open the database: {other}")),
        })?;

        self.db = Some(db);

        Ok(())
    }

    pub fn is_unlocked(&self) -> bool {
        self.db.is_some()
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    /// The entries whose title, username or folder contains `query`, ignoring
    /// case. An empty query returns every entry.
    pub fn search(&self, query: &str) -> Result<Vec<EntrySummary>, AppError> {
        let db = self.db()?;
        let needle = query.trim().to_lowercase();

        let mut found = Vec::new();
        walk(db.root(), "", &needle, &mut found);

        Ok(found)
    }

    /// Reads a username or a password from an entry.
    pub fn field(&self, id: &str, field: Field) -> Result<String, AppError> {
        let entry = self.entry(id)?;

        let value = match field {
            Field::Username => entry.get_username(),
            Field::Password => entry.get_password(),
        };

        value
            .filter(|value| !value.is_empty())
            .map(str::to_string)
            .ok_or_else(|| AppError::invalid(format!("That entry has no {}", field.name())))
    }

    /// Makes the current TOTP code from the settings an entry already has.
    pub fn totp(&self, id: &str) -> Result<TotpCode, AppError> {
        let entry = self.entry(id)?;

        let config = totp::config(&entry).ok_or_else(|| AppError::invalid("That entry has no TOTP settings"))?;

        Ok(config.generate())
    }

    fn db(&self) -> Result<&Database, AppError> {
        self.db.as_ref().ok_or_else(|| AppError::invalid("Unlock the database first"))
    }

    fn entry(&self, id: &str) -> Result<EntryRef<'_>, AppError> {
        self.db()?
            .iter_all_entries()
            .find(|entry| entry.id().to_string() == id)
            .ok_or_else(|| AppError::invalid("That entry no longer exists"))
    }
}

fn unreadable(path: &Path, error: std::io::Error) -> AppError {
    AppError::storage(format!("Could not read {}: {error}", path.display()))
}

/// Adds the entries of a group and of every folder below it that match
/// `needle`. `path` is the folder above this group, empty at the root.
fn walk(group: GroupRef<'_>, path: &str, needle: &str, found: &mut Vec<EntrySummary>) {
    for entry in group.entries() {
        let title = entry.get_title().unwrap_or_default();
        let username = entry.get_username().unwrap_or_default();

        let matches = needle.is_empty()
            || title.to_lowercase().contains(needle)
            || username.to_lowercase().contains(needle)
            || path.to_lowercase().contains(needle);

        if matches {
            found.push(EntrySummary {
                id: entry.id().to_string(),
                title: title.to_string(),
                username: username.to_string(),
                group: path.to_string(),
                has_totp: totp::config(&entry).is_some(),
            });
        }
    }

    for sub in group.groups() {
        let name = sub.name.trim();
        let below = if path.is_empty() { name.to_string() } else { format!("{path}/{name}") };

        walk(sub, &below, needle, found);
    }
}

/// The throwaway database the Rust tests unlock. `examples/make_passwords_fixture.rs`
/// writes it with the same master password.
#[cfg(test)]
pub(crate) mod fixture {
    pub const PASSWORD: &str = "fixture-password";
    pub const PATH: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../features/fixtures/passwords.kdbx");
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::error::ErrorKind;
    use crate::totp::TotpSource;
    use fixture::{PASSWORD as FIXTURE_PASSWORD, PATH as FIXTURE_PATH};

    fn fixture_path() -> PathBuf {
        PathBuf::from(FIXTURE_PATH)
    }

    fn unlocked() -> Vault {
        let mut vault = Vault::open(fixture_path()).unwrap();
        vault.unlock(FIXTURE_PASSWORD).unwrap();
        vault
    }

    fn id_of(vault: &Vault, title: &str, username: &str) -> String {
        vault
            .search(title)
            .unwrap()
            .into_iter()
            .find(|entry| entry.title == title && entry.username == username)
            .unwrap_or_else(|| panic!("no entry {title} for {username}"))
            .id
    }

    fn titles(entries: &[EntrySummary]) -> Vec<&str> {
        let mut titles: Vec<&str> = entries.iter().map(|e| e.title.as_str()).collect();
        titles.sort_unstable();
        titles
    }

    #[test]
    fn a_missing_file_is_a_storage_error_that_names_the_file() {
        let error = Vault::open("/nonexistent/passwords.kdbx").err().unwrap();

        assert_eq!(error.kind, ErrorKind::Storage);
        assert!(error.message.starts_with("Could not read /nonexistent/passwords.kdbx"));
    }

    #[test]
    fn the_committed_fixture_opens_with_its_fake_password() {
        let mut vault = Vault::open(fixture_path()).unwrap();
        assert!(!vault.is_unlocked());

        vault.unlock(FIXTURE_PASSWORD).unwrap();

        assert!(vault.is_unlocked());
        assert_eq!(vault.search("").unwrap().len(), 7);
    }

    #[test]
    fn a_wrong_master_password_leaves_the_vault_locked() {
        let mut vault = Vault::open(fixture_path()).unwrap();

        let error = vault.unlock("not the password").unwrap_err();

        assert_eq!(error, AppError::invalid("Wrong master password"));
        assert!(!vault.is_unlocked());
    }

    #[test]
    fn a_locked_vault_refuses_every_read() {
        let vault = Vault::open(fixture_path()).unwrap();

        let locked = AppError::invalid("Unlock the database first");

        assert_eq!(vault.search("").unwrap_err(), locked);
        assert_eq!(vault.field("any", Field::Password).unwrap_err(), locked);
        assert_eq!(vault.totp("any").unwrap_err(), locked);
    }

    #[test]
    fn an_empty_search_returns_every_entry() {
        let vault = unlocked();

        assert_eq!(
            titles(&vault.search("").unwrap()),
            ["Cloud console", "GitHub", "Mail", "No username", "Shared login", "Shared login", "Staging server"]
        );
    }

    #[test]
    fn search_matches_the_title_ignoring_case() {
        let found = unlocked().search("GITHUB").unwrap();

        assert_eq!(titles(&found), ["GitHub"]);
    }

    #[test]
    fn search_matches_the_username() {
        let found = unlocked().search("octo").unwrap();

        assert_eq!(titles(&found), ["GitHub"]);
    }

    #[test]
    fn search_matches_the_folder_and_shows_the_path_to_it() {
        let vault = unlocked();

        assert_eq!(titles(&vault.search("work").unwrap()), ["Staging server"]);
        assert_eq!(vault.search("servers").unwrap()[0].group, "Work/Servers");
    }

    #[test]
    fn search_ignores_spaces_around_the_query_and_finds_nothing_for_a_stranger() {
        let vault = unlocked();

        assert_eq!(titles(&vault.search("  mail  ").unwrap()), ["Mail"]);
        assert!(vault.search("zzz").unwrap().is_empty());
    }

    #[test]
    fn a_summary_says_which_entries_have_totp_settings() {
        let found = unlocked().search("").unwrap();
        let with_totp: Vec<&str> = found.iter().filter(|e| e.has_totp).map(|e| e.title.as_str()).collect();

        assert_eq!(with_totp.len(), 4);
        assert!(!with_totp.contains(&"Mail"));
        assert!(with_totp.contains(&"GitHub"));
        assert!(with_totp.contains(&"Cloud console"));
    }

    #[test]
    fn a_username_and_a_password_are_read_from_their_entry() {
        let vault = unlocked();
        let id = id_of(&vault, "Mail", "alice");

        assert_eq!(vault.field(&id, Field::Username).unwrap(), "alice");
        assert_eq!(vault.field(&id, Field::Password).unwrap(), "mail-secret");
    }

    #[test]
    fn two_entries_with_one_title_are_told_apart_by_id() {
        let vault = unlocked();
        let first = id_of(&vault, "Shared login", "first");
        let second = id_of(&vault, "Shared login", "second");

        assert_ne!(first, second);
        assert_eq!(vault.field(&first, Field::Password).unwrap(), "one");
        assert_eq!(vault.field(&second, Field::Password).unwrap(), "two");
    }

    #[test]
    fn an_empty_field_is_an_error_naming_the_field() {
        let vault = unlocked();
        let id = id_of(&vault, "No username", "");

        let error = vault.field(&id, Field::Username).unwrap_err();

        assert_eq!(error, AppError::invalid("That entry has no username"));
    }

    #[test]
    fn an_unknown_id_is_an_error() {
        let vault = unlocked();

        let missing = AppError::invalid("That entry no longer exists");

        assert_eq!(vault.field("nope", Field::Password).unwrap_err(), missing);
        assert_eq!(vault.totp("nope").unwrap_err(), missing);
    }

    #[test]
    fn a_code_is_read_from_the_otp_field() {
        let vault = unlocked();
        let code = vault.totp(&id_of(&vault, "GitHub", "octo")).unwrap();

        assert_eq!(code.source, TotpSource::OtpField);
        assert_eq!(code.period, 30);
        assert_eq!(code.code.len(), 6);
        assert!(code.code.chars().all(|c| c.is_ascii_digit()));
        assert!((1..=30).contains(&code.valid_for));
    }

    #[test]
    fn a_code_is_read_from_the_older_seed_and_settings_fields() {
        let vault = unlocked();
        let code = vault.totp(&id_of(&vault, "Cloud console", "ops")).unwrap();

        assert_eq!(code.source, TotpSource::LegacyFields);
        assert_eq!(code.period, 60);
        assert_eq!(code.code.len(), 8);
    }

    #[test]
    fn an_entry_without_totp_settings_is_an_error() {
        let vault = unlocked();

        let error = vault.totp(&id_of(&vault, "Mail", "alice")).unwrap_err();

        assert_eq!(error, AppError::invalid("That entry has no TOTP settings"));
    }
}
