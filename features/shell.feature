Feature: App shell
  The app opens on Tasks. One pill of icons moves through the Time screens and
  on to a gear, which opens Settings. Settings has its own pill and a Back
  button that returns to the Time screen the user left.

  Background:
    Given the app has just started

  Scenario: The app opens on Tasks
    Then the "Time" screen is open on "Tasks"
    And there is no main menu, hero image or Back button

  Scenario: The pill lists the four Time icons and then the gear
    Then the pill lists "Tasks, Routines, Tracker, Reports, Settings"

  Scenario: The pill sits on the right edge, centred vertically
    Then the pill is on the right edge, centred vertically
    And the active pill button is in the accent colour

  Scenario: Hovering a pill button shows a tooltip
    When I hover over the "Tracker" pill button
    Then a tooltip shows "Tracker"

  Scenario: Clicking a pill button switches screen
    When I click the "Reports" pill button
    Then the "Time" screen is open on "Reports"

  Scenario: Down walks the four icons
    When I press "ArrowDown" 1 time
    Then the "Time" screen is open on "Routines"
    When I press "ArrowDown" 1 time
    Then the "Time" screen is open on "Tracker"
    When I press "ArrowDown" 1 time
    Then the "Time" screen is open on "Reports"

  Scenario: Up walks the four icons back
    When I click the "Reports" pill button
    And I press "ArrowUp" 1 time
    Then the "Time" screen is open on "Tracker"

  Scenario: Down from Reports focuses the gear
    When I click the "Reports" pill button
    And I press "ArrowDown" 1 time
    Then the gear is focused
    And the "Time" screen is still open on "Reports"

  Scenario: Up from Tasks focuses the gear
    When I press "ArrowUp" 1 time
    Then the gear is focused
    And the "Time" screen is still open on "Tasks"

  Scenario: Down from the gear comes back to Tasks
    When I press "ArrowDown" 4 times
    Then the gear is focused
    When I press "ArrowDown" 1 time
    Then the "Time" screen is open on "Tasks"
    And the gear is not focused

  Scenario: The focused gear opens Settings
    When I press "ArrowUp" 1 time
    Then the gear is a native button in the tab order
    When I click the gear
    Then the "Settings" screen is open on "Appearance"

  Scenario: Settings has its own pill and a Back button
    When I open Settings
    Then the pill lists "Appearance, API Keys, Update"
    And a back button is in the top left
    And the title "Settings" is in the top right

  Scenario: Up and Down move through only the three Settings icons
    When I open Settings
    And I press "ArrowDown" 1 time
    Then the "Settings" screen is open on "API Keys"
    When I press "ArrowDown" 1 time
    Then the "Settings" screen is open on "Update"
    When I press "ArrowDown" 1 time
    Then the "Settings" screen is open on "Appearance"
    When I press "ArrowUp" 1 time
    Then the "Settings" screen is open on "Update"

  Scenario: Back returns to the Time screen the user left
    When I open Tracker
    And I open Settings
    And I click the back button
    Then the "Time" screen is open on "Tracker"

  Scenario Outline: Leaving Settings with <key>
    When I open Routines
    And I open Settings
    And I press "<key>" 1 time
    Then the "Time" screen is open on "Routines"

    Examples:
      | key       |
      | Escape    |
      | Backspace |

  Scenario: Leaving Settings never loses the screen
    When I click the "Reports" pill button
    And I open Settings
    And I click the back button
    Then the "Time" screen is open on "Reports"

  Scenario Outline: <key> does nothing on a Time screen
    When I click the "Tracker" pill button
    And I press "<key>" 1 time
    Then the "Time" screen is still open on "Tracker"
    And there is no Back button

    Examples:
      | key       |
      | Escape    |
      | Backspace |

  Scenario: There is no Quit control
    Then no control offers to quit the app

  Scenario: A restart opens on Tasks again
    When I open Tracker
    And the app restarts
    Then the "Time" screen is open on "Tasks"