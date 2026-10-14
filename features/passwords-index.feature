Feature: Passwords index
  The Index lists the entries of the unlocked database. The user can search
  them and copy a username or a password to the system clipboard. These
  scenarios use the throwaway database in features/fixtures, which has the
  entries Mail, No username, GitHub, Cloud console, two called Shared login,
  and Staging server in the folder Work/Servers. The clipboard starts each
  scenario holding "untouched", so a copy that never happens shows up.

  Background:
    Given no database is open or remembered
    And the app has just started
    And the file dialog will pick "passwords.kdbx"
    And the clipboard is set to "untouched"
    When I open Passwords
    And I unlock the test database

  Scenario: The Index lists every entry with its username and folder
    Then the Index lists 7 entries
    And the entry "Staging server" shows the username "deploy" and the folder "Work/Servers"
    And the entry "No username" shows "no username"

  Scenario: Searching narrows the list by title, username or folder
    When I search the Index for "GITHUB"
    Then the Index shows only the entries "GitHub"
    When I search the Index for "octo"
    Then the Index shows only the entries "GitHub"
    When I search the Index for "work"
    Then the Index shows only the entries "Staging server"

  Scenario: A search with no match says so
    When I search the Index for "zzz"
    Then the Index shows no entries
    And Passwords says "Nothing matches that search."

  Scenario: Copying a username puts it on the clipboard
    When I press "User" on the entry "Mail"
    Then the clipboard holds "alice"
    And the button "Copied" is shown on the entry "Mail"

  Scenario: Copying a password puts it on the clipboard
    When I press "Password" on the entry "Mail"
    Then the clipboard holds "mail-secret"
    And the button "Copied" is shown on the entry "Mail"

  Scenario: An entry with no username cannot copy one
    Then the button "User" on the entry "No username" is disabled
