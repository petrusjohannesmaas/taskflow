Feature: App shell
  The app opens on Home, which is Tasks. A collapsed sidebar holds the logo,
  Home, Routines, Tracker and Reports, then Settings and a disabled Log out.
  Home has the shared header. Settings is a page with tabs, and Escape or
  Backspace returns to the Time screen the user left.

  Background:
    Given the app has just started

  Scenario: The app opens on Home
    Then the "Time" screen is open on "Tasks"
    And the Home header shows the add task button, the theme toggle and the profile menu

  Scenario: The sidebar shows the logo, the screens, Settings and Log out
    Then the logo is in the top left
    And the sidebar lists "Home, Routines, Tracker, Reports, Settings, Log out"
    And Log out is disabled

  Scenario Outline: <screen> shows its title once
    When I open <screen>
    Then the page has one level-1 heading "<title>"

    Examples:
      | screen   | title    |
      | Tasks    | Home     |
      | Routines | Routines |
      | Tracker  | Tracker  |
      | Reports  | Reports  |
      | Settings | Settings |

  Scenario: The title shows once
    When I open Tracker
    Then the page has one level-1 heading "Tracker"
    And no other heading reads "Tracker"

  Scenario: The open screen is marked in the sidebar
    When I open Tracker
    Then "Tracker" is marked in the sidebar

  Scenario: Hovering a sidebar button shows a tooltip
    When I hover over the "Tracker" sidebar button
    Then a tooltip shows "Tracker"

  Scenario: Clicking a sidebar button switches screen
    When I click the "Reports" sidebar button
    Then the "Time" screen is open on "Reports"

  Scenario: Down walks the four screens
    When I press "ArrowDown" 1 time
    Then the "Time" screen is open on "Routines"
    When I press "ArrowDown" 1 time
    Then the "Time" screen is open on "Tracker"
    When I press "ArrowDown" 1 time
    Then the "Time" screen is open on "Reports"

  Scenario: Up walks the four screens back
    When I click the "Reports" sidebar button
    And I press "ArrowUp" 1 time
    Then the "Time" screen is open on "Tracker"

  Scenario: Down from Reports wraps to Home
    When I click the "Reports" sidebar button
    And I press "ArrowDown" 1 time
    Then the "Time" screen is open on "Tasks"

  Scenario: Up from Home wraps to Reports
    When I press "ArrowUp" 1 time
    Then the "Time" screen is open on "Reports"

  Scenario: The Settings button opens Settings
    When I open Settings
    Then the "Settings" screen is open
    And the Settings tabs are "Appearance, API key, Info, Profile, Data"

  Scenario: Up and Down do nothing in Settings
    When I open Tracker
    And I open Settings
    And I press "ArrowDown" 1 time
    And I press "ArrowUp" 1 time
    Then the "Settings" screen is still open
    When I press "Escape" 1 time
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
    When I click the "Reports" sidebar button
    And I open Settings
    And I press "Escape" 1 time
    Then the "Time" screen is open on "Reports"

  Scenario Outline: <key> does nothing on a Time screen
    When I click the "Tracker" sidebar button
    And I press "<key>" 1 time
    Then the "Time" screen is still open on "Tracker"

    Examples:
      | key       |
      | Escape    |
      | Backspace |

  Scenario: There is no Quit control
    Then no control offers to quit the app

  Scenario: A restart opens on Home again
    When I open Tracker
    And the app restarts
    Then the "Time" screen is open on "Tasks"
