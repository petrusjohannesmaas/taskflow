//! A KeePass database, read only: unlock it, list its entries, and hand out a
//! username, a password or a TOTP code. Everything else is left to the caller.

use std::{
    collections::HashMap,
    fmt,
    fs::File,
    path::{Path, PathBuf},
};

use keepass::{
    Database, DatabaseKey,
    db::{Entry, EntryId, GroupRef},
};
use serde::{Deserialize, Serialize};

use crate::totp::{self, TotpCode};

/// Which stored field of an entry to read.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Field {
    Username,
    Password,
}

/// An entry as shown in a list, without its secrets.
#[derive(Debug, Clone, Serialize)]
pub struct EntrySummary {
    /// Identifies the entry for the other calls.
    pub id: String,
    pub title: String,
    pub username: String,
    /// The folders above this entry, joined with `/`.
    pub group: String,
    /// Whether a TOTP could be read from this entry.
    pub has_totp: bool,
}

#[derive(Debug)]
pub enum Error {
    /// The file could not be read.
    Io(std::io::Error),
    /// The master password did not open it.
    WrongPassword,
    /// The file is not a database this can read.
    Open(keepass::error::DatabaseOpenError),
    /// A call needs the database open, but it is still locked.
    Locked,
    /// No entry has that id.
    NoSuchEntry(String),
    /// The entry has that id, but the field is empty.
    EmptyField { id: String, field: &'static str },
    /// The entry has no TOTP settings to read.
    NoTotp(String),
    /// The clipboard plugin refused the value.
    Clipboard(String),
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Error::Io(e) => write!(f, "Could not read the database file: {e}"),
            Error::WrongPassword => f.write_str("Wrong master password"),
            Error::Open(e) => write!(f, "Could not open the database: {e}"),
            Error::Locked => f.write_str("Unlock the database first"),
            Error::NoSuchEntry(id) => write!(f, "No entry with id {id}"),
            Error::EmptyField { id, field } => write!(f, "Entry {id} has no {field}"),
            Error::NoTotp(id) => write!(f, "Entry {id} has no TOTP settings"),
            Error::Clipboard(e) => write!(f, "Could not reach the clipboard: {e}"),
        }
    }
}

impl std::error::Error for Error {}

/// Serialises as the plain message, so a Tauri command can return it directly.
impl Serialize for Error {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> std::result::Result<S::Ok, S::Error> {
        serializer.serialize_str(&self.to_string())
    }
}

pub type Result<T> = std::result::Result<T, Error>;

/// A `.kdbx` file, closed until [`Vault::unlock`] is called.
pub struct Vault {
    path: PathBuf,
    db: Option<Database>,
    /// Entry ids as the caller sees them, so a string id finds its entry again.
    ids: HashMap<String, EntryId>,
}

impl Vault {
    /// Points at a file without reading it. The master password is only needed
    /// later, by [`Vault::unlock`].
    pub fn open(path: impl Into<PathBuf>) -> Result<Self> {
        let path = path.into();
        // Fail here rather than at unlock, so a bad path is reported up front.
        File::open(&path).map_err(Error::Io)?;
        Ok(Self {
            path,
            db: None,
            ids: HashMap::new(),
        })
    }

    /// Decrypts the file with the master password and keeps it open.
    pub fn unlock(&mut self, password: &str) -> Result<()> {
        let mut file = File::open(&self.path).map_err(Error::Io)?;

        let db = Database::open(&mut file, DatabaseKey::new().with_password(password)).map_err(|e| match e {
            keepass::error::DatabaseOpenError::Key(keepass::error::DatabaseKeyError::IncorrectKey) => {
                Error::WrongPassword
            }
            other => Error::Open(other),
        })?;

        self.ids = collect_ids(&db);
        self.db = Some(db);

        Ok(())
    }

    /// Forgets the decrypted database. The next call needs the password again.
    pub fn lock(&mut self) {
        self.db = None;
        self.ids.clear();
    }

    pub fn is_unlocked(&self) -> bool {
        self.db.is_some()
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    /// Every entry, folder by folder.
    pub fn entries(&self) -> Result<Vec<EntrySummary>> {
        self.search("")
    }

    /// The entries whose title, username or folder contains `query`, ignoring
    /// case. An empty query returns everything.
    pub fn search(&self, query: &str) -> Result<Vec<EntrySummary>> {
        let db = self.db.as_ref().ok_or(Error::Locked)?;
        let needle = query.trim().to_lowercase();

        let mut found = Vec::new();
        walk(db.root(), "", &needle, &mut found);

        Ok(found)
    }

    /// Reads a username or a password out of an entry.
    pub fn field(&self, id: &str, field: Field) -> Result<String> {
        self.with_entry(id, |entry| {
            let (key, value) = match field {
                Field::Username => ("UserName", entry.get_username()),
                Field::Password => ("Password", entry.get_password()),
            };

            let value = value.filter(|v| !v.is_empty()).ok_or_else(|| Error::EmptyField {
                id: id.to_string(),
                field: key,
            })?;

            Ok(value.to_string())
        })
    }

    /// Reads the TOTP settings an entry already has and makes the current code.
    pub fn totp(&self, id: &str) -> Result<TotpCode> {
        self.with_entry(id, |entry| {
            let config = totp::config(entry).ok_or_else(|| Error::NoTotp(id.to_string()))?;

            Ok(config.generate())
        })
    }

    /// Hands an entry to `read`. An entry borrows the group that holds it, so it
    /// is looked up here and cannot outlive this call.
    fn with_entry<T>(&self, id: &str, read: impl FnOnce(&Entry) -> Result<T>) -> Result<T> {
        let db = self.db.as_ref().ok_or(Error::Locked)?;
        let entry_id = *self.ids.get(id).ok_or_else(|| Error::NoSuchEntry(id.to_string()))?;

        // A group only knows its own entries, so every folder is searched.
        let mut read = Some(read);

        find(db.root(), entry_id, &mut read).ok_or_else(|| Error::NoSuchEntry(id.to_string()))?
    }
}

/// Looks for an entry in a group and then in every folder below it. A group
/// only holds direct children, so the walk is what reaches nested entries.
fn find<T>(
    group: GroupRef<'_>,
    wanted: EntryId,
    read: &mut Option<impl FnOnce(&Entry) -> Result<T>>,
) -> Option<Result<T>> {
    for entry in group.entries() {
        if entry.id() == wanted {
            return Some(read.take().expect("the entry is only visited once")(&entry));
        }
    }

    group.groups().find_map(|sub| find(sub, wanted, read))
}

/// Walks every folder, adding the entries that match. Folders are visited
/// depth first, so entries come out in the order the database shows them.
/// `path` is the folder this group sits in, which the root leaves empty.
fn walk(group: GroupRef<'_>, path: &str, needle: &str, found: &mut Vec<EntrySummary>) {
    for entry in group.entries() {
        let title = entry.get_title().unwrap_or_default();
        let username = entry.get_username().unwrap_or_default();

        if !needle.is_empty()
            && !title.to_lowercase().contains(needle)
            && !username.to_lowercase().contains(needle)
            && !path.to_lowercase().contains(needle)
        {
            continue;
        }

        found.push(EntrySummary {
            id: entry.id().to_string(),
            title: title.to_string(),
            username: username.to_string(),
            group: path.to_string(),
            has_totp: totp::config(&entry).is_some(),
        });
    }

    for sub in group.groups() {
        let name = sub.name.trim();
        let below = if path.is_empty() { name.to_string() } else { format!("{path}/{name}") };

        walk(sub, &below, needle, found);
    }
}

/// Maps every entry id to its entry, so a bad id is caught before the walk.
fn collect_ids(db: &Database) -> HashMap<String, EntryId> {
    let mut ids = HashMap::new();
    index(db.root(), &mut ids);
    ids
}

fn index(group: GroupRef<'_>, ids: &mut HashMap<String, EntryId>) {
    for entry in group.entries() {
        ids.insert(entry.id().to_string(), entry.id());
    }
    for sub in group.groups() {
        index(sub, ids);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::totp::TotpSource;

    const FIXTURE_PASSWORD: &str = "fixture-password";

    fn fixture_path() -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../features/fixtures/passwords.kdbx")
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
    fn a_missing_file_is_reported_when_it_is_opened() {
        let error = Vault::open("/nonexistent/passwords.kdbx").err().unwrap();

        assert!(matches!(error, Error::Io(_)));
    }

    #[test]
    fn the_committed_fixture_opens_with_its_fake_password() {
        let mut vault = Vault::open(fixture_path()).unwrap();
        assert!(!vault.is_unlocked());

        vault.unlock(FIXTURE_PASSWORD).unwrap();

        assert!(vault.is_unlocked());
        assert_eq!(vault.entries().unwrap().len(), 7);
    }

    #[test]
    fn a_wrong_master_password_leaves_the_vault_locked() {
        let mut vault = Vault::open(fixture_path()).unwrap();

        let error = vault.unlock("not the password").unwrap_err();

        assert!(matches!(error, Error::WrongPassword));
        assert!(!vault.is_unlocked());
    }

    #[test]
    fn a_locked_vault_refuses_every_read() {
        let vault = Vault::open(fixture_path()).unwrap();

        assert!(matches!(vault.search("").unwrap_err(), Error::Locked));
        assert!(matches!(vault.field("any", Field::Password).unwrap_err(), Error::Locked));
        assert!(matches!(vault.totp("any").unwrap_err(), Error::Locked));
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
        let found = unlocked().entries().unwrap();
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

        assert!(matches!(error, Error::EmptyField { field: "UserName", .. }));
    }

    #[test]
    fn an_unknown_id_is_an_error() {
        let vault = unlocked();

        assert!(matches!(vault.field("nope", Field::Password).unwrap_err(), Error::NoSuchEntry(_)));
        assert!(matches!(vault.totp("nope").unwrap_err(), Error::NoSuchEntry(_)));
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

        assert!(matches!(error, Error::NoTotp(_)));
    }
}
