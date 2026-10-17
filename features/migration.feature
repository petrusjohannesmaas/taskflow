Feature: Made-up version-3 database
  The committed fixture stands in for a database an app has already been
  writing to. The app opens it without applying a migration, and the screens
  show the rows that are in it.

  @made-up-database
  Scenario: Tracker and Routines list the rows of the made-up database
    Given today is 2026-10-14
    And the app starts on the made-up database
    # The relaunch reads the real clock again, so the scenario fixes the date
    # once more before it opens a screen.
    And today is 2026-10-14
    When I open Tracker
    Then the "Client" picker lists "Larchmont Studio, Fairbanks Bakery"
    And the "Activity" picker lists "Writing, Proofreading, Bookkeeping"
    And the calendar shows a timeblock on 2026-10-14 from 08:30 to 11:00
    When I open Routines
    Then the "Morning routine" window shows only "Write the chapter"
    And "Write the chapter" is ticked
    And the "Lunch routine" window shows only "Walk the dog"
    And "Walk the dog" is crossed out