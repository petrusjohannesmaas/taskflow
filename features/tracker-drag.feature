Feature: Dragging timeblocks
  Tracker draws a timeblock by dragging over an empty slot, and changes its
  times by dragging its top or bottom edge. Both land on the 5-minute grid, and
  a drawn block is stored when the pointer is let go. These scenarios use the
  temporary database of the end-to-end build.

  Background:
    Given today is 2026-10-14
    And no clients or activities exist
    And the client "Acme Ltd" and the activity "Design" exist
    And the app has just started
    When I open Tracker

  Scenario: Dragging over an empty slot makes a block
    When I drag from the empty slot at 09:00 on 2026-10-14 to 10:00
    Then the modal shows a new timeblock on 2026-10-14 from 09:00 to 10:00
    When I choose the client "Acme Ltd" in the modal
    And I choose the activity "Design" in the modal
    And I type "Dragged" into the "Description" field
    And I update the timeblock
    Then the calendar shows a timeblock on 2026-10-14 from 09:00 to 10:00

  Scenario: Dragging upwards makes the same block
    When I drag from the empty slot at 10:00 on 2026-10-14 to 09:00
    Then the modal shows a new timeblock on 2026-10-14 from 09:00 to 10:00

  Scenario: Dragging the bottom edge makes a block longer
    Given the timeblock on 2026-10-14 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Grown" exists
    When I open Tracker again
    And I drag the bottom edge of the timeblock from 09:00 to 10:00 on 2026-10-14 to 11:00
    Then the calendar shows a timeblock on 2026-10-14 from 09:00 to 11:00

  Scenario: Dragging the top edge makes a block start earlier
    Given the timeblock on 2026-10-14 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Moved" exists
    When I open Tracker again
    And I drag the top edge of the timeblock from 09:00 to 10:00 on 2026-10-14 to 08:00
    Then the calendar shows a timeblock on 2026-10-14 from 08:00 to 10:00

  Scenario: A block can't be dragged shorter than 5 minutes
    Given the timeblock on 2026-10-14 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Short" exists
    When I open Tracker again
    And I drag the bottom edge of the timeblock from 09:00 to 10:00 on 2026-10-14 to 08:00
    Then the calendar shows a timeblock on 2026-10-14 from 09:00 to 09:05

  Scenario: An edge can't be dragged past the last minute of the day
    Given the timeblock on 2026-10-14 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Kept" exists
    When I open Tracker again
    And I drag the bottom edge of the timeblock from 09:00 to 10:00 on 2026-10-14 to 23:59
    Then the calendar shows a timeblock on 2026-10-14 from 09:00 to 23:59