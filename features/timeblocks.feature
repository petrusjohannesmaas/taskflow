Feature: Timeblocks
  Tracker records the time spent on an activity for a client. Times are typed
  in 24-hour form, and the list shows the newest timeblock first. These
  scenarios use the temporary database of the end-to-end build.

  Background:
    Given no clients or activities exist
    And the app has just started

  Scenario: The form starts with today's date
    Given the client "Acme Ltd" and the activity "Design" exist
    When I open Tracker
    Then the timeblock date is today

  Scenario: Adding a timeblock
    Given the client "Acme Ltd" and the activity "Design" exist
    When I open Tracker
    And I record a timeblock on 2026-10-12 from 09:00 to 11:30 for activity "Design" and client "Acme Ltd" described "Wrote the brief"
    Then the timeblock list shows 2026-10-12 from 09:00 to 11:30 lasting "2 h 30 min" for "Design" and "Acme Ltd" described "Wrote the brief"

  Scenario: A timeblock must end after it starts
    Given the client "Acme Ltd" and the activity "Design" exist
    When I open Tracker
    And I record a timeblock on 2026-10-12 from 10:00 to 09:00 for activity "Design" and client "Acme Ltd" described ""
    Then the message "must be after the start time" is shown
    And the timeblock list is empty

  Scenario: A time must be in 24-hour form
    Given the client "Acme Ltd" and the activity "Design" exist
    When I open Tracker
    And I record a timeblock on 2026-10-12 from 9:00 to 10:00 for activity "Design" and client "Acme Ltd" described ""
    Then the message "24-hour form" is shown
    And the timeblock list is empty

  Scenario: The newest timeblock is listed first
    Given the client "Acme Ltd" and the activity "Design" exist
    And the timeblock on 2026-10-09 from 15:00 to 16:00 for "Design" and "Acme Ltd" described "Older" exists
    And the timeblock on 2026-10-12 from 08:00 to 08:45 for "Design" and "Acme Ltd" described "Newest" exists
    And the timeblock on 2026-10-09 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Oldest" exists
    When I open Tracker
    Then the timeblock list shows these first lines in order
      | 2026-10-12 |
      | 2026-10-09 |
      | 2026-10-09 |
    And the descriptions in the timeblock list are in the order "Newest", "Older", "Oldest"

  Scenario: Editing a timeblock
    Given the client "Acme Ltd" and the activity "Design" exist
    And the timeblock on 2026-10-12 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Before" exists
    When I open Tracker
    And I change the timeblock on 2026-10-12 at 09:00 to end at 11:15 described "After"
    Then the timeblock list shows 2026-10-12 from 09:00 to 11:15 lasting "2 h 15 min" for "Design" and "Acme Ltd" described "After"

  Scenario: Deleting a timeblock
    Given the client "Acme Ltd" and the activity "Design" exist
    And the timeblock on 2026-10-12 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Delete me" exists
    When I open Tracker
    And I ask to delete the timeblock on 2026-10-12 at 09:00
    Then the confirmation mentions "2026-10-12" and "09:00 to 10:00"
    When I confirm the deletion
    Then the timeblock list is empty

  Scenario: The form asks for a client and an activity first
    When I open Tracker
    Then the timeblock form asks to add "a client and an activity" first
    When I add the client "Acme Ltd"
    Then the timeblock form asks to add "an activity" first
    When I add the activity "Design"
    Then the timeblock form is shown

  Scenario: Timeblocks survive a restart
    Given the client "Acme Ltd" and the activity "Design" exist
    And the timeblock on 2026-10-12 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Kept" exists
    When the app restarts
    And I open Tracker
    Then the timeblock list shows 2026-10-12 from 09:00 to 10:00 lasting "1 h" for "Design" and "Acme Ltd" described "Kept"

  Scenario Outline: Backspace in the <field> field stays in the module
    Given the client "Acme Ltd" and the activity "Design" exist
    When I open Tracker
    And I type "typing here" into the "<field>" field
    Then Backspace and Escape in the focused field keep the module on the same screen

    Examples:
      | field       |
      | Start       |
      | End         |
      | Description |

  Scenario Outline: Backspace in the edit <field> field stays in the module
    Given the client "Acme Ltd" and the activity "Design" exist
    And the timeblock on 2026-10-12 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Edit me" exists
    When I open Tracker
    And I start editing the timeblock on 2026-10-12 at 09:00
    And I type "typing here" into the "Edit <field>" field
    Then Backspace and Escape in the focused field keep the module on the same screen

    Examples:
      | field       |
      | Start       |
      | End         |
      | Description |
