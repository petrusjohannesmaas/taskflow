Feature: Passwords vault
  Passwords reads a KeePass database. The user picks the file in the system
  file dialog, enters the master password, and the app remembers the file for
  the next launch. These scenarios never open the real dialog. They answer it
  with a throwaway database in features/fixtures, whose fake master password is
  "fixture-password".

  Background:
    Given no database is open or remembered
    And the app has just started
    And the file dialog will pick "passwords.kdbx"
    When I open Passwords

  Scenario: There is no box to type a path into
    Then Passwords offers "Choose file"
    And no field for typing a file path is shown

  Scenario: Choosing a database and unlocking it shows its entries
    When I press "Choose file"
    Then the unlock form names "passwords.kdbx"
    When I enter the master password "fixture-password"
    And I press "Unlock"
    Then the Index lists 7 entries

  Scenario: A wrong master password keeps the vault locked
    When I press "Choose file"
    And I enter the master password "not-the-password"
    And I press "Unlock"
    Then Passwords shows the error "Wrong master password"
    And the unlock form names "passwords.kdbx"

  Scenario: Cancelling the dialog changes nothing
    Given the file dialog will be cancelled
    When I press "Choose file"
    Then Passwords offers "Choose file"

  Scenario: The last database is remembered after a restart
    When I press "Choose file"
    And the app restarts
    And I open Passwords
    Then the unlock form names "passwords.kdbx"
    And Passwords does not offer "Choose file"
    When I enter the master password "fixture-password"
    And I press "Unlock"
    Then the Index lists 7 entries

  Scenario: Choosing another database replaces the remembered one
    Given a copy of the test database named "archive.kdbx"
    When I press "Choose file"
    And the file dialog will pick "archive.kdbx"
    And I press "Choose another file"
    Then the unlock form names "archive.kdbx"
    When the app restarts
    And I open Passwords
    Then the unlock form names "archive.kdbx"

  Scenario: A missing remembered database is reported
    Given a copy of the test database named "gone.kdbx"
    And the file dialog will pick "gone.kdbx"
    When I press "Choose file"
    And the file "gone.kdbx" is deleted
    And the app restarts
    And I open Passwords
    Then Passwords shows an error naming "gone.kdbx"
    And Passwords offers "Choose file"
