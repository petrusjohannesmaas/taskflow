Feature: Main menu
  The app opens on a main menu, styled like a video game menu.

  Background:
    Given the app has just started

  Scenario: The menu lists the items in order
    Then the main menu panel lists "Tasks, Passwords, Design, Processes, Databases, Settings, Quit"
    And every menu item has its own icon

  Scenario: The wordmark, hero, version and key hint are shown
    Then the Knipmes wordmark is at the top of the panel
    And the hero image fills the area to the right of the panel
    And the bottom left shows the version "v0.1.0"
    And the bottom right shows the key hint "↵ Select"

  Scenario: Tasks is selected at start
    Then "Tasks" is the selected menu item

  Scenario: The selected item stands out
    Then the selected menu item is larger than the others
    And the selected menu item's icon is in the accent colour
    And the other menu items are muted

  Scenario: Hovering selects an item
    When I hover over "Databases"
    Then "Databases" is the selected menu item

  Scenario: Up and Down move the selection
    When I press "ArrowDown" 2 times
    Then "Design" is the selected menu item
    When I press "ArrowUp" 1 time
    Then "Passwords" is the selected menu item

  @closes-app
  Scenario: Clicking Quit closes the app
    When I click "Quit"
    Then the app closes with no confirmation

  @closes-app
  Scenario: Pressing Enter on Quit closes the app
    When I press "ArrowUp" 1 time
    And I press "Enter" 1 time
    Then the app closes with no confirmation
