Feature: API keys
  Settings, API Keys saves the Todoist API key in the system keyring. The key
  is never shown again once it is saved. These scenarios type a dummy key, and
  an end-to-end build keeps it in a file in the temporary data folder.

  Background:
    Given no Todoist key is saved
    And the app has just started

  Scenario: Saving a key
    When I open Settings, API Keys
    Then the Todoist key field is empty and Save is disabled
    When I type the dummy key "dummy-key-0123" into the Todoist key field
    And I click the Save button
    Then the Todoist key shows "Key saved" with a Remove button
    And the dummy key "dummy-key-0123" is nowhere on the screen

  Scenario: Removing a key
    When I open Settings, API Keys
    And I type the dummy key "dummy-key-0123" into the Todoist key field
    And I click the Save button
    And I click the Remove button
    Then the Todoist key field is empty and Save is disabled

  Scenario: The key survives a restart
    When I open Settings, API Keys
    And I type the dummy key "dummy-key-0123" into the Todoist key field
    And I click the Save button
    And the app restarts
    And I open Settings, API Keys
    Then the Todoist key shows "Key saved" with a Remove button
    And the dummy key "dummy-key-0123" is nowhere on the screen

  Scenario: Backspace in the key field stays in the module
    When I open Settings, API Keys
    And I type the dummy key "dummy-key-0123" into the Todoist key field
    Then Backspace and Escape in the focused field keep the module on the same screen
