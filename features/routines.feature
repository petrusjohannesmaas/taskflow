Feature: Routines
  Routines is a grid of three slots, Morning, Afternoon and Evening, each
  holding up to three blocks. A block can be ticked or crossed out on any day.
  These scenarios move today's date through the end-to-end build, so they never
  depend on the real day. 12 October 2026 is a Monday.

  Background:
    Given no routine items exist
    And today is 2026-10-12
    And the app has just started
    When I open Routines

  Scenario: Routines sits between Home and Tracker
    Then the sidebar lists "Home, Routines, Tracker, Reports, Settings, Log out"
    And "Routines" is marked in the sidebar

  Scenario: The three slots show in order
    Then the Routines slots are "Morning, Afternoon, Evening"
    And the "Morning" slot shows the icon "sunrise"
    And the "Afternoon" slot shows the icon "sun"
    And the "Evening" slot shows the icon "moon"

  Scenario: An empty slot offers three Add block cards
    Then the "Morning" slot shows 3 "Add block" cards
    And the "Evening" slot shows 3 "Add block" cards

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

  Scenario: Adding a block with an icon and a description
    When I add a block to the "Morning" slot with the title "Stretch", the icon "dumbbell" and the description "Ten minutes"
    Then the "Morning" slot lists the blocks "Stretch"
    And the block "Stretch" shows the icon "dumbbell"
    And the block "Stretch" shows the description "Ten minutes"
    And "Stretch" is open

  Scenario: A new block starts with the circle-check icon and no description
    When I add a block to the "Evening" slot with the title "Pray"
    Then the block "Pray" shows the icon "circle-check"
    And the block "Pray" shows no description

  Scenario: A full slot offers no Add block
    Given the "Morning" slot has the blocks "Stretch, Read, Pray"
    When I open Routines again
    Then the "Morning" slot shows 0 "Add block" cards
    And the "Afternoon" slot shows 3 "Add block" cards

  Scenario: Blocks start open and can be ticked
    Given the "Morning" slot has the blocks "Wake up, Pray"
    When I open Routines again
    Then "Wake up" is open
    And "Pray" is open
    When I tick "Wake up"
    Then "Wake up" is ticked
    And "Pray" is open

  Scenario: Crossing out a block strikes its title through
    Given the "Evening" slot has the block "Review the day"
    When I open Routines again
    And I cross out "Review the day"
    Then "Review the day" is crossed out

  Scenario: Pressing the active button again sets a block open
    Given the "Evening" slot has the block "Review the day"
    When I open Routines again
    And I tick "Review the day"
    And I tick "Review the day"
    Then "Review the day" is open
    When I cross out "Review the day"
    And I cross out "Review the day"
    Then "Review the day" is open

  Scenario: A ticked block can be crossed out instead
    Given the "Evening" slot has the block "Review the day"
    When I open Routines again
    And I tick "Review the day"
    And I cross out "Review the day"
    Then "Review the day" is crossed out

  Scenario: Each day keeps its own state, including a future day
    Given the "Morning" slot has the block "Wake up"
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
    And the "Morning" slot has the block "Wake up"
    And today is 2026-10-12
    When I open Routines again
    And I press "Previous day" on the day switcher 3 times
    Then Routines shows the date "Friday 9 October 2026"
    When I tick "Wake up"
    Then "Wake up" is ticked
    When I press "Today" on the day switcher
    Then "Wake up" is open

  Scenario: Editing a block
    Given the "Morning" slot has the block "Stretch"
    When I open Routines again
    And I edit "Stretch" to the title "Stretch well"
    Then the "Morning" slot lists the blocks "Stretch well"

  Scenario: An edit starts today
    Given the "Evening" slot has the block "Pray"
    When I open Routines again
    And today is 2026-10-13
    And I open Routines again
    And I edit "Pray" to the title "Pray and read", the icon "book-open" and the description "Ten minutes"
    Then the "Evening" slot lists the blocks "Pray and read"
    When I press "Previous day" on the day switcher
    Then the "Evening" slot lists the blocks "Pray"
    And the block "Pray" shows the icon "book-open"
    And the block "Pray" shows the description "Ten minutes"

  Scenario: An added block starts today, and an earlier day does not show it
    Given today is 2026-10-13
    When I open Routines again
    And I add a block to the "Evening" slot with the title "New habit"
    Then "New habit" is open
    When I press "Previous day" on the day switcher
    Then the "Evening" slot shows no blocks
    When I press "Next day" on the day switcher 2 times
    Then the "Evening" slot lists the blocks "New habit"

  Scenario: A removal starts today, and an earlier day still shows the block
    Given the "Evening" slot has the block "Pray"
    When I open Routines again
    And I tick "Pray"
    And today is 2026-10-13
    And I open Routines again
    And I ask to remove "Pray"
    And I confirm the removal
    Then the "Evening" slot shows no blocks
    When I press "Previous day" on the day switcher
    Then the "Evening" slot lists the blocks "Pray"
    And "Pray" is ticked

  Scenario: An empty title is refused and nothing is added
    When I open the add block dialog in the "Evening" slot
    And I type "   " into the block "Title" field
    And I save the block
    Then the message "Enter a title for the block." is shown
    And the add block dialog is still open
    When I cancel the block
    Then the "Evening" slot shows no blocks

  Scenario: A description over 50 characters is refused
    When I open the add block dialog in the "Evening" slot
    And I type "Stretch" into the block "Title" field
    And I type 51 characters into the block "Description" field
    And I save the block
    Then the message "Keep the description to 50 characters or fewer." is shown
    When I cancel the block
    Then the "Evening" slot shows no blocks

  Scenario: Removing a block asks first, and Cancel keeps it
    Given the "Evening" slot has the block "Review the day"
    When I open Routines again
    And I ask to remove "Review the day"
    Then the removal confirmation names "Review the day"
    When I cancel the removal
    Then the "Evening" slot lists the blocks "Review the day"

  Scenario: Removing a block takes it off the grid
    Given the "Evening" slot has the blocks "Review the day, Plan tomorrow"
    When I open Routines again
    And I ask to remove "Review the day"
    And I confirm the removal
    Then the "Evening" slot lists the blocks "Plan tomorrow"

  Scenario: Past days lock the blocks but not the states
    Given the "Evening" slot has the block "Pray"
    And today is 2026-10-13
    When I open Routines again
    And I press "Previous day" on the day switcher
    Then Routines shows the date "Monday 12 October 2026"
    And the line "Checklist changes start today. Go to today to change them." is shown
    And the "Evening" slot shows 0 "Add block" cards
    And there is no "Edit Pray" button
    And there is no "Remove Pray" button
    When I tick "Pray"
    Then "Pray" is ticked

  Scenario: The weekend shows its message
    Given today is 2026-10-10
    When I open Routines again
    Then Routines shows the date "Saturday 10 October 2026"
    And the weekend message is shown
    And no slots are shown
    When I press "Next day" on the day switcher
    Then the weekend message is shown
    When I press "Next day" on the day switcher
    Then the Routines slots are "Morning, Afternoon, Evening"

  Scenario: Blocks survive a restart
    When I add a block to the "Evening" slot with the title "Review the day", the icon "book-open" and the description "Ten minutes"
    And the app restarts
    And today is 2026-10-12
    And I open Routines
    Then the "Evening" slot lists the blocks "Review the day"
    And the block "Review the day" shows the icon "book-open"
    And the block "Review the day" shows the description "Ten minutes"

  Scenario: Backspace and Escape in the block dialog stay on the same screen
    When I open the add block dialog in the "Evening" slot
    And I type "typing here" into the block "Title" field
    Then Backspace and Escape in the focused field keep the module on the same screen
