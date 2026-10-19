Feature: Timeblocks
  Tracker records the time spent on an activity for a client. A click on an
  empty slot opens the modal on a new timeblock, and a click on a timeblock
  opens it for editing and deleting. These scenarios use the temporary database
  of the end-to-end build.

  Background:
    Given today is 2026-10-14
    And no clients or activities exist
    And the client "Acme Ltd" and the activity "Design" exist
    And the app has just started
    When I open Tracker

  Scenario: Editing a timeblock in the modal
    Given the timeblock on 2026-10-14 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Before" exists
    When I open Tracker again
    And I click the timeblock from 09:00 to 10:00 on 2026-10-14
    Then the modal shows the timeblock 2026-10-14 from 09:00 to 10:00 described "Before"
    When I change the modal's end to 11:15 and the description to "After"
    And I update the timeblock
    Then the calendar shows a timeblock on 2026-10-14 from 09:00 to 11:15

  Scenario: Moving a timeblock to another day
    Given the timeblock on 2026-10-14 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Moved" exists
    When I open Tracker again
    And I click the timeblock from 09:00 to 10:00 on 2026-10-14
    And I change the modal's date to 2026-10-15
    And I update the timeblock
    Then the calendar shows no timeblock on 2026-10-14
    When I show the list view
    Then the list shows a timeblock on 2026-10-15 from 09:00 to 10:00

  Scenario: Cancelling an edit keeps the timeblock
    Given the timeblock on 2026-10-14 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Kept" exists
    When I open Tracker again
    And I click the timeblock from 09:00 to 10:00 on 2026-10-14
    And I change the modal's end to 11:15
    And I cancel the modal
    Then the calendar shows a timeblock on 2026-10-14 from 09:00 to 10:00

  Scenario: Escape closes the modal without saving
    Given the timeblock on 2026-10-14 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Kept" exists
    When I open Tracker again
    And I click the timeblock from 09:00 to 10:00 on 2026-10-14
    And I change the modal's end to 11:15
    And I press Escape in the modal
    Then the calendar shows a timeblock on 2026-10-14 from 09:00 to 10:00

  Scenario: A timeblock must end after it starts
    Given the timeblock on 2026-10-14 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Before" exists
    When I open Tracker again
    And I click the timeblock from 09:00 to 10:00 on 2026-10-14
    And I change the modal's start to 11:00
    And I update the timeblock
    Then the message "must be after the start time" is shown in the modal
    And the modal is still open

  Scenario: A time must be in 24-hour form
    Given the timeblock on 2026-10-14 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Before" exists
    When I open Tracker again
    And I click the timeblock from 09:00 to 10:00 on 2026-10-14
    And I change the modal's start to 9:00
    And I update the timeblock
    Then the message "24-hour form" is shown in the modal

  Scenario: The modal names the fields that are missing
    Given the timeblock on 2026-10-14 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "" exists
    When I open Tracker again
    And I click the timeblock from 09:00 to 10:00 on 2026-10-14
    And I update the timeblock
    Then the message "description" is shown in the modal
    And the modal is still open

  Scenario: Deleting a timeblock
    Given the timeblock on 2026-10-14 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Delete me" exists
    When I open Tracker again
    And I click the timeblock from 09:00 to 10:00 on 2026-10-14
    And I ask to delete the timeblock in the modal
    Then the confirmation mentions "2026-10-14" and "09:00 to 10:00"
    When I confirm the deletion
    Then the calendar shows no timeblock

  Scenario: Cancelling a delete keeps the timeblock
    Given the timeblock on 2026-10-14 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Delete me" exists
    When I open Tracker again
    And I click the timeblock from 09:00 to 10:00 on 2026-10-14
    And I ask to delete the timeblock in the modal
    And I cancel the deletion
    Then the calendar shows a timeblock on 2026-10-14 from 09:00 to 10:00

  Scenario: Clicking an empty slot makes a 30-minute timeblock
    When I click the empty slot at 09:02 on 2026-10-14
    Then the modal shows a new timeblock on 2026-10-14 from 09:00 to 09:30
    When I choose the client "Acme Ltd" in the modal
    And I choose the activity "Design" in the modal
    And I type "Kick-off" into the "Description" field
    And I update the timeblock
    Then the calendar shows a timeblock on 2026-10-14 from 09:00 to 09:30

  Scenario: A click near midnight stops at the last minute of the day
    When I click the empty slot at 23:50 on 2026-10-14
    Then the modal shows a new timeblock on 2026-10-14 from 23:50 to 23:59

  Scenario: Cancelling a new timeblock leaves nothing behind
    When I click the empty slot at 09:00 on 2026-10-14
    And I cancel the modal
    Then the calendar shows no timeblock
    And no draft is on the calendar

  Scenario: Timeblocks survive a restart
    Given the timeblock on 2026-10-14 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Kept" exists
    When I open Tracker again
    And I click the empty slot at 11:02 on 2026-10-14
    And I choose the client "Acme Ltd" in the modal
    And I choose the activity "Design" in the modal
    And I type "Restarted" into the "Description" field
    And I update the timeblock
    And the app restarts
    And today is 2026-10-14
    And I open Tracker
    Then the calendar shows a timeblock on 2026-10-14 from 11:00 to 11:30

  Scenario Outline: Backspace in the modal's <field> field stays in the module
    Given the timeblock on 2026-10-14 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Before" exists
    When I open Tracker again
    And I click the timeblock from 09:00 to 10:00 on 2026-10-14
    And I type "typing here" into the "<field>" field
    Then Backspace and Escape in the modal's fields keep the module on the same screen

    Examples:
      | field       |
      | Description |
      | Start       |
      | End         |