Feature: Passwords TOTP
  The TOTP screen lists the entries that have TOTP settings and copies the
  current code of one to the system clipboard. These scenarios use the
  throwaway database in features/fixtures. GitHub keeps its settings in an
  otp field, Cloud console in the older TOTP Seed and TOTP Settings fields
  with 8 digits and a 60 second period, and two entries are both called
  Shared login. The clipboard starts each scenario holding "untouched", so a
  copy that never happens shows up. Codes depend on the clock, so the
  scenarios compare the clipboard with the code on screen.

  Background:
    Given no database is open or remembered
    And the app has just started
    And the file dialog will pick "passwords.kdbx"
    And the clipboard is set to "untouched"
    When I open Passwords, TOTP
    And I unlock the test database

  Scenario: The list shows only entries with TOTP settings
    Then the TOTP list shows the entries "Cloud console, GitHub, Shared login, Shared login"

  Scenario: Copying a code from an otp field puts it on the clipboard
    When I press "Copy code" on the entry "GitHub"
    Then the code on screen has 6 digits
    And the clipboard holds the code on screen
    And Passwords says "From otp field, 30s steps."

  Scenario: Copying a code from the older fields puts it on the clipboard
    When I press "Copy code" on the entry "Cloud console"
    Then the code on screen has 8 digits
    And the clipboard holds the code on screen
    And Passwords says "From seed + settings, 60s steps."

  Scenario: Copy again shows only on the entry that was copied
    When I press "Copy code" on the first "Shared login" entry
    Then the first "Shared login" entry offers "Copy again"
    And the second "Shared login" entry offers "Copy code"
