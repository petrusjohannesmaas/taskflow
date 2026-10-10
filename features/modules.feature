Feature: Module screens
  Each menu item except Quit opens a module screen, and the user goes back
  to the main menu from it.

  Background:
    Given the app has just started

  Scenario Outline: Open a module by clicking it
    When I click "<module>"
    Then the "<module>" module screen is open

    Examples:
      | module    |
      | Tasks     |
      | Passwords |
      | Design    |
      | Processes |
      | Databases |
      | Settings  |

  Scenario: Open a module with Enter
    When I press "ArrowDown" 3 times
    And I press "Enter" 1 time
    Then the "Processes" module screen is open

  Scenario: A module screen has a back button and a title
    When I click "Design"
    Then the screen has the theme's background colour and no hero image
    And a back button is in the top left
    And the title "Design" is in the top right

  Scenario: Go back with the back button
    When I click "Databases"
    And I click the back button
    Then the main menu is showing
    And "Databases" is the selected menu item

  Scenario Outline: Go back with <key>
    When I click "Passwords"
    And I press "<key>" 1 time
    Then the main menu is showing
    And "Passwords" is the selected menu item

    Examples:
      | key       |
      | Escape    |
      | Backspace |

  Scenario: The menu remembers the module you left
    When I press "ArrowDown" 4 times
    And I press "Enter" 1 time
    And I press "Escape" 1 time
    Then "Databases" is the selected menu item

  Scenario: A restart selects Tasks again
    When I click "Settings"
    And I press "Escape" 1 time
    And the app restarts
    Then "Tasks" is the selected menu item
