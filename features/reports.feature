Feature: Reports
  Reports shows one client's time for a window of days, as totals, a pie chart,
  a JSON object to copy and a table that saves as a CSV file. These scenarios
  use the temporary database and Work folder of the end-to-end build, and fixed
  September 2026 dates, which are always before today.

  Background:
    Given no clients or activities exist
    And the app has just started

  Scenario: Reports opens on the first client and this month
    Given the client "Beta Co" and the activity "Admin" exist
    And the client "Acme Ltd" and the activity "Design" exist
    And the timeblock today from 09:00 to 10:30 for "Design" and "Acme Ltd" described "Wrote the brief" exists
    And the timeblock today from 13:00 to 13:30 for "Admin" and "Beta Co" described "Beta only" exists
    When I open Reports
    Then the report client is "Acme Ltd"
    And the report window runs from the first of this month to today
    And the report table has 1 rows

  Scenario: Changing the window updates the totals
    Given the client "Acme Ltd" and the activity "Design" exist
    And the timeblock today from 09:00 to 10:30 for "Design" and "Acme Ltd" described "Today" exists
    And the timeblock on 2026-09-15 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "September" exists
    When I open Reports
    Then the overall total is "1 h 30 min"
    When I set the start date to 2026-09-01 and the end date to 2026-09-30
    Then the overall total is "1 h"
    And the report table has 1 rows

  Scenario: The pie chart and the totals match the entries
    Given the client "Acme Ltd" and the activity "Design" exist
    And the client "Beta Co" and the activity "Admin" exist
    And the timeblock on 2026-09-15 from 09:00 to 10:30 for "Design" and "Acme Ltd" described "Brief" exists
    And the timeblock on 2026-09-16 from 13:00 to 13:45 for "Admin" and "Acme Ltd" described "Invoices" exists
    And the timeblock on 2026-09-17 from 14:00 to 15:00 for "Design" and "Acme Ltd" described "Mock-ups" exists
    When I open Reports
    And I set the start date to 2026-09-01 and the end date to 2026-09-30
    Then the report totals list shows these activities
      | Design | 2 h 30 min | 77% |
      | Admin  | 45 min     | 23% |
    And the overall total is "3 h 15 min"
    And the pie chart has the slices "Design 77%" and "Admin 23%"
    And the report table has 3 rows
    And the report JSON has 3 entries for "Acme Ltd"

  Scenario: The JSON sits on the left of the chart
    Given the client "Acme Ltd" and the activity "Design" exist
    And the timeblock on 2026-09-15 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Brief" exists
    When I open Reports
    And I set the start date to 2026-09-01 and the end date to 2026-09-30
    Then the JSON block is to the left of the chart
    And the JSON block is no taller than the chart

  Scenario: Copy is inside the JSON block
    Given the client "Acme Ltd" and the activity "Design" exist
    And the timeblock on 2026-09-15 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Brief" exists
    When I open Reports
    And I set the start date to 2026-09-01 and the end date to 2026-09-30
    Then the Copy button is inside the JSON block

  Scenario: Save CSV is under the total
    Given the client "Acme Ltd" and the activity "Design" exist
    And the timeblock on 2026-09-15 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Brief" exists
    When I open Reports
    And I set the start date to 2026-09-01 and the end date to 2026-09-30
    Then Save CSV is under the total

  Scenario: The pie follows the accent
    Given the client "Acme Ltd" and the activity "Design" exist
    And the timeblock on 2026-09-15 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Brief" exists
    When I open Settings
    And I choose the "Purple" accent
    And I open Reports
    And I set the start date to 2026-09-01 and the end date to 2026-09-30
    Then the first pie slice is the first "Purple" pie colour

  Scenario: Copying the JSON
    Given the client "Acme Ltd" and the activity "Design" exist
    And the timeblock on 2026-09-15 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Brief" exists
    When I open Reports
    And I set the start date to 2026-09-01 and the end date to 2026-09-30
    And I click Copy
    Then the report says "Copied"

  Scenario: Saving the CSV
    Given the client "Acme Ltd" and the activity "Design" exist
    And the timeblock on 2026-09-15 from 09:00 to 10:30 for "Design" and "Acme Ltd" described "Brief, with a comma" exists
    And the timeblock on 2026-09-16 from 13:00 to 13:45 for "Design" and "Acme Ltd" described "" exists
    When I open Reports
    And I set the start date to 2026-09-01 and the end date to 2026-09-30
    And I click Save CSV
    Then the report says it saved "Acme Ltd/Time/2026-09-01_2026-09-30.csv"
    And the file "Acme Ltd/Time/2026-09-01_2026-09-30.csv" contains
      """
      Date,Start,End,Minutes,Activity,Description
      2026-09-15,09:00,10:30,90,Design,"Brief, with a comma"
      2026-09-16,13:00,13:45,45,Design,
      """
    When the file "Acme Ltd/Time/2026-09-01_2026-09-30.csv" is overwritten with "old contents"
    And I click Save CSV
    Then the file "Acme Ltd/Time/2026-09-01_2026-09-30.csv" contains
      """
      Date,Start,End,Minutes,Activity,Description
      2026-09-15,09:00,10:30,90,Design,"Brief, with a comma"
      2026-09-16,13:00,13:45,45,Design,
      """

  Scenario: A window with no entries shows an empty state
    Given the client "Acme Ltd" and the activity "Design" exist
    When I open Reports
    And I set the start date to 2020-01-01 and the end date to 2020-01-31
    Then the report shows the empty state "No timeblocks for this client in this window."
    And Save CSV is disabled

  Scenario: A window that ends before it starts is refused
    Given the client "Acme Ltd" and the activity "Design" exist
    And the timeblock on 2026-09-15 from 09:00 to 10:00 for "Design" and "Acme Ltd" described "Brief" exists
    When I open Reports
    And I set the start date to 2026-09-01 and the end date to 2026-09-30
    And I set the end date to 2026-08-01
    Then the report shows the message "end date can't be before the start date"
    And the report table has 1 rows

  Scenario: Reports with no clients shows an empty state
    When I open Reports
    Then the report shows the empty state "No clients yet. Add one in Tracker."
    And Save CSV is disabled

  Scenario Outline: Backspace in the <field> field stays in the module
    Given the client "Acme Ltd" and the activity "Design" exist
    When I open Reports
    And I focus the "<field>" field
    Then Backspace and Escape in the focused field keep the module on the same screen

    Examples:
      | field      |
      | Start date |
      | End date   |
