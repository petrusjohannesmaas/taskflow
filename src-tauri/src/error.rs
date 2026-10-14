use serde::Serialize;
use std::fmt;

/// What went wrong, so a screen can react to the kind and not parse the text.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ErrorKind {
    /// No Todoist key is saved.
    NoKey,
    /// Todoist refused the saved key.
    RejectedKey,
    /// Todoist could not be reached, or answered with an error.
    Network,
    /// The request itself is wrong, such as an empty name.
    Invalid,
    /// The keyring, the database, the disk or the clipboard failed.
    Storage,
}

/// The error every command returns. `message` is ready to show as it is.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct AppError {
    pub kind: ErrorKind,
    pub message: String,
}

impl AppError {
    pub fn new(kind: ErrorKind, message: impl Into<String>) -> Self {
        Self { kind, message: message.into() }
    }

    pub fn invalid(message: impl Into<String>) -> Self {
        Self::new(ErrorKind::Invalid, message)
    }

    pub fn storage(message: impl Into<String>) -> Self {
        Self::new(ErrorKind::Storage, message)
    }
}

impl fmt::Display for AppError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.message)
    }
}

impl From<String> for AppError {
    /// Database and folder errors arrive as plain text.
    fn from(message: String) -> Self {
        Self::storage(message)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serialises_the_kind_in_snake_case_next_to_the_message() {
        let json = serde_json::to_value(AppError::new(ErrorKind::RejectedKey, "No.")).unwrap();
        assert_eq!(json, serde_json::json!({ "kind": "rejected_key", "message": "No." }));
    }

    #[test]
    fn names_every_kind_the_screens_react_to() {
        let kinds = [ErrorKind::NoKey, ErrorKind::RejectedKey, ErrorKind::Network, ErrorKind::Invalid, ErrorKind::Storage];
        let names: Vec<_> = kinds.iter().map(|k| serde_json::to_value(k).unwrap()).collect();
        assert_eq!(names, ["no_key", "rejected_key", "network", "invalid", "storage"]);
    }

    #[test]
    fn plain_text_errors_become_storage_errors() {
        let error: AppError = String::from("disk full").into();
        assert_eq!(error, AppError::storage("disk full"));
    }
}
