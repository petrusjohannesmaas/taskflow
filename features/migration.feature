Feature: Made-up version-3 database
  The committed fixture stands in for a database an app has already been
  writing to. The app opens it without applying a migration, and the screens
  show the rows that are in it.

  @made-up-database
  Scenario: A version-3 database opens with all its rows
    Given today is 2026-10-14
    And the app starts on the made-up database
    # The relaunch reads the real clock again, so the scenario fixes the date
    # once more before it opens a screen.
    And today is 2026-10-14
    When I open Tracker
    Then the "Client" picker lists "Larchmont Studio, Fairbanks Bakery"
    And the "Activity" picker lists "Writing, Proofreading, Bookkeeping"
    And the calendar shows a timeblock on 2026-10-14 from 08:30 to 11:00
    When I show the list view
    Then the list shows exactly these timeblocks
      | date       | start | end   | activity     | client           |
      | 2026-10-12 | 09:00 | 11:00 | Writing      | Larchmont Studio |
      | 2026-10-12 | 13:00 | 14:30 | Proofreading | Larchmont Studio |
      | 2026-10-13 | 10:00 | 12:30 | Writing      | Larchmont Studio |
      | 2026-10-13 | 09:30 | 10:15 | Bookkeeping  | Fairbanks Bakery |
      | 2026-10-14 | 08:30 | 11:00 | Writing      | Larchmont Studio |
      | 2026-10-14 | 14:00 | 15:30 | Bookkeeping  | Fairbanks Bakery |
      | 2026-10-15 | 16:00 | 17:45 | Proofreading | Larchmont Studio |
      | 2026-10-16 | 09:00 | 10:00 | Bookkeeping  | Fairbanks Bakery |
      | 2026-10-17 | 11:00 | 13:00 | Writing      | Larchmont Studio |
    When I open Routines
    Then Routines lists exactly these items
      | window          | title             |
      | Morning routine | Write the chapter |
      | Lunch routine   | Walk the dog      |
      | Evening         | Plan tomorrow     |
      | Evening         | Pack the bag      |
    And "Write the chapter" is ticked
    And "Walk the dog" is crossed out
