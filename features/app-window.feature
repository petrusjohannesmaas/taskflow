Feature: App window

  Scenario: The window has no title bar
    When the app starts
    Then the main window is not decorated
