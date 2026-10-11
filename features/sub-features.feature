Feature: Sub-feature pill
  Each module screen has a narrow vertical pill of icon buttons, one per
  sub-feature, and the main area shows the active sub-feature.

  Background:
    Given the app has just started

  Scenario Outline: A module opens on its first sub-feature
    When I click "<module>"
    Then the pill lists "<sub-features>"
    And "<first>" is the active sub-feature
    And the main area shows the empty state for "<first>"

    Examples:
      | module    | sub-features                                       | first        |
      | Time      | Tasks, Tracker, Reports                            | Tasks        |
      | Passwords | Index, Generator, TOTP                             | Index        |
      | Design    | Colour Picker, Image Tools, Background Remover     | Colour Picker |
      | Processes | Processes, Ports, Services                         | Processes    |
      | Databases | Connections, Explorer, Queries                     | Connections  |
      | Settings  | Appearance, API Keys, Update                       | Appearance   |

  Scenario: The pill sits on the right edge, centred vertically
    When I click "Databases"
    Then the pill is on the right edge, centred vertically
    And the active pill button is in the accent colour

  Scenario: Hovering shows a tooltip
    When I click "Design"
    And I hover over the "Image Tools" pill button
    Then a tooltip shows "Image Tools"

  Scenario: Clicking a pill button switches sub-feature
    When I click "Passwords"
    And I click the "TOTP" pill button
    Then "TOTP" is the active sub-feature
    And the main area shows the empty state for "TOTP"

  Scenario: Up and Down move through the pill
    When I click "Processes"
    And I press "ArrowDown" 1 time
    Then "Ports" is the active sub-feature
    And the main area shows the empty state for "Ports"
    When I press "ArrowDown" 2 times
    Then "Processes" is the active sub-feature
    When I press "ArrowUp" 1 time
    Then "Services" is the active sub-feature
