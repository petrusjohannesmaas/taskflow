# Knipmes design

Knipmes is a desktop utility app for developers. It is a Tauri 2 app with a Svelte 5 frontend, and it targets Debian 13. The main machine runs Hyprland on Wayland at 1366 × 768.

The app opens on a main menu, styled like a video game menu. Each menu item opens a module screen, and each module has sub-features that the user switches between with a pill of icon buttons.

## Stack

- Tauri 2.12 with a Rust backend in `src-tauri/`.
- Svelte 5 in runes mode, with Vite and TypeScript, in `src/`. Event handlers use attributes such as `onclick`. No Svelte 4 syntax.
- Tailwind 4 through `@tailwindcss/vite`. Tailwind scans `src/` only, so it ignores the imported project folders.
- Lucide icons through `@lucide/svelte`.
- Geist through `@fontsource-variable/geist`, bundled into the build, with `system-ui` as the fallback.
- `tauri-plugin-store` for settings, `tauri-plugin-clipboard-manager` for the clipboard, and `tauri-plugin-dialog` (with `@tauri-apps/plugin-dialog`) for the file dialog.
- `keepass` reads KeePass databases, `totp-rs` and `base32` make TOTP codes, and `rand` makes generated passwords. `keepass` is built without its writer, so the app cannot change a database.
- `rusqlite` with its bundled SQLite for the database, `reqwest` with rustls for Todoist, `keyring` for the Todoist API key, `chrono` for time zones, and `serde` with `serde_json`. `wiremock`, `tempfile` and `tokio` are dev-dependencies for the Rust tests.

The repository root also holds older projects imported with their history: `docker-manager/`, `logwatch/`, `procmap/` and `time-tracker/`. The app neither builds nor depends on them, and there is no root Cargo workspace.

## Layout

```
src/
  main.ts                    loads settings, then mounts App
  App.svelte                 shows the main menu or the open module, with the transition
  app.css                    Tailwind, shared colour variables, focus ring, primary button
  lib/platform.ts            the only code that calls Tauri APIs
  lib/errors.ts              the error kinds the backend returns, and the text to show for an error
  lib/settings.svelte.ts     theme and accent state, saved through platform.ts
  lib/navigation.svelte.ts   selected menu item, open module, active sub-feature
  lib/keys.ts                turns key presses into navigation actions
  lib/motion.ts              the fade and slide between screens, and the reduced-motion check
  lib/accents.ts             the nine accent colours
  themes/                    one CSS file per theme, and index.ts listing them
  modules/registry.ts        menu items in order
  modules/<id>/              one folder per module, with an api.ts of typed backend calls when the module has a backend
  modules/time/              Tracker.svelte with TopBar, Picker, WeekCalendar, WeekList and TimeblockModal, calendar.ts (week, grid and snapping maths) and api.ts
  modules/passwords/         Index.svelte, Generator.svelte and Totp.svelte, VaultGate.svelte (chooses, remembers and unlocks the file), search.ts (the debounced search) and api.ts
  components/                MainMenu, ModuleScreen, SubFeaturePill, Tooltip, EmptyState, ConfirmDialog
  assets/                    hero.webp, brand/wordmark.svg, brand/k.svg
  test/setup.ts              Vitest setup: clears IPC mocks, stubs matchMedia and animate
  test/fake-store.ts         a fake store for component tests
features/                    Gherkin files, with step definitions in features/step-definitions/
  fixtures/passwords.kdbx     the throwaway KeePass database the Passwords tests unlock
  step-definitions/app.ts     launching, closing and restarting the app between scenarios, and the e2e folder
  step-definitions/todoist.ts  the Todoist key from .env.e2e, and cleanup of test tasks
scripts/                     logo generator and desktop entry installer
vite.config.ts               Vite, with the Tailwind and Svelte plugins, and the Vitest config
wdio.conf.ts                 the WebdriverIO config, sharing the binary path with the steps
src-tauri/
  Cargo.toml                 package, dependencies, and the optional `wdio` feature
  build.rs                   Tauri build script
  src/main.rs                the binary entry point, which calls knipmes_lib::run
  src/lib.rs                 Tauri builder, plugins, managed state, command registration, wdio plugins behind the feature
  src/paths.rs               the data folder and the Work folder, with the e2e overrides
  src/db.rs                  opens knipmes.db, runs the migrations, copies the file first
  src/error.rs               AppError, the { kind, message } error every command returns
  src/secrets.rs             the SecretStore trait, with the keyring store and the e2e file store
  src/todoist.rs             the Todoist client
  src/tracker.rs             clients, activities, timeblocks and the Time folders
  src/timer.rs               the one live timer: start, pause, stop, and the blocks a run saves
  src/routines.rs            the routine windows, items, dated edits and day states
  src/clock.rs               today's date and the current time, whose date a wdio build can set
  src/reports.rs             the report query and the CSV save
  src/passwords.rs           the one open vault, shared by the commands, and the clipboard copy
  src/vault.rs               reads a KeePass database: unlock, search, username, password and TOTP
  src/totp.rs                reads an entry's TOTP settings and makes its code
  src/generator.rs           password and passphrase generation, with words.txt as the word list
  src/commands.rs            thin #[tauri::command] wrappers over the functions above
  examples/make_passwords_fixture.rs   rebuilds features/fixtures/passwords.kdbx
  tauri.conf.json            window, bundle and security config
  tauri.wdio.json            config merged into e2e builds only, adding the wdio capability
  capabilities/default.json  app permissions, used by every build
  capabilities/wdio.json     test plugin permissions, applied only to e2e builds
  app-icon.svg               source for the generated icons/ folder
  icons/                     the generated icon set
```

## Modules

Each module is a folder in `src/modules/<id>/`:

- `index.ts` exports the module's id, title, Lucide icon and its sub-features in pill order. Each sub-feature has an id, a name, an icon and a loader, `() => import('./<SubFeature>.svelte')`.
- One `.svelte` file per sub-feature. It receives its sub-feature as the `subFeature` prop. A placeholder sub-feature renders `<EmptyState {subFeature} />`.

`src/modules/registry.ts` lists the menu items in order: Time, Passwords, Design, Processes, Databases, Settings and Quit. Quit is an action, not a module. The menu imports only the modules' `index.ts` metadata. A sub-feature's component loads the first time it is shown, so module code stays out of the startup bundle.

The first module is Time (`src/modules/time/`), with the sub-features Tasks, Routines, Tracker and Reports. The module is called Time and its first sub-feature keeps the name Tasks.

To add a module, create its folder with the same two kinds of file and add it to the registry. To add a sub-feature, add its `.svelte` file and an entry in the module's `index.ts`.

## Navigation

`navigation.svelte.ts` holds three values in memory: the selected menu item, the open module (none on the main menu) and the active sub-feature. Nothing here is saved, so a restart selects Time again.

1. `App.svelte` has one window `keydown` handler.
2. `keys.ts` turns the key into an action: up, down, enter, back or nothing.
3. The handler applies the action to the main menu or to the open module's pill. Inside a module, Up and Down move through the pill and wrap around at the ends.

`keys.ts` returns nothing for Escape and Backspace while focus is in an input, a textarea, a select or an editable element, so typing never leaves a module.

A module always opens on its first sub-feature. Going back selects the module the user left.

Hovering selects a menu item on `mousemove`, not `mouseenter`. Pill tooltips also show on `mousemove`, as well as on `mouseenter` and keyboard focus. WebDriver only sends `mousemove`, and a resting mouse never undoes a keyboard choice. `navigation.activate()` handles both a click and Enter: Quit calls `platform.quit()` at once, with no confirmation.

Screen changes use `screenTransition` from `src/lib/motion.ts`: Svelte's `fly` with a 150 ms fade and an 8 px slide. It reads `matchMedia('(prefers-reduced-motion: reduce)')` each time a transition starts, and uses a duration of 0 when it matches. Svelte's own `prefersReducedMotion` isn't used, because it reads the setting once, when the module loads. Both screens are absolutely positioned, so the outgoing one fades out over the incoming one.

The keydown handler only cancels keys the shell used. Arrow keys don't scroll, and Enter on the menu doesn't also click a focused button that isn't the selected one. Inside a module, Enter is left to the focused control.

## Theming

- Each theme is a CSS file in `src/themes/` that sets the colour variables on `:root[data-theme="<id>"]`. `src/themes/index.ts` lists the themes for the Appearance selector. To add a theme, add a CSS file that sets the same variables, and add it to the list.
- Light and Dark use the named colours from libadwaita 1.7 (`defaults-light.css` and `defaults-dark.css`, extracted from the installed library with `gresource`). The variables follow libadwaita's names, such as `--window-bg-color` and `--window-fg-color`. Variables shared by every theme (`--border-color`, `--dim-fg-color` and `--accent-fg-color`) live in `app.css`.
- `src/themes/index.ts` imports the theme files, so adding a theme touches only `src/themes/`.
- The settings code sets `--accent-bg-color` on `<html>` from the accent list. Each theme derives `--accent-color`, used for accent text and icons, the way libadwaita does. In Light that is `oklab(from var(--accent-bg-color) min(l, 0.5) a b)`, and in Dark it is `max(l, 0.85)`. `--accent-fg-color` is white, for text on accent backgrounds.
- Tailwind's `@theme` block maps the variables to utility classes.
- Focus rings and primary buttons use `--accent-bg-color`, the accent the user picked. `--accent-color` is the lightness-clamped variant, kept for accent text and icons so they stay readable on both backgrounds.
- `settings.json` in the app data folder holds `theme` (`light` or `dark`, default `dark`) and `accent` (default `blue`). An unknown value falls back to the default. `main.ts` loads the settings before mounting, so the first frame already has the right theme.
- A change applies at once and is then saved. Saves run one after another, because two quick changes would otherwise interleave their store writes. The Appearance page (`src/modules/settings/Appearance.svelte`) logs a failed save rather than undoing the change.
- The Appearance page lists the themes from `src/themes/index.ts`, so a new theme appears there without UI changes. The chosen theme's button uses `.btn-primary`.

## Platform boundary

`src/lib/platform.ts` wraps every Tauri call:

- `getAppVersion()` uses `getVersion()` from `@tauri-apps/api/app`.
- `quit()` uses `exit(0)` from `@tauri-apps/api/app`.
- `loadSettings()` and `saveSettings()` use `LazyStore` from `@tauri-apps/plugin-store`. End-to-end builds use `settings.e2e.json` instead, so test runs never touch the user's settings.

- `loadVaultPath()` and `saveVaultPath(path)` keep the last KeePass file's path in the same store, under `vaultPath`. `pickDatabase()` asks the system file dialog for one `.kdbx` file, with `open` from `@tauri-apps/plugin-dialog`, and returns `null` when the user cancels. In an end-to-end build it first returns `window.__knipmesDialogAnswer` when a scenario has set one, because WebDriver can't drive the dialog (see Tests).
- `call(command, args)` wraps `invoke` from `@tauri-apps/api/core`. A module's `api.ts` uses it to give each backend command a typed function, so `platform.ts` stays the only file that imports `@tauri-apps/*`. Frontend tests fake a command with `mockIPC`.

Components never import `@tauri-apps/*` directly.

Tauri turns a Rust command argument such as `client_id` into `clientId` on the JavaScript side, so `api.ts` passes `clientId`. The fields of a struct sent as one argument, such as a timeblock's `client_id`, keep their names. `mockIPC` can't catch a wrong name, so the end-to-end scenarios do.

## Backend

The Rust side is the authority for every rule. A screen may repeat the title, time-needs-a-date and date-order checks to give quicker feedback, but Rust checks them again and its answer wins. Each `#[tauri::command]` in `commands.rs` is a thin wrapper over a plain function that `cargo test` can call without a window. A command returns an `AppError`, `{ kind, message }`, where `message` is ready to show as it is and `kind` is `no_key`, `rejected_key`, `network`, `invalid` or `storage`, so a screen can react to the kind. Commands that touch the keyring run on a blocking thread, so a slow Secret Service call can't stall the app.

`lib.rs` builds the managed state once at startup:

- the paths (`paths.rs`), which are the app data folder, `~/.local/share/com.petrusjohannesmaas.knipmes/`, and the Work folder, `~/Documents/Work/`.
- one SQLite connection behind a mutex (`db.rs`).
- the open vault (`passwords.rs`), empty until the user chooses a file.
- a `SecretStore` (`secrets.rs`). The normal build uses the system keyring through `keyring`, under the service `com.petrusjohannesmaas.knipmes` and the entry `todoist-api-key`.

Commands:

| Area | Commands |
|---|---|
| Todoist key | `todoist_key_status` returns whether a key is saved and never the key. `save_todoist_key`. `remove_todoist_key`. If reading the status fails, Settings, API Keys shows the error with a Retry button. |
| Tasks | `list_tasks`, `add_task`, `update_task`, `complete_task`, `delete_task`. |
| Tracker | `list_clients`, `add_client`, `delete_client`, `list_activities`, `add_activity`, `delete_activity`, `list_timeblocks`, `add_timeblock`, `update_timeblock`, `delete_timeblock`, `timer_state`, `start_timer`, `pause_timer`, `stop_timer`, `update_timer`. |
| Reports | `report_entries`, `save_report_csv`. |
| Routines | `routine_day`, `set_routine_state`, `add_routine_item`, `rename_routine_item`, `remove_routine_item`. |
| Passwords | `passwords_status`, `passwords_open`, `passwords_unlock`, `passwords_search`, `passwords_copy_field`, `passwords_totp`, `generate_password`, `generate_passphrase`, `copy_text`. |
| End-to-end only | `e2e_set_today`, `e2e_reset_routines`, `e2e_reset_vault` and `e2e_read_clipboard`, which exist only in a `wdio` build. |

## Data

All modules share one database, `knipmes.db` in the app data folder. `PRAGMA user_version` holds the number of migrations applied, and each module adds its migrations to one numbered list in `db.rs`. Before the app applies pending migrations to an existing file, it copies the file to `knipmes.db.bak`, replacing any older copy. It runs the migrations in one transaction, so a failed one leaves the file as it was. A file whose version is higher than the app's migration list is refused, because it came from a newer app. Every connection sets `PRAGMA foreign_keys = ON`.

Tracker tables:

- `clients(id, name, name_key UNIQUE)` and `activities(id, name, name_key UNIQUE)`. `name_key` is the trimmed name in lower case, so "Acme" and "acme" count as the same name, including for letters beyond ASCII.
- `timeblocks(id, client_id, activity_id, date, start_time, end_time, description)`. `date` is `YYYY-MM-DD`, and the times are `HH:MM` in 24-hour form, stored as typed with no time zone. Both ids are foreign keys with `ON DELETE CASCADE`. A check requires `end_time > start_time`, which compares correctly because the times are zero-padded. `description` may be empty.
- `timer(id, client_id, activity_id, description, started_at, paused_at, paused_seconds)`, with at most one row (`CHECK (id = 1)`). The times are local `YYYY-MM-DDTHH:MM:SS` with no time zone, like the timeblocks. `paused_at` is set while the timer is paused. `paused_seconds` adds up the finished pauses. Both ids are foreign keys with no cascade, and the delete commands refuse a client or an activity the timer uses before SQLite would.

Routine tables:

- `routine_items(id, slot, first_day, end_day)`. `slot` is one of the five window keys, enforced by a check. `first_day` is the first day the item shows. `end_day` is empty while the item is live, and otherwise the first day it no longer shows. Dates are `YYYY-MM-DD` text.
- `routine_titles(item_id, from_day, title)`, with the item and the day as the key. An item's title on a day is the row with the latest `from_day` on or before that day.
- `routine_states(item_id, day, state)`, with the item and the day as the key. `state` is `ticked` or `crossed`. An open item has no row. Both tables cascade when an item is deleted.

A timeblock's duration is worked out from its times and never stored. A report window is a pair of calendar days, both included.

## Todoist

`todoist.rs` calls `https://api.todoist.com/api/v1` with `reqwest`, sending `Authorization: Bearer <key>`. The key comes from the `SecretStore` on each call, and no command returns it. The client takes its base URL as an argument, so the Rust tests point it at a `wiremock` server.

- The Inbox is the project from `GET /projects` whose `inbox_project` is true. List endpoints return `results` and `next_cursor`, and the client follows the cursor until it is empty.
- `GET /tasks?project_id=<inbox>` lists tasks. `POST /tasks` creates one in the Inbox. `POST /tasks/{id}` updates, `POST /tasks/{id}/close` completes and `DELETE /tasks/{id}` deletes.
- A date alone is sent as `due_date` (`YYYY-MM-DD`). A date and time is sent as `due_datetime` in UTC, converted from this computer's time zone, such as `2026-10-12T12:30:00Z`. Clearing the date sends `due_string: "no date"`.
- The live API puts the due value in `due.date`: `YYYY-MM-DD` for a date, or a full moment such as `2031-03-14T07:30:00Z` for a date and time. It sends no `datetime` key, so the client reads `datetime` when present and `date` otherwise. A moment with `Z` or an offset is converted to local time for display. One without is a floating time and is shown as it is.
- `update_task` sends a due value only when the caller asks to change the date or time. A title or description edit leaves the due value alone, so a recurring task keeps its recurrence. The command takes this as the `keep_due` field of `TaskInput`. The Tasks screen sets `keep_due` when the edit form's date and time still match the task, and leaves it out when either changed.
- Building the HTTP client returns an error when it fails. It never falls back to a client with no timeout.
- A request that Todoist rejects, or that cannot connect, becomes an error message with the HTTP status when there is one. A 401 or 403 becomes "Todoist rejected the API key.", and Tasks adds "Check the key in Settings, API Keys." after it.

## Tracker

- A client name is trimmed, then refused when it is empty, `.` or `..`, contains `/` or a NUL character, or matches an existing `name_key`. An activity name follows the same rules except the folder ones.
- Adding a client creates `~/Documents/Work/<name>/Time/` first, with `create_dir_all`, and inserts the row only if that worked. An existing folder is kept as it is.
- Deleting a client runs in one transaction. It deletes the rows, which cascade to the timeblocks, then deletes the `Time` folder, then commits. If the folder cannot be deleted, the transaction rolls back and nothing changes. A missing `Time` folder is not an error.
- The folder delete looks at `<name>/Time` with `symlink_metadata`. A symlink is removed as a link, a directory with `remove_dir_all`, and nothing else is touched. The rest of `~/Documents/Work/<name>/` is never deleted.
- Only a missing row says "no longer exists". Any other database failure is returned as the real `storage` error. `tracker.rs` and `reports.rs` share one client lookup.
- Deleting an activity cascades to its timeblocks. `list_clients` and `list_activities` return each row's timeblock count, so the confirmation can show it.
- A timeblock needs an existing client and activity, a real calendar date, and two `HH:MM` times with the end after the start. Timeblocks may overlap, and one never crosses midnight. `list_timeblocks(from, to)` returns the timeblocks of those days, both included, oldest first by date and then start time, and refuses an end before the start.
- Tracker is a top bar, a week navigator, and a calendar or list view of one week. `Tracker.svelte` owns the clients, the activities, the week's timeblocks and the timer state, and reloads them after every change, because deleting a client or an activity also deletes timeblocks. The other components take them as props.
- The top bar holds the description, the Activity and Client pickers, the live counter, Start/Pause and Stop. A picker lists the existing names, adds the typed name when it is new, and deletes one after the confirmation with its timeblock count. Stop is available while the timer runs or is paused. There is no separate clients and activities panel.
- The calendar shows Monday to Friday, 00:00 to 24:00 in one scrolling column per day, on a 5-minute grid. `calendar.ts` holds the pure functions: the Monday of a week, the ISO week number, the label ("This week · W42", or the date range and week number), minutes to pixels and back, and snapping. Overlapping blocks draw in the same column, one over the other.
- Dragging over an empty slot or clicking one makes an unsaved draft block, a click making 30 minutes, and opens `TimeblockModal`. Nothing is stored until Update. The modal has its own description, client and activity. A new block starts with the top bar's values, and nothing typed or chosen in the modal reaches the top bar or the running timer. The modal's pickers add but do not delete. Dragging a stored block's top or bottom edge saves the new time with `update_timeblock` when the pointer is let go, and a refusal shows the message and puts the block back. An edge stops at 23:59.
- The list view shows the week's timeblocks grouped by day, Monday to Sunday, only for days that have any.
- Week navigation, the view and the open modal are kept in memory only.

## Timer

`timer.rs` holds the one live timer in the `timer` table, so it survives a restart and keeps counting while the app is closed. Every function takes the current time as an argument, so `cargo test` sets it. The commands get it from `Clock::now()`.

- `start_timer` needs a description, a client and an activity, and names what is missing. On a paused timer it resumes, adding the pause to `paused_seconds`.
- `pause_timer` sets `paused_at`. `update_timer` changes the description, client, activity and start while the timer exists. The start can't move later than the current minute.
- `timer_state` returns today's date and, when a timer exists, its fields, whether it is paused, and the seconds it has run. The screen counts on from that number and asks again when it is shown.
- The time that ran is the wall clock from `started_at` to now, or to `paused_at`, minus `paused_seconds`. A run's block starts as long after `started_at` as the run spent paused, which is `paused_seconds` plus any pause still open at the stop, rounded down to the 5-minute grid, and ends at the stop, rounded up. A run that would round to nothing gets 5 minutes.
- `stop_timer` saves one timeblock per calendar day the run touches, the first ending at 23:59 and the next starting at 00:00, and deletes the timer row in the same transaction. It returns the saved blocks.
- The calendar draws the live run as a block from the current minute minus the time that ran, to the current minute. Its top edge moves the start through `update_timer`. Its bottom edge follows the clock and can't be dragged.
- The screen keeps the run the backend last reported, the seconds it had then, and the minute of the day it was at. A one-second interval adds a second and reads the clock while a run is going, and the `$effect` that made it clears the interval when the screen closes or the run pauses, which is what freezes the counter and the live block together.
- The screen checks for the description, a client and an activity itself, so Start is refused without a round trip, and names them in the backend's own words. Every other answer comes from the backend and is shown as it arrives.
- While a run exists, a change to the top bar's description, client or activity is a change to the run, so it goes to `update_timer`: on the field losing focus for the description, and as soon as a picker choice is made. A run that was already going when Tracker opened fills the top bar once, and a later reload leaves the fields alone so it cannot undo what is being typed.
- A reload never clears a message on screen. Each change clears it when it succeeds and leaves it when it is refused, so a reload still on its way cannot wipe a message the user has just been given.

## Routines

Routines is a daily checklist in five fixed windows. `routines.rs` holds every rule as plain functions that take today's date as an argument, so `cargo test` picks the day. The command wrappers get today from the `Clock` in `clock.rs`, which reads the local date.

- The windows are fixed in Rust, in this order, with these keys: `morning_routine` ("Morning routine"), `morning_session` ("Morning session"), `lunch_routine` ("Lunch routine"), `afternoon_session` ("Afternoon session") and `evening` ("Evening"). No command adds, renames, removes or reorders a window.
- An item shows on a day from its `first_day` up to, but not including, its `end_day`. Items show in the order they were added, which is their id, so a rename keeps an item's place. A title can repeat.
- Every edit starts today. `add_routine_item(slot, title)` creates an item whose first day is today. `rename_routine_item(id, title)` adds a title row from today, and a second rename on the same day replaces the first. `remove_routine_item(id)` sets the end day to today and deletes the item's states from today onward. An item whose first day is today was never shown earlier, so it is deleted outright. These commands take no date, so no screen can change an earlier day. Renaming or removing an item that already ended answers "That item no longer exists."
- A title is trimmed and refused when empty with "Enter a title for the item."
- `routine_day(date)` returns `{ date, today, weekend, windows }`, where each window is `{ key, name, items }` and each item is `{ id, title, state }` with `state` set to `open`, `ticked` or `crossed`. With no date it uses today, and a date that isn't a real `YYYY-MM-DD` is refused. On a Saturday or Sunday `weekend` is true and `windows` is empty.
- `set_routine_state(item_id, date, state)` works on any day, past, today or future. It refuses a weekend date and a day the item doesn't show on. Setting `open` deletes the row.
- The screen uses the `today` from `routine_day` and has no clock of its own. It disables the add field, rename and remove while the date shown is before `today`, and says "Checklist changes start today. Go to today to change them." on a past weekday. An open rename form closes when the date shown becomes a past day. The state buttons stay available. A change made on a future day shows on that day, because the item starts today. The day switcher works out the previous and next dates in TypeScript and asks `routine_day` for them.
- `Routines.svelte` owns the day and reloads it after every change, as Tracker does. `RoutineWindow.svelte` shows one window with its items and its add field.

## Reports

`report_entries(client_id, from, to)` returns that client's timeblocks with their activity names, oldest first, for the days from `from` to `to`. It refuses an end date before the start date. The screen works out the per-activity totals, the pie slices, the JSON text and the CSV text from those entries in plain TypeScript functions, so the table, the JSON and the CSV always agree.

- When loading a different client fails, the dropdown returns to the client the table shows. A refused date window stays in its field, and the table and Save CSV keep the last window that loaded.
- The JSON is `{ client, from, to, total_minutes, entries: [{ date, start, end, minutes, activity, description }] }`.
- The CSV has the header `Date,Start,End,Minutes,Activity,Description`, then one row per entry. A field containing a comma, a quote or a line break is quoted, with quotes doubled.
- `save_report_csv(client_id, from, to, contents)` builds the file name itself, `<from>_<to>.csv`, from the two validated dates. It recreates the client's `Time` folder when it is missing, replaces any file of that name, and returns the path. The screen never supplies a path or a file name.
- The pie chart is drawn as SVG arcs by a small function, with the accent colours from `src/lib/accents.ts` cycling through the slices. There is no chart library.
- The Copy button uses `navigator.clipboard.writeText`.

## Passwords

Passwords reads a KeePass database (`.kdbx`) and generates passwords. Its sub-features are Index, Generator and TOTP. The database is only read, never changed.

- `Vault` in `vault.rs` opens a file without reading it, `unlock(password)` decrypts it into memory, and `search(query)` returns `EntrySummary` rows (`id`, `title`, `username`, `group`, `has_totp`) with no secrets. `field(id, field)` returns a username or a password, and `totp(id)` makes a code. An entry's id is its KeePass UUID as text, so two entries can share a title. Every function returns an `AppError`. A wrong master password is `invalid` with "Wrong master password", and an unreadable file is `storage` with a message that names the file.
- `SharedVault` in `passwords.rs` holds the one open vault behind a mutex, so unlocking in Index also unlocks TOTP. Opening a file replaces the vault with a locked one. A file that can't be read leaves the open vault alone. The decrypted database, the stored passwords and the TOTP secrets stay in Rust. The webview receives the entry list without secrets and the current TOTP code, and it sends the master password in to unlock. A copy puts a username or a password on the clipboard from Rust, so it never passes through the page.
- `passwords_unlock` returns every entry, so a screen needs one call. `passwords_search` matches the title, the username or the folder, ignoring case and spaces around the query. `vaultSearch()` in `search.ts` waits 150 ms after the last key and keeps one request out at a time. Searches typed meanwhile all get the answer to the last one, so an older answer never replaces a newer one.
- Copying happens in Rust, so the webview has no clipboard permission. `passwords_copy_field` copies a username or a password, `passwords_totp` makes the current code and copies it before it returns the code, and `copy_text` copies the Generator's value.
- `VaultGate.svelte` wraps Index and TOTP. It asks the backend what is open. When nothing is, it reads the saved path and calls `passwords_open`, so a new launch asks only for the master password. A missing file shows the error, which names the file, and Choose file. The saved path stays until another file opens. Choosing a file opens it first and saves its path only when it opens, and the unlock screen offers Choose another file. Only the path is saved. The master password and the entries never are.
- `totp.rs` reads the `otp` field first, an `otpauth://` URL as KeePassXC 2.7 and newer write it. Then it reads `TOTP Seed` with `TOTP Settings`, which is `period;digits;algorithm`. A missing or invalid part falls back to 30 seconds, 6 digits and SHA1, and digits stay between 6 and 8. A secret under 128 bits is accepted, because real entries use them. A code carries `valid_for`, `period` and `source`, which is `otp_field` or `legacy_fields`.
- `generator.rs` draws a password from the chosen character types (A-Z, a-z, 0-9, symbols and the Latin-1 accented letters), with a length from 1 to 1024. It draws a passphrase from the 7776 words in `words.txt`, from 1 to 50 of them, joined with the separator. A passphrase can be capitalised and can end with a number from 0 to 99, joined with the same separator. Entropy is the length times log2 of the pool size, or the word count times log2(7776), plus log2(100) for a number. The quality bands are KeePass's: under 30 bits weak, under 50 fair, under 70 good, otherwise excellent. Every draw comes from the thread's random generator. The Generator does not use the vault.
- The Generator screen asks again whenever an option changes and ignores an answer that arrives after a newer request. With no character type chosen it asks for nothing and shows a hint.
- The test database is `features/fixtures/passwords.kdbx`, with the fake master password `fixture-password`. `cargo run --manifest-path src-tauri/Cargo.toml --example make_passwords_fixture` rebuilds it, using the `keepass` writer that only the dev-dependencies enable. It holds Mail, No username, GitHub (an `otp` field), Cloud console (the older fields, 8 digits, 60 seconds), two entries called Shared login, and Staging server in `Work/Servers`. The Rust tests read it through `CARGO_MANIFEST_DIR`, and the scenarios choose it through the mocked dialog answer.

## End-to-end overrides

A build with the `wdio` cargo feature reads `KNIPMES_E2E_DIR`. When it is set, the app keeps its database and its secret file in `<dir>/data/`, and uses `<dir>/Work/` as the Work folder. The secret file replaces the keyring, which a headless run can't count on. A normal build ignores the variable, so the real app always uses the real paths and the real keyring.

A `wdio` build also lets a scenario set today's date and empty the routine tables. Routine edits start today and the app reads the real clock, so a scenario can only build history by moving the date. `e2e_set_today(date)` sets the date the `Clock` returns, and with no date it goes back to the real one. `Clock::now()` combines that date with the real time of day, so Tracker's "this week" and a timer started in a scenario follow the set date. `e2e_reset_routines` deletes every routine row. Neither command is available in a normal build. `wdio.conf.ts` creates a fresh temporary folder in `onPrepare`, removes it in `onComplete`, and passes the variable to every app launch.

A `wdio` build also has two Passwords commands. `e2e_reset_vault` closes the open vault and removes the saved path from `settings.e2e.json`, so a scenario starts with nothing open or remembered. `e2e_read_clipboard` returns the system clipboard's text, so a scenario can check what a copy put there. A scenario sets the file dialog's answer on `window.__knipmesDialogAnswer`, and `pickDatabase()` reads it only when `VITE_E2E` is set. The clipboard works under `xvfb-run` because the app owns it.

The Todoist scenarios call the real Todoist API with the key in `.env.e2e`, a file `.gitignore` excludes. They are tagged `@todoist`, and `wdio.conf.ts` skips them when the file or the key is missing. Every task a scenario creates has a title that starts with `[test]`, and an `After` hook deletes those tasks.

## Window and app identity

- Identifier `com.petrusjohannesmaas.knipmes`, product name Knipmes, version 0.1.0.
- One window, labelled `main`, with no title bar. It starts at 1280 × 720, with a minimum of 640 × 480.
- `capabilities/default.json` grants `core:default`, `core:app:allow-exit`, `store:default` and `dialog:allow-open`. It grants no clipboard permission, because Rust writes the clipboard.
- The app icon is a black Chomsky K on a white square. `npm run tauri icon src-tauri/app-icon.svg` generates `src-tauri/icons/`.
- `npm run desktop:install` (`scripts/install-desktop-entry.sh`) builds a release binary without packaging it (`tauri build --no-bundle`). It then writes `~/.local/share/applications/knipmes.desktop` and copies the icons into `~/.local/share/icons/hicolor/`. On Wayland, the launcher and taskbar take a window's icon from the desktop entry that matches its app id, because the compositor ignores icons the window sets itself.
- The Wayland app id is `knipmes`, the binary's name, not the identifier. The desktop entry sets `StartupWMClass=knipmes` to match it.

## Logo

`scripts/make-logo.mjs` (`npm run make:logo`) uses opentype.js to turn the Chomsky font into SVG outlines once: the "Knipmes" wordmark, the K and `src-tauri/app-icon.svg`. It reads the font from `references/chomsky.zip`, which is not tracked, so this needs a copy of the font on the machine. The outputs are committed, so the script only matters when the wordmark changes. The script writes the path data itself, because opentype.js's `toPathData` rounding turns some coordinates into `NaN`. The app ships the SVGs, not the font. Both SVGs use `currentColor`, so they follow the theme's text colour. Chomsky is licensed under the SIL Open Font License 1.1.

## Tests

| Layer | Command | Runs |
|---|---|---|
| Rust unit | `cargo test --manifest-path src-tauri/Cargo.toml` | Plain Rust functions. Migrations, paths and the Tracker rules run against temporary folders and in-memory databases, and the Todoist client against a `wiremock` server. The Passwords tests unlock `features/fixtures/passwords.kdbx`. Two tests save and read a key in the real system keyring, one of them from a blocking task inside a Tokio runtime. `-- --ignored` runs them, because they need a running keyring. |
| Frontend unit and component | `npm test` | Vitest in jsdom with `@testing-library/svelte`. `mockIPC` from `@tauri-apps/api/mocks` fakes the backend. |
| End-to-end | `npm run test:e2e` | Gherkin scenarios in `features/` run by WebdriverIO and Cucumber against a debug build of the real app. The `@todoist` scenarios also need `.env.e2e`, described under End-to-end overrides. |

- This project uses no Playwright, because Playwright can't drive a Tauri window on Linux.
- `npm run test:e2e` first builds with `VITE_E2E=1 npm run tauri build -- --debug --no-bundle --features wdio --config src-tauri/tauri.wdio.json`. `VITE_E2E` makes `main.ts` import `@wdio/tauri-plugin`, and normal builds leave it out. Then it runs `GDK_BACKEND=x11 xvfb-run -a wdio run wdio.conf.ts` against `src-tauri/target/debug/knipmes`.
- `tauri-plugin-wdio` and `tauri-plugin-wdio-webdriver` are optional dependencies behind a `wdio` cargo feature, and `src/lib.rs` registers them under `#[cfg(feature = "wdio")]`. Cargo ignores `debug_assertions` in a `[target.'cfg()']` selector, so a release build would compile them without this.
- `tauri.conf.json` enables only the `default` capability, which stops `capabilities/wdio.json` being applied. The e2e build merges `src-tauri/tauri.wdio.json`, which enables `default` and `wdio`. A release binary therefore carries no wdio permission strings.
- WebdriverIO stays on 9.x, because `@wdio/tauri-service` 1.5.0 needs `webdriverio` ^9. Every `@wdio/*` package is pinned to ^9.32.0, and `@wdio/tauri-service` to ^1.5.0. The service uses the embedded driver, its default.
- Each scenario starts by reloading the page from inside it (`location.reload()`), which resets the in-memory navigation state the way a fresh start does. WebDriver's own `refresh` command sometimes hangs in a relaunched app.
- Layout checks call `settle()` from `helpers.ts`, which waits until `document.getAnimations()` is empty, so they don't measure a screen halfway through its slide.
- The service launches the app once per run, and `browser.reloadSession()` can't relaunch it, because the WebDriver server lives inside the app. `features/step-definitions/app.ts` relaunches the debug binary itself, with `TAURI_WEBDRIVER_PORT` and `WDIO_EMBEDDED_SERVER` set the way the service sets them, then calls `reloadSession()`. Quit scenarios carry the `@closes-app` tag, and an `After` hook relaunches the app for them. `restartApp()` serves the scenarios that check a restart. `wdio.conf.ts` stops relaunched apps in `onComplete`.
- Appearance scenarios start with "no settings are saved", which clears `settings.e2e.json` through the real store plugin. The plugin keeps a loaded store in memory, so deleting the file isn't enough. Choosing a theme or accent waits until the backend store holds the value before the scenario moves on.
- WebKit's native date input fails validation after a script sets its value to `''`, so the form won't submit. The scenario step that clears a date sets `value = ''` and `valueAsDate = null` together, which leaves the input valid. The driver's key presses don't reach the date segments, so the keyboard can't clear it in a test.
- The driver's key presses have no default action. Tab doesn't move focus, and Enter and Space don't press a focused button. A scenario therefore checks that a control is a native `<button>` in the tab order, with tab index 0 and not disabled, and leaves Enter and Space to the browser.
- The driver's click on a `<select>` option doesn't always send the `change` event Svelte listens for, so the `choose()` helper in `helpers.ts` sets the value and sends the event itself.
- The embedded driver's server is written in Rust, and it rejects a pointer source with no `id`, so `clickAt()` names its pointer source. It dispatches synthetic `MouseEvent`s at the action's own coordinates, and sends the `click` itself when a press and a release land on the same spot. The pointer reaches only what `document.elementFromPoint` finds, so a click has to land on the element it means.
- The calendar's scrolling column carries `data-scroll`, which `pointAt()` in `helpers.ts` looks for. It scrolls that column so the point is on screen, then answers the point in the page, because a day column is a day tall and the driver cannot scroll to an offset inside an element. A minute of the grid is a pixel, so the offset in a column is the minute the pointer is over. Each call scrolls again, so a step calls it once and keeps the point it answers.
- A drag on the calendar is read from pointer events, which the driver never sends, so `dragPointer()` sends them from the page with `browser.execute`. The press goes to the element it names and the rest to its day column, which means the drag does not have to be on screen. A script sent this way must not declare a function inside itself: the bundler wraps those in a `__name` helper the page does not have.
- `browser.tauri.mock()` can't intercept the app's own Tauri calls: the plugin patches `window.__TAURI__.core.invoke`, but the bundled `@tauri-apps/api` calls `window.__TAURI_INTERNALS__.invoke`. Tests therefore drive the real backend, Quit included. The file dialog is the exception, since WebDriver can't drive it, so a scenario sets `window.__knipmesDialogAnswer` and `pickDatabase()` reads it in e2e builds. Vitest mocks `plugin:dialog|open` with `mockIPC` as usual. The real dialog is checked by hand.
- Passwords scenarios set the clipboard to "untouched" first and read it back with `e2e_read_clipboard`, because an on-screen "Copied" can appear without a copy. The Index scenarios read the list in one `browser.execute` call, because many WebDriver calls in a row let a loaded machine catch the list half way.
- `src/test/setup.ts` clears the IPC mocks after each test and stubs `matchMedia` and `Element.prototype.animate`, which jsdom lacks.

## Decisions

- 9 October 2026. End-to-end tests drive the real app with WebdriverIO and `@wdio/tauri-service`, not Playwright. Playwright can't attach to a Tauri window on Linux, and one end-to-end tool keeps one set of step definitions.
- 9 October 2026. The window has no title bar. On Hyprland a title bar adds nothing, and a frameless window suits the game-menu look.
- 9 October 2026. Themes are fixed files in the repository, with no option to follow the desktop's light or dark preference. Dark is the default. More themes will be added the same way.
- 9 October 2026. The logo ships as SVG outlines, not as a font.
- 10 October 2026. All Tauri calls go through `src/lib/platform.ts`, so frontend tests fake the backend in one place.
- 10 October 2026. The `VITE_E2E` build flag keeps `@wdio/tauri-plugin` out of normal builds. The WebdriverIO docs don't say how to do this.
- 10 October 2026. `npm run desktop:install` writes a local desktop entry, so the launcher and taskbar show the app icon on Wayland. Installers and packaging stay out of scope for now.
- 10 October 2026. The Todoist key lives in the system keyring, which is already running on the main machine. A settings file would hold it as plain text that other users can read. The e2e builds use a file instead, because a headless run can't count on a keyring.
- 10 October 2026. All modules share one SQLite file with numbered migrations, because later modules will add data, and the app copies the file before it migrates. Rust owns the database and the rules, so `cargo test` covers them and the webview never runs SQL.
- 10 October 2026. Rust makes the Todoist calls, so after the key is saved only Rust reads it back.
- 10 October 2026. Timeblock dates and times are stored as typed, with no time zone, because the user types them and reports use calendar days. The end must be after the start on the same day.
- 10 October 2026. Deleting a client deletes its `Time` folder and nothing else in the client folder, because the folder may hold other files. The folder delete runs inside the database transaction, just before the commit, so a failed delete leaves the client in place.
- 10 October 2026. E2e runs use a temporary Work folder and database, so a test can delete a client without touching `~/Documents/Work`.
- 10 October 2026. The Todoist e2e scenarios run against the real Todoist account, and the test tasks start with `[test]`. A second test account would be safer, and the user accepted the risk to the Inbox.
- 10 October 2026. Every command returns one `AppError`, `{ kind, message }`, so a screen can react to the kind and show the message as it is.
- 10 October 2026. Editing a task leaves its due value alone unless the user changed the date or time, because sending a date back would turn a recurring task into a one-off.
- 10 October 2026. A database from a newer app version is refused, because an older app must not change a file it does not understand.
- 11 October 2026. An item keeps one identity through renames, with dated titles and per-day states, so a rename keeps today's state while earlier days keep the old title. Every routine edit starts on today's date and the commands take no date, so history can't change.
- 11 October 2026. Rust works out today and the weekend rule for Routines, and returns `today` with each day, so the screen never has a second clock.
- 11 October 2026. Routine checklist edits are disabled on past days, because a change there starts today and would look like a failed save. Ticking and crossing out stay open on every day.
- 11 October 2026. The module is called Time, and its first sub-feature keeps the name Tasks.
- 11 October 2026. A `wdio` build can set today's date, because routine history can only be built by moving the date.
- 13 October 2026. The vault code lives in `src-tauri` as modules, not in a separate crate, because the crate only wrapped Tauri-dependent code and left a second lockfile.
- 13 October 2026. The decrypted vault stays in Rust and only the path is saved, so the webview and the settings file never hold a secret.
- 13 October 2026. Rust writes the clipboard and the webview has no clipboard permission, so a script in the page can't read or set the clipboard through the plugin.
- 13 October 2026. The Passwords tests use one committed throwaway database with a fake master password, so no real database is needed and the file stays reproducible from the example.
- 13 October 2026. A `wdio` build reads the file dialog's answer from the window, because `browser.tauri.mock()` can't intercept the app's own calls and `window.__TAURI_INTERNALS__` can't be replaced.
- 13 October 2026. Copying a TOTP code happens in the Rust command that makes it, so a code on screen was always copied.
- 14 October 2026. The running timer lives in a one-row SQLite table that Rust owns, so the run length, the rounding and the midnight split are covered by `cargo test`, and a restart keeps the timer.
- 14 October 2026. A timer run saves one timeblock per day, or two across midnight, and its pauses are absorbed into the block, which shortens it from the start. Both ends round outward to the 5-minute grid.
- 14 October 2026. Tracker reads "this week" from Rust's `Clock`, so an end-to-end scenario can fix the week with `e2e_set_today`.
- 15 October 2026. The timeblock modal owns its description, client and activity. It copies the top bar's values once when it opens on a new block and never writes them back, so editing a block cannot rename the running timer.
