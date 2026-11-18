Feature: The Tracker timer
  The top bar runs one timer. Start counts up, Pause freezes it, and Stop saves
  the run as a timeblock. The run keeps going across a restart and on another
  sub-feature, because the backend holds it, and these scenarios use the
  temporary database of the end-to-end build and the real clock's time of day.

  Background:
    Given today is 2026-10-14
    And no clients or activities exist
    And the client "Acme Ltd" and the activity "Design" exist
    And the app has just started
    When I open Tracker

  Scenario: Start needs a description, an activity and a client
    When I press "Start"
    Then the message "The timer needs a description, a client and an activity." is shown
    And the timer reads "00:00:00"

  Scenario: Starting, pausing and resuming the timer
    Given the top bar is working on "Wrote the brief" for "Design" at "Acme Ltd"
    When I press "Start"
    Then the timer is counting
    And the timer button says "Pause"
    When I press "Pause"
    Then the timer is frozen
    And the timer button says "Start"
    When I press "Start"
    Then the timer is counting

  Scenario: Stopping the timer saves a timeblock
    Given the top bar is working on "Wrote the brief" for "Design" at "Acme Ltd"
    When I press "Start"
    And I press "Stop"
    Then the timer reads "00:00:00"
    And the calendar shows one timeblock on 2026-10-14 covering the time of day
    And the top bar is still working on "Wrote the brief" for "Design" at "Acme Ltd"

  Scenario: A paused timer can be stopped
    Given the top bar is working on "Wrote the brief" for "Design" at "Acme Ltd"
    When I press "Start"
    And I press "Pause"
    And I press "Stop"
    Then the timer reads "00:00:00"
    And the calendar shows one timeblock on 2026-10-14 covering the time of day

  Scenario: Typing in the modal leaves the running timer alone
    Given the top bar is working on "Wrote the brief" for "Design" at "Acme Ltd"
    When I press "Start"
    And I click the empty slot at 01:00 on 2026-10-12
    Then the modal shows a new timeblock on 2026-10-12 from 01:00 to 01:30
    When I type "Testing the modal" into the "Description" field
    And I update the timeblock
    Then the calendar shows a timeblock on 2026-10-12 from 01:00 to 01:30
    And the top bar is still working on "Wrote the brief" for "Design" at "Acme Ltd"
    And the timer is counting

  Scenario: The live run shows on the calendar
    Given the top bar is working on "Wrote the brief" for "Design" at "Acme Ltd"
    When I press "Start"
    Then the calendar shows the running timer on 2026-10-14

  Scenario: The timer keeps running across a restart
    Given the top bar is working on "Wrote the brief" for "Design" at "Acme Ltd"
    When I press "Start"
    And the app restarts
    And I open Tracker
    Then the top bar is still working on "Wrote the brief" for "Design" at "Acme Ltd"
    And the timer is counting

  Scenario: The timer keeps running on another sub-feature
    Given the top bar is working on "Wrote the brief" for "Design" at "Acme Ltd"
    When I press "Start"
    And I click the "Routines" sidebar button
    And I click the "Tracker" sidebar button
    Then the timer is counting

  Scenario: A client the timer uses can't be deleted
    Given the top bar is working on "Wrote the brief" for "Design" at "Acme Ltd"
    When I press "Start"
    And I open the "Client" picker
    And I ask to delete the client "Acme Ltd"
    And I confirm the deletion
    Then the message "The timer is using this client." is shown

  Scenario: Reports include a timer's timeblock
    Given the top bar is working on "Wrote the brief" for "Design" at "Acme Ltd"
    When I press "Start"
    And I press "Stop"
    And I open Reports
    And I set the start date to 2026-10-01 and the end date to 2026-10-31
    Then the report table has 1 rows
    And the report table shows "Wrote the brief"