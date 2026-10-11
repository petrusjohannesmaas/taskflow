Feature: Routines
  Routines is a daily checklist in five fixed windows. Each item can be ticked
  or crossed out on any day. These scenarios move today's date through the
  end-to-end build, so they never depend on the real day. 12 October 2026 is a
  Monday.

  Background:
    Given no routine items exist
    And today is 2026-10-12
    And the app has just started
    When I open Routines

  Scenario: Routines sits between Tasks and Tracker
    Then the pill lists "Tasks, Routines, Tracker, Reports"
    And "Routines" is the active sub-feature

  Scenario: The five windows show in order, and nothing changes them
    Then the Routines windows are "Morning routine, Morning session, Lunch routine, Afternoon session, Evening"
    And no control changes the windows

  Scenario: Routines opens on today with its weekday
    Then Routines shows the date "Monday 12 October 2026"

  Scenario: The day switcher moves a day at a time and back to today
    When I press "Next day" on the day switcher
    Then Routines shows the date "Tuesday 13 October 2026"
    When I press "Previous day" on the day switcher
    And I press "Previous day" on the day switcher
    Then Routines shows the date "Sunday 11 October 2026"
    When I press "Today" on the day switcher
    Then Routines shows the date "Monday 12 October 2026"

  Scenario: Items start open and can be ticked
    Given the "Morning routine" window has the items "Wake up" and "Pray"
    When I open Routines again
    Then "Wake up" is open
    And "Pray" is open
    When I tick "Wake up"
    Then "Wake up" is ticked
    And "Pray" is open

  Scenario: Crossing out an item strikes its title through
    Given the "Evening" window has the item "Review the day"
    When I open Routines again
    And I cross out "Review the day"
    Then "Review the day" is crossed out

  Scenario: Pressing the active button again sets an item open
    Given the "Evening" window has the item "Review the day"
    When I open Routines again
    And I tick "Review the day"
    And I tick "Review the day"
    Then "Review the day" is open
    When I cross out "Review the day"
    And I cross out "Review the day"
    Then "Review the day" is open

  Scenario: A ticked item can be crossed out instead
    Given the "Evening" window has the item "Review the day"
    When I open Routines again
    And I tick "Review the day"
    And I cross out "Review the day"
    Then "Review the day" is crossed out

  Scenario: Each day keeps its own state, including a future day
    Given the "Morning routine" window has the item "Wake up"
    When I open Routines again
    And I tick "Wake up"
    And I press "Next day" on the day switcher
    Then "Wake up" is open
    When I cross out "Wake up"
    And I press "Today" on the day switcher
    Then "Wake up" is ticked
    When I press "Next day" on the day switcher
    Then "Wake up" is crossed out

  Scenario: A state can be set on a day before today
    Given today is 2026-10-09
    And the "Morning routine" window has the item "Wake up"
    And today is 2026-10-12
    When I open Routines again
    And I press "Previous day" on the day switcher 3 times
    Then Routines shows the date "Friday 9 October 2026"
    When I tick "Wake up"
    Then "Wake up" is ticked
    When I press "Today" on the day switcher
    Then "Wake up" is open

  Scenario: Saturdays and Sundays show a message and no windows
    Given today is 2026-10-10
    When I open Routines again
    Then Routines shows the date "Saturday 10 October 2026"
    And the weekend message is shown
    And no windows are shown
    When I press "Next day" on the day switcher
    Then Routines shows the date "Sunday 11 October 2026"
    And the weekend message is shown
    When I press "Next day" on the day switcher
    Then Routines shows the date "Monday 12 October 2026"
    And the Routines windows are "Morning routine, Morning session, Lunch routine, Afternoon session, Evening"

  Scenario: States survive a restart
    Given the "Lunch routine" window has the items "Eat" and "Rest"
    When I open Routines again
    And I tick "Eat"
    And I cross out "Rest"
    And the app restarts
    And today is 2026-10-12
    And I open Routines
    Then "Eat" is ticked
    And "Rest" is crossed out

  Scenario: Every control is a button in the tab order
    Given the "Evening" window has the items "Review the day" and "Plan tomorrow"
    When I open Routines again
    Then these controls are in the tab order: "Previous day, Next day, Today, Tick Review the day, Cross out Review the day, Tick Plan tomorrow, Cross out Plan tomorrow"
