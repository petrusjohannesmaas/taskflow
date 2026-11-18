Feature: Profile
  Settings, Profile holds a name, a subtitle and a picture. The Home header's
  profile menu shows them, and they survive a restart.

  Background:
    Given no settings are saved
    And the app has just started

  Scenario: The name and subtitle show in the menu and survive a restart
    When I open Settings, Profile
    And I set the profile name to "Sam"
    And I set the profile subtitle to "Writer"
    And I save the profile
    When I open the Home page
    And I open the profile menu
    Then the profile card shows the name "Sam"
    And the profile card shows the subtitle "Writer"
    When the app restarts
    And I open the profile menu
    Then the profile card shows the name "Sam"
    And the profile card shows the subtitle "Writer"

  Scenario: Adding a picture
    When I open Settings, Profile
    And I choose the test picture for the profile
    And I save the profile
    Then the Profile settings show the picture
    When I open the Home page
    And I open the profile menu
    Then the profile card shows the picture
    When the app restarts
    And I open the profile menu
    Then the profile card shows the picture

  Scenario: Removing the picture
    Given I saved "profile-photo.png" as the profile picture
    When I open Settings, Profile
    And I remove the picture
    And I save the profile
    Then the Profile settings show the empty avatar
    When I open the Home page
    And I open the profile menu
    Then the profile card shows the empty avatar

  Scenario: The card button opens Settings on Profile
    When I open the profile menu
    And I open the profile settings from the card
    Then the Profile settings are open
