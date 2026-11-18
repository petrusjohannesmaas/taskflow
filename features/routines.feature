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

  Scenario: Routines sits between Home and Tracker
    Then the sidebar lists "Home, Routines, Tracker, Reports, Settings, Log out"
    And "Routines" is marked in the sidebar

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

  Scenario: Every control is a button or a field in the tab order
    Given the "Evening" window has the items "Review the day" and "Plan tomorrow"
    When I open Routines again
    Then these controls are in the tab order: "Previous day, Next day, Today, Tick Review the day, Cross out Review the day, Rename Review the day, Remove Review the day, Tick Plan tomorrow, Cross out Plan tomorrow, Rename Plan tomorrow, Remove Plan tomorrow, New item in Evening, Add to Evening"

  Scenario: Every window has an add field, and an empty window says so
    Then every window has an add field
    And the "Evening" window shows "No items yet."

  Scenario: Adding items puts them at the end of the window, open
    When I add the item "Wake up" to the "Morning routine" window
    And I add the item "Pray" to the "Morning routine" window
    Then the "Morning routine" window lists "Wake up, Pray"
    And "Wake up" is open
    And "Pray" is open
    And the "Evening" window shows "No items yet."

  Scenario: An empty title is refused and nothing is added
    When I add the item "   " to the "Evening" window
    Then the message "Enter a title for the item." is shown
    And the "Evening" window shows "No items yet."
    And the "New item in Evening" field still holds "   "

  Scenario: Renaming an item
    Given the "Evening" window has the item "Review the day"
    When I open Routines again
    And I rename "Review the day" to "Review and plan"
    Then the "Evening" window lists "Review and plan"

  Scenario: A refused rename keeps the form open with the typed text
    Given the "Evening" window has the item "Review the day"
    When I open Routines again
    And I start renaming "Review the day"
    And I type "  " into the "Rename Review the day" field
    And I save the rename
    Then the message "Enter a title for the item." is shown
    And the "Rename Review the day" field still holds "  "

  Scenario: A rename keeps the item's state
    Given the "Evening" window has the item "Review the day"
    When I open Routines again
    And I tick "Review the day"
    And I rename "Review the day" to "Review and plan"
    Then "Review and plan" is ticked

  Scenario: Removing an item asks first, and Cancel keeps it
    Given the "Evening" window has the item "Review the day"
    When I open Routines again
    And I ask to remove "Review the day"
    Then the removal confirmation names "Review the day"
    When I cancel the removal
    Then the "Evening" window lists "Review the day"

  Scenario: Removing an item takes it off the list
    Given the "Evening" window has the items "Review the day" and "Plan tomorrow"
    When I open Routines again
    And I ask to remove "Review the day"
    And I confirm the removal
    Then the "Evening" window lists "Plan tomorrow"

  Scenario: An added item starts today, and an earlier day does not show it
    Given today is 2026-10-13
    When I open Routines again
    And I add the item "New habit" to the "Evening" window
    Then "New habit" is open
    When I press "Previous day" on the day switcher
    Then Routines shows the date "Monday 12 October 2026"
    And the "Evening" window shows "No items yet."
    When I press "Next day" on the day switcher 2 times
    Then Routines shows the date "Wednesday 14 October 2026"
    And "New habit" is open

  Scenario: A rename starts today, and an earlier day keeps the old title and state
    Given the "Evening" window has the item "Pray"
    When I open Routines again
    And I tick "Pray"
    And today is 2026-10-13
    And I open Routines again
    And I rename "Pray" to "Pray and read"
    Then "Pray and read" is open
    When I press "Previous day" on the day switcher
    Then the "Evening" window lists "Pray"
    And "Pray" is ticked

  Scenario: A removal starts today, and an earlier day still shows the item with its state
    Given the "Evening" window has the item "Pray"
    When I open Routines again
    And I tick "Pray"
    And today is 2026-10-13
    And I open Routines again
    And I ask to remove "Pray"
    And I confirm the removal
    Then the "Evening" window shows "No items yet."
    When I press "Previous day" on the day switcher
    Then the "Evening" window lists "Pray"
    And "Pray" is ticked

  Scenario: Past days lock the checklist but not the states
    Given the "Evening" window has the item "Pray"
    And today is 2026-10-13
    When I open Routines again
    And I press "Previous day" on the day switcher
    Then Routines shows the date "Monday 12 October 2026"
    And the line "Checklist changes start today. Go to today to change them." is shown
    And every add field is disabled
    And the rename and remove buttons for "Pray" are disabled
    When I tick "Pray"
    Then "Pray" is ticked

  Scenario: An open rename closes when the owner moves to a past day
    Given the "Evening" window has the item "Pray"
    And today is 2026-10-13
    When I open Routines again
    And I start renaming "Pray"
    And I press "Previous day" on the day switcher
    Then Routines shows the date "Monday 12 October 2026"
    And no rename field is open

  Scenario: A change made on a future day starts today
    When I press "Next day" on the day switcher
    Then Routines shows the date "Tuesday 13 October 2026"
    When I add the item "Early start" to the "Evening" window
    Then "Early start" is open
    When I press "Today" on the day switcher
    Then "Early start" is open

  Scenario: Items survive a restart
    When I add the item "Persistent item" to the "Evening" window
    And the app restarts
    And today is 2026-10-12
    And I open Routines
    Then the "Evening" window lists "Persistent item"

  Scenario: Backspace and Escape in the add field stay on the same screen
    When I type "typing here" into the "New item in Evening" field
    Then Backspace and Escape in the focused field keep the module on the same screen

  Scenario: Backspace and Escape in the rename field stay on the same screen
    Given the "Evening" window has the item "Review the day"
    When I open Routines again
    And I start renaming "Review the day"
    And I type "typing here" into the "Rename Review the day" field
    Then Backspace and Escape in the focused field keep the module on the same screen
