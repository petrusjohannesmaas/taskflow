Feature: Timeblocks
  Tracker records the time spent on an activity for a client. The week views
  show a week as a calendar or a list, and the form on the left still types a
  timeblock in. These scenarios use the temporary database of the end-to-end
  build.

  Background:
    Given no clients or activities exist
    And the app has just started

  Scenario: The form starts with today's date
    Given the client "Acme Ltd" and the activity "Design" exist
    When I open Tracker
    Then the timeblock date is today

  Scenario: A timeblock must end after it starts
    Given the client "Acme Ltd" and the activity "Design" exist
    When I open Tracker
    And I record a timeblock on 2026-10-12 from 10:00 to 09:00 for activity "Design" and client "Acme Ltd" described ""
    Then the message "must be after the start time" is shown
    And the calendar shows no timeblock

  Scenario: A time must be in 24-hour form
    Given the client "Acme Ltd" and the activity "Design" exist
    When I open Tracker
    And I record a timeblock on 2026-10-12 from 9:00 to 10:00 for activity "Design" and client "Acme Ltd" described ""
    Then the message "24-hour form" is shown
    And the calendar shows no timeblock

  Scenario: The form asks for a client and an activity first
    When I open Tracker
    Then the timeblock form asks to add "a client and an activity" first
    When I add the client "Acme Ltd"
    Then the timeblock form asks to add "an activity" first
    When I add the activity "Design"
    Then the timeblock form is shown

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