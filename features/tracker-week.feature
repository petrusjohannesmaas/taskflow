Feature: The Tracker week views
  Tracker shows one week at a time, as a calendar of Monday to Friday or as a
  list of the whole week. "This week" comes from the backend, so a scenario
  fixes the date and the week on screen follows. These scenarios use the
  temporary database of the end-to-end build.

  Background:
    Given today is 2026-10-14
    And no clients or activities exist
    And the client "Acme Ltd" and the activity "Design" exist

  Scenario: This week is shown first
    When I open Tracker
    Then the week navigator shows "This week · W42"
    And the calendar shows the days from 2026-10-12 to 2026-10-16
    And the calendar is scrolled to the last whole hour

  Scenario: Going back to this week scrolls to the last whole hour
    When I open Tracker
    And I move to the next week
    And I go to this week
    Then the week navigator shows "This week · W42"
    And the calendar is scrolled to the last whole hour

  Scenario: Switching from the list view scrolls this week to the last whole hour
    When I open Tracker
    And I show the list view
    And I show the calendar view
    Then the calendar is scrolled to the last whole hour

  Scenario: Moving to the next and previous week
    When I open Tracker
    And I move to the next week
    Then the week navigator shows "19 to 25 October · W43"
    And the calendar shows the days from 2026-10-19 to 2026-10-23
    When I move to the previous week
    Then the week navigator shows "This week · W42"

  Scenario: A week that runs across two months says so
    When I open Tracker
    And I move to the next week
    And I move to the next week
    Then the week navigator shows "26 October to 1 November · W44"

  Scenario: Going back to this week
    When I open Tracker
    And I move to the next week
    And I move to the next week
    And I move to the next week
    And I go to this week
    Then the week navigator shows "This week · W42"
    And the calendar shows the days from 2026-10-12 to 2026-10-16

  Scenario: A timeblock shows in its day's column
    Given the timeblock on 2026-10-14 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Wrote the brief" exists
    When I open Tracker
    Then the calendar shows a timeblock on 2026-10-14 from 09:00 to 10:00
    And the timeblock for 2026-10-14 is at 09:00 and is one hour tall

  Scenario: A timeblock of another week is not on screen
    Given the timeblock on 2026-10-21 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Next week" exists
    When I open Tracker
    Then the calendar shows no timeblock

  Scenario: Two timeblocks that overlap draw in the same column
    Given the timeblock on 2026-10-14 from 09:00 to 11:00 for "Design" and "Acme Ltd" described "First" exists
    And the timeblock on 2026-10-14 from 10:00 to 12:00 for "Design" and "Acme Ltd" described "Second" exists
    When I open Tracker
    Then both timeblocks on 2026-10-14 are in the same column

  Scenario: Weekend timeblocks show only in the list
    Given the timeblock on 2026-10-17 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Saturday" exists
    When I open Tracker
    Then the calendar shows no timeblock
    When I show the list view
    Then the list shows a timeblock on 2026-10-17 from 09:00 to 10:00

  Scenario: The list groups the week by day
    Given the timeblock on 2026-10-12 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Monday" exists
    And the timeblock on 2026-10-12 from 14:00 to 15:00 for "Design" and "Acme Ltd" described "Monday again" exists
    And the timeblock on 2026-10-14 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Wednesday" exists
    When I open Tracker
    And I show the list view
    Then the list shows these days in order
      | 2026-10-12 |
      | 2026-10-14 |
    And the list row on 2026-10-12 at 09:00 shows "09:00 to 10:00"
    And the list row on 2026-10-12 at 09:00 shows "1 h"
    And the list row on 2026-10-12 at 09:00 shows "Monday"
    And the list row on 2026-10-12 at 09:00 shows "Design"
    And the list row on 2026-10-12 at 09:00 shows "Acme Ltd"
    And the list row on 2026-10-12 at 14:00 shows "Monday again"

  Scenario: The list is empty for a week with no timeblocks
    When I open Tracker
    And I show the list view
    Then the list shows "No timeblocks this week."

  Scenario: The switch keeps the same week in both views
    Given the timeblock on 2026-10-14 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Wednesday" exists
    When I open Tracker
    And I move to the next week
    And I show the list view
    Then the list shows no timeblock
    When I show the calendar view
    Then the week navigator shows "19 to 25 October · W43"