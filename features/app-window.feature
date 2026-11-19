Feature: App window

  Scenario: The window has no title bar
    When the app starts
    Then the main window is not decorated

  Scenario: No screen scrolls sideways at 1366 × 768
    When I set the window to 1366 by 768
    Then Tasks, Routines, Tracker, Reports and Settings fit without scrolling sideways

  Scenario Outline: No screen scrolls sideways at 640 × 480
    When I set the window to 640 by 480
    Then the <screen> screen fits without scrolling sideways

    Examples:
      | screen   |
      | Home     |
      | Routines |
      | Tracker  |
      | Reports  |
      | Settings |

  Scenario Outline: Tracker's top bar and calendar fit the panel
    When I set the window to <width> by <height>
    And I open Tracker
    Then the tracker top bar and calendar fit inside the content panel

    Examples:
      | width | height |
      | 1366  | 768    |
      | 640   | 480    |

  Scenario: Every control shows a focus ring
    Then every control on every screen shows a focus ring
