Feature: App window

  Scenario: The window has no title bar
    When the app starts
    Then the main window is not decorated

  Scenario: No screen scrolls sideways at 1366 × 768
    When I set the window to 1366 by 768
    Then Tasks, Routines, Tracker, Reports and Settings fit without scrolling sideways

  Scenario: Every control shows a focus ring
    Then every control on every screen shows a focus ring
