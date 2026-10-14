Feature: Tracker clients and activities
  Tracker keeps the clients and activities that timeblocks are recorded for.
  They are added, chosen and deleted from the pickers in the top bar, and each
  client has a Time folder under the Work folder. These scenarios use the
  temporary Work folder and database of the end-to-end build.

  Background:
    Given no clients or activities exist
    And the app has just started
    When I open Tracker

  Scenario: Adding a client creates its Time folder
    When I add the client "Acme Ltd"
    Then the client list shows "Acme Ltd"
    And the "Client" picker shows "Acme Ltd"
    And the Time folder of "Acme Ltd" exists

  Scenario: A client name with a slash is refused
    When I add the client "Acme/Sons"
    Then the message "slash" is shown
    And the client list is empty
    And no folder named "Acme" exists in the Work folder

  Scenario: A name that is already a client is not offered as a new one
    When I add the client "Acme Ltd"
    And I open the "Client" picker
    And I type "ACME ltd" into the "New client" field
    Then no button "Add client" is offered
    And the client list shows only "Acme Ltd"

  Scenario: Choosing an existing client from the picker
    Given the client "Acme Ltd" and the activity "Design" exist
    When I open Tracker again
    And I open the "Client" picker
    And I choose "Acme Ltd"
    Then the "Client" picker shows "Acme Ltd"

  Scenario: The picker filters as the name is typed
    Given the client "Acme Ltd" and the activity "Design" exist
    And the client "Beta Ltd" exists
    When I open Tracker again
    And I open the "Client" picker
    And I type "Beta" into the "New client" field
    Then the client list shows only "Beta Ltd"

  Scenario: An existing Time folder is kept when the client is added
    Given the Work folder has "Old Co/Time/2026-09-01_2026-09-30.csv"
    When I add the client "Old Co"
    Then the client list shows "Old Co"
    And the file "Old Co/Time/2026-09-01_2026-09-30.csv" still exists

  Scenario: Deleting a client removes its Time folder and keeps the rest
    Given the client "Acme Ltd" exists with the files "Acme Ltd/Time/report.csv" and "Acme Ltd/contract.pdf"
    When I open Tracker again
    And I ask to delete the client "Acme Ltd"
    Then the confirmation mentions "Acme Ltd", "0 timeblocks", "~/Documents/Work/Acme Ltd/Time/" and "CSV"
    When I confirm the deletion
    Then the client list is empty
    And the Time folder of "Acme Ltd" is gone
    And the file "Acme Ltd/contract.pdf" still exists

  Scenario: Cancelling the delete keeps everything
    Given the client "Acme Ltd" exists with the files "Acme Ltd/Time/report.csv" and "Acme Ltd/contract.pdf"
    When I open Tracker again
    And I ask to delete the client "Acme Ltd"
    And I cancel the deletion
    Then the client list shows "Acme Ltd"
    And the file "Acme Ltd/Time/report.csv" still exists

  Scenario: Adding an activity
    When I add the activity "Design review"
    Then the activity list shows "Design review"
    And the "Activity" picker shows "Design review"

  Scenario: Deleting an activity
    Given the activity "Design review" exists
    When I open Tracker again
    And I ask to delete the activity "Design review"
    Then the confirmation mentions "Design review" and "0 timeblocks"
    When I confirm the deletion
    Then the activity list is empty

  Scenario: Clients and activities survive a restart
    When I add the client "Persistent Co"
    And I add the activity "Persistent work"
    And the app restarts
    And I open Tracker
    And I open the "Client" picker
    Then the client list shows "Persistent Co"
    When I open the "Activity" picker
    Then the activity list shows "Persistent work"

  Scenario Outline: Backspace in the <field> field stays in the module
    When I open the "<picker>" picker
    And I type "typing here" into the "<field>" field
    Then Backspace and Escape in the picker's field keep the module on the same screen

    Examples:
      | picker   | field        |
      | Client   | New client   |
      | Activity | New activity |

  Scenario: Backspace in the description field stays in the module
    When I type "typing here" into the "What are you working on?" field
    Then Backspace and Escape in the focused field keep the module on the same screen