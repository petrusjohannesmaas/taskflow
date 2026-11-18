Feature: Tasks
  Tasks lists the Todoist Inbox and adds, edits, completes and deletes its
  tasks. The scenarios tagged @todoist use the real Todoist account with the
  key in .env.e2e, and every task they create starts with "[test]".

  Rule: Without a working key

    Background:
      Given no Todoist key is saved
      And the app has just started

    Scenario: Tasks asks for a key when none is saved
      When I open Tasks
      Then Tasks asks for a key in Settings, API Keys

    @todoist
    Scenario: A rejected key shows a message
      When I open Settings, API Keys
      And I type the dummy key "dummy-rejected-key" into the Todoist key field
      And I click the Save button
      And I open Tasks
      Then Tasks shows the message "Todoist rejected the API key"

    Scenario: The + button points to Settings without a key
      When I open Tasks
      And I open the add-task dialog
      Then the add-task dialog shows "Add your Todoist API key in Settings to add tasks."
      When I click "Open Settings" in the dialog
      Then the "Settings" screen is open
      And Settings opens on the API key tab

    Scenario: Backspace in the dialog title stays in the dialog
      When I open Settings, API Keys
      And I type the dummy key "dummy-key-0123" into the Todoist key field
      And I click the Save button
      And I open Tasks
      And I open the add-task dialog
      And I type "typing here" into the dialog title
      Then Backspace in the dialog field keeps the dialog open

    Scenario: Backspace in the dialog description stays in the dialog
      When I open Settings, API Keys
      And I type the dummy key "dummy-key-0123" into the Todoist key field
      And I click the Save button
      And I open Tasks
      And I open the add-task dialog
      And I type "typing here" into the dialog description
      Then Backspace in the dialog field keeps the dialog open

    Scenario: Backspace in the dialog time stays in the dialog
      When I open Settings, API Keys
      And I type the dummy key "dummy-key-0123" into the Todoist key field
      And I click the Save button
      And I open Tasks
      And I open the add-task dialog
      And I choose the date 2031-03-14 in the dialog
      And I type "09:30" into the dialog time
      Then Backspace in the dialog field keeps the dialog open

  Rule: Adding a task in the dialog

    Background:
      Given no Todoist key is saved
      And the app has just started
      And I open Settings, API Keys
      And I type the dummy key "dummy-key-0123" into the Todoist key field
      And I click the Save button

    Scenario: Typing a time in the dialog
      When I open Tasks
      And I open the add-task dialog
      And I choose the date 2031-03-14 in the dialog
      And I type "930" into the dialog time
      And I leave the dialog time field
      Then the dialog time field holds "09:30"
      When I type "21.5" into the dialog time
      And I leave the dialog time field
      Then the add-task dialog shows "Enter a time such as 09:30."

    Scenario: Picking a time from the wheels
      When I open Tasks
      And I open the add-task dialog
      And I choose the date 2031-03-14 in the dialog
      And I pick hour 14 and minute 30 from the time wheels
      Then the dialog time field holds "14:30"

    Scenario: Closing the dialog offers Undo
      When I open Tasks
      And I open the add-task dialog
      And I type "Draft task" into the dialog title
      And I press Escape in the dialog
      Then the add-task dialog is closed
      And a toast says "Task discarded"
      When I click Undo
      Then the add-task dialog is open
      And the dialog title field holds "Draft task"

    Scenario: Closing an empty dialog shows no toast
      When I open Tasks
      And I open the add-task dialog
      And I press Escape in the dialog
      Then the add-task dialog is closed
      And there is no toast

  Rule: With the Todoist account

    Background:
      Given no Todoist key is saved
      And the app has just started
      And the Todoist key from .env.e2e is saved in Settings, API Keys
      And I open Tasks

    @todoist
    Scenario: The Inbox is listed
      Given the Todoist Inbox has the task "[test] Listed task" described "Listed notes" due 2031-03-14 at 09:30
      When I open Tasks again
      Then the Tasks list shows "[test] Listed task" described "Listed notes" due 2031-03-14 at 09:30

    @todoist
    Scenario: Adding a task
      When I add the task "[test] Plain task"
      Then the Tasks list shows "[test] Plain task"
      And the Todoist Inbox has the task "[test] Plain task"

    @todoist
    Scenario: Adding a task with a date and time
      When I add the task "[test] Timed task" described "Bring the folder" due 2031-03-14 at 14:30
      Then the Tasks list shows "[test] Timed task" described "Bring the folder" due 2031-03-14 at 14:30
      And Todoist shows "[test] Timed task" due 2031-03-14 at 14:30

    @todoist
    Scenario: Adding a task in the dialog
      When I open the add-task dialog
      And I type "[test] Dialog task" into the dialog title
      And I choose the date 2031-03-14 in the dialog
      And I type "1430" into the dialog time
      And I leave the dialog time field
      And I click Add in the dialog
      Then the add-task dialog is closed
      And the Tasks list shows "[test] Dialog task" described "" due 2031-03-14 at 14:30

    @todoist
    Scenario: An empty title adds nothing
      When I open the add-task dialog
      And I click Add in the dialog with the title empty
      Then the add-task dialog shows "Enter a title for the task."

    @todoist
    Scenario: The time field waits for a date
      When I open the add-task dialog
      Then the time field is disabled
      When I choose the date 2031-03-14 in the dialog
      Then the time field is enabled

    @todoist
    Scenario: Tasks sort into Upcoming, Overdue and Unplanned
      Given the Todoist Inbox has the task "[test] Overdue column" described "" due yesterday at 09:00
      And the Todoist Inbox has the task "[test] Today column" described "" due today at 09:00
      And the Todoist Inbox has the task "[test] Tomorrow column" described "" due tomorrow at 09:00
      And the Todoist Inbox has the task "[test] Three day column" described "" due plus3 at 09:00
      And the Todoist Inbox has the task "[test] Ten day column" described "" due plus10 at 09:00
      And the Todoist Inbox has the task "[test] No date column" described "" with no due date
      When I open Tasks again
      Then the Tasks column "Upcoming" holds "[test] Today column, [test] Tomorrow column, [test] Three day column, [test] Ten day column"
      And the Tasks column "Overdue" holds "[test] Overdue column"
      And the Tasks column "Unplanned" holds "[test] No date column"

    @todoist
    Scenario: Due pills show Today, Tomorrow and the weekday
      Given the Todoist Inbox has the task "[test] Today pill" described "" due today at 09:00
      And the Todoist Inbox has the task "[test] Tomorrow pill" described "" due tomorrow at 09:00
      And the Todoist Inbox has the task "[test] Three day pill" described "" due plus3 at 09:00
      When I open Tasks again
      Then the task "[test] Today pill" shows the "Today" pill
      And the task "[test] Tomorrow pill" shows the "Tomorrow" pill
      And the task "[test] Three day pill" due plus3 shows its weekday pill

    @todoist
    Scenario: A task far ahead shows its date
      Given the Todoist Inbox has the task "[test] Ten day task" described "" due plus10 at 09:00
      When I open Tasks again
      Then the task "[test] Ten day task" due plus10 shows its date and no pill

    @todoist
    Scenario: Completing a task removes it from its column
      Given the Todoist Inbox has the task "[test] Finish column" described "" due today at 09:00
      When I open Tasks again
      And I mark the task "[test] Finish column" done
      Then the Tasks column "Upcoming" does not hold "[test] Finish column"

    @todoist
    Scenario: Editing a task's date moves it to another column
      Given the Todoist Inbox has the task "[test] Move column" described "" due today at 09:00
      When I open Tasks again
      And I edit the task "[test] Move column" to "[test] Move column" described "" due yesterday at 09:00
      Then the Tasks column "Overdue" holds "[test] Move column"
      And the Tasks column "Upcoming" does not hold "[test] Move column"

    @todoist
    Scenario: Editing a task
      Given the Todoist Inbox has the task "[test] Before edit" described "Old notes" due 2031-03-14 at 09:30
      When I open Tasks again
      And I edit the task "[test] Before edit" to "[test] After edit" described "New notes" due 2031-04-02 at 16:45
      Then the Tasks list shows "[test] After edit" described "New notes" due 2031-04-02 at 16:45
      And Todoist shows "[test] After edit" due 2031-04-02 at 16:45

    @todoist
    Scenario: Renaming a task keeps its date and time
      Given the Todoist Inbox has the task "[test] Keep my date" described "Notes" due 2031-03-14 at 09:30
      When I open Tasks again
      And I rename the task "[test] Keep my date" to "[test] Kept my date"
      Then the Tasks list shows "[test] Kept my date" described "Notes" due 2031-03-14 at 09:30
      And Todoist shows "[test] Kept my date" due 2031-03-14 at 09:30

    @todoist
    Scenario: Backspace in the edit fields stays in the module
      Given the Todoist Inbox has the task "[test] Edit keys" described "Notes" due 2031-03-14 at 09:30
      When I open Tasks again
      And I start editing the task "[test] Edit keys"
      And I type "typing here" into the edit title field
      Then Backspace and Escape in the focused field keep the module on the same screen
      When I type "typing here" into the edit description field
      Then Backspace and Escape in the focused field keep the module on the same screen
      When I type "09:30" into the edit time field
      Then Backspace and Escape in the focused field keep the module on the same screen

    @todoist
    Scenario: Clearing a task's date
      Given the Todoist Inbox has the task "[test] Dated task" described "" due 2031-03-14 at 09:30
      When I open Tasks again
      And I clear the date of the task "[test] Dated task"
      Then the Tasks list shows "[test] Dated task" with no date
      And Todoist shows "[test] Dated task" with no due date

    @todoist
    Scenario: Completing a task
      Given the Todoist Inbox has the task "[test] Finish me" described "" due 2031-03-14 at 09:30
      When I open Tasks again
      And I mark the task "[test] Finish me" done
      Then the Tasks list no longer shows "[test] Finish me"
      And Todoist no longer lists "[test] Finish me" in the Inbox

    @todoist
    Scenario: Deleting a task
      Given the Todoist Inbox has the task "[test] Delete me" described "" due 2031-03-14 at 09:30
      When I open Tasks again
      And I delete the task "[test] Delete me" and confirm
      Then the Tasks list no longer shows "[test] Delete me"
      And Todoist no longer lists "[test] Delete me" in the Inbox
