//! Writes `features/fixtures/passwords.kdbx`, the throwaway database that the
//! Rust tests and the end-to-end tests unlock. Every name, username, password
//! and TOTP secret in it is made up.
//!
//! ```sh
//! cargo run --example make_passwords_fixture
//! ```
//!
//! The master password is `fixture-password`. The Rust tests keep their own copy
//! of it in `src/vault.rs`, in the `fixture` module. The key derivation is set low so
//! unlocking takes milliseconds, which is fine because nothing here is secret.

use std::{fs::File, path::Path};

use keepass::{
    Database, DatabaseKey,
    config::{DatabaseConfig, KdfConfig},
    db::fields,
};

const PASSWORD: &str = "fixture-password";
const SECRET: &str = "JBSWY3DPEHPK3PXP";

fn main() {
    let mut config = DatabaseConfig::default();
    if let KdfConfig::Argon2 { iterations, memory, parallelism, .. } = &mut config.kdf_config {
        *iterations = 1;
        *memory = 8 * 1024;
        *parallelism = 1;
    }

    let mut db = Database::with_config(config);
    let mut root = db.root_mut();

    root.add_entry().edit(|e| {
        e.set_unprotected(fields::TITLE, "Mail");
        e.set_unprotected(fields::USERNAME, "alice");
        e.set_protected(fields::PASSWORD, "mail-secret");
    });

    root.add_entry().edit(|e| {
        e.set_unprotected(fields::TITLE, "No username");
        e.set_protected(fields::PASSWORD, "lonely-secret");
    });

    // The newer KeePassXC format, one `otp` field.
    root.add_entry().edit(|e| {
        e.set_unprotected(fields::TITLE, "GitHub");
        e.set_unprotected(fields::USERNAME, "octo");
        e.set_protected(fields::PASSWORD, "gh-secret");
        e.set_protected(
            fields::OTP,
            format!("otpauth://totp/GitHub:octo?secret={SECRET}&issuer=GitHub&period=30&digits=6&algorithm=SHA1"),
        );
    });

    // The older pair of fields, with a 60 second period and 8 digits so a
    // test can see that the settings were read.
    root.add_entry().edit(|e| {
        e.set_unprotected(fields::TITLE, "Cloud console");
        e.set_unprotected(fields::USERNAME, "ops");
        e.set_protected(fields::PASSWORD, "cloud-secret");
        e.set_protected("TOTP Seed", SECRET);
        e.set_unprotected("TOTP Settings", "60;8;SHA256");
    });

    // Two entries that share a title, to tell them apart by id.
    for (username, password) in [("first", "one"), ("second", "two")] {
        root.add_entry().edit(|e| {
            e.set_unprotected(fields::TITLE, "Shared login");
            e.set_unprotected(fields::USERNAME, username);
            e.set_protected(fields::PASSWORD, password);
            e.set_protected(fields::OTP, format!("otpauth://totp/Shared:{username}?secret={SECRET}"));
        });
    }

    // An entry two folders down, so the folder shows as `Work/Servers`.
    root.add_group().edit(|work| {
        work.name = "Work".to_string();
        work.add_group().edit(|servers| {
            servers.name = "Servers".to_string();
            servers.add_entry().edit(|e| {
                e.set_unprotected(fields::TITLE, "Staging server");
                e.set_unprotected(fields::USERNAME, "deploy");
                e.set_protected(fields::PASSWORD, "staging-secret");
            });
        });
    });

    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../features/fixtures/passwords.kdbx");
    let mut file = File::create(&path).expect("could not create the fixture file");

    db.save(&mut file, DatabaseKey::new().with_password(PASSWORD)).expect("could not save the fixture");

    println!("wrote {}", path.display());
}
