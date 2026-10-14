Feature: Passwords generator
  The Generator makes a password or a passphrase, shows how strong it is and
  copies it to the system clipboard. The clipboard starts each scenario
  holding "untouched", so a copy that never happens shows up.

  Background:
    Given the app has just started
    And the clipboard is set to "untouched"
    When I open Passwords, Generator

  Scenario: A password is generated on opening and starts hidden
    Then the generated value is hidden
    And the generator reports 16 characters

  Scenario: Copying a generated password puts it on the clipboard
    When I reveal the generated value
    And I press "Copy to clipboard"
    Then the clipboard holds the generated value
    And Passwords says "Copied to clipboard"
