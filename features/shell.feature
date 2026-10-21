Feature: App shell
  The app opens on Tasks. The header shows the Taskflow logo and a Settings
  button. One pill of icons moves through the four Time screens. Settings is one
  page, with a Back button that returns to the Time screen the user left.

  Background:
    Given the app has just started

  Scenario: The app opens on Tasks
    Then the "Time" screen is open on "Tasks"
    And the header shows the logo and a Settings button
    And there is no main menu, hero image or Back button

  Scenario: The header shows the logo and a Settings button
    Then the logo is in the top left
    And the Settings button is in the top right

  Scenario: The logo is smaller
    Then the logo mark is 21 px high and the wordmark is 15 px high

  Scenario Outline: The title sits in the middle of the top bar on <screen>
    When I open <screen>
    Then the title is centred in the top bar
    And the title is 20px and weight 600

    Examples:
      | screen   |
      | Tasks    |
      | Routines |
      | Tracker  |
      | Reports  |
      | Settings |

  Scenario: The title shows once
    When I open Tracker
    Then the page has one level-1 heading "Tracker"
    And no other heading reads "Tracker"

  Scenario: The pill lists the four Time icons
    Then the pill lists "Tasks, Routines, Tracker, Reports"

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

  Scenario: Down from Reports wraps to Tasks
    When I click the "Reports" pill button
    And I press "ArrowDown" 1 time
    Then the "Time" screen is open on "Tasks"

  Scenario: Up from Tasks wraps to Reports
    When I press "ArrowUp" 1 time
    Then the "Time" screen is open on "Reports"

  Scenario: The Settings button opens Settings
    When I open Settings
    Then the "Settings" screen is open

  Scenario: Settings is one page with subheadings
    When I open Settings
    Then there is no pill
    And the Settings page shows the subheadings "Theme, Accent colour, Todoist API key, Update"
    And the logo is in the top left

  Scenario: Back is in the top right of Settings
    When I open Settings
    Then a back button is in the top right

  Scenario: Up and Down do nothing in Settings
    When I open Tracker
    And I open Settings
    And I press "ArrowDown" 1 time
    And I press "ArrowUp" 1 time
    Then the "Settings" screen is still open
    When I click the back button
    Then the "Time" screen is open on "Tracker"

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
