# Taskflow design

Taskflow is a desktop time tracker. It is a Tauri 2 app with a Svelte 5 frontend, and it targets Debian 13. The main machine runs Hyprland on Wayland at 1366 × 768.

The app opens on Home, which is Tasks. It uses the shell shared with Zaimu and Allies (`~/Code/app-shell`, copied into `src/lib/components/shell/`): a collapsed sidebar on the left holds the logo, then Home, Routines, Tracker and Reports as icon buttons with tooltips, then Settings and a disabled Log out at the bottom. The content panel curves over the sidebar. Home has the shared Home header: the title "Home", then a + button, the light/dark toggle and the profile menu. Settings is a page in the panel with the tabs Appearance, API key, Info, Profile and Data.

## Stack

- Tauri 2.12 with a Rust backend in `src-tauri/`.
- Svelte 5 in runes mode, with Vite and TypeScript, in `src/`. Event handlers use attributes such as `onclick`. No Svelte 4 syntax.
- Tailwind 4 through `@tailwindcss/vite`. Tailwind scans `src/` only, so it ignores the imported project folders.
- shadcn-svelte 1.x for the shared controls, with `bits-ui`, `tailwind-variants`, `cn` and `tw-animate-css`. The CLI copies each component into `src/lib/components/ui/<name>/`, where it belongs to the app and can be edited. `components.json` holds the CLI's settings, and `cn` in `src/lib/utils.ts` joins class names.
- Lucide icons through `@lucide/svelte`. Routine blocks load their icon by name through `src/lib/icons.ts`, which lists every icon with `import.meta.glob`, so only the icons shown are loaded.
- `svelte-sonner` for toasts, through shadcn-svelte's Sonner component, which reads the app's own theme instead of `mode-watcher`.
- Geist through `@fontsource-variable/geist`, bundled into the build, with `system-ui` as the fallback.
- `tauri-plugin-store` for settings, and `tauri-plugin-dialog` (with `@tauri-apps/plugin-dialog`) for the file dialog. Reports copies with the browser's own `navigator.clipboard`, so the app needs no clipboard permission.
- `rusqlite` with its bundled SQLite for the database, `reqwest` with rustls for Todoist, `keyring` for the Todoist API key, `chrono` for time zones, and `serde` with `serde_json`. `image` (PNG, JPEG and WebP only) and `base64` for the profile picture. `wiremock`, `tempfile` and `tokio` are dev-dependencies for the Rust tests.

The repository holds only this app. There is no root Cargo workspace.

## Layout

```
src/
  main.ts                    loads settings, then mounts App
  App.svelte                 shows the open area, Time or Settings, with the transition
  app.css                    Tailwind, shared colour variables and the focus ring
  lib/platform.ts            the only code that calls Tauri APIs
  lib/errors.ts              the error kinds the backend returns, and the text to show for an error
  lib/settings.svelte.ts     theme, accent and profile state, saved through platform.ts
  lib/profile.ts             the profile's name, subtitle and photo flag, and the parser for a saved one
  lib/crop.ts                the square crop maths the image cropper uses
  lib/icons.ts               loads a Lucide icon by name, and the routine icon shortlist
  lib/navigation.svelte.ts   the open area and the active Time sub-feature
  lib/keys.ts                turns key presses into navigation actions
  lib/motion.ts              the fade and slide between screens, and the reduced-motion check
  lib/accents.ts             the nine accent colours
  lib/field.ts               the Input classes the native select and timer readout share
  lib/palette.ts             the colours worked out from the accent: due pills, JSON highlighting, pie slices
  lib/utils.ts               `cn`, used by the shadcn-svelte components
  lib/components/ui/         the shadcn-svelte components
  themes/                    one CSS file per theme, and index.ts listing them
  modules/registry.ts        the two modules the app shows
  modules/<id>/              one folder per module, with an api.ts of typed backend calls when the module has a backend
  modules/time/              Tracker.svelte with TopBar, Picker, WeekCalendar, WeekList and TimeblockModal, calendar.ts (week, grid and snapping maths) and api.ts
  modules/time/tasks.ts      sorts tasks into Upcoming, Overdue and Unplanned, and picks each task's due pill
  modules/time/format.ts     time and date formatting, and `parseTime`, which turns typed text into HH:MM
  modules/settings/          SettingsPage, with the Appearance, ApiKeys, Profile and Update sections
  components/                EmptyState, ConfirmDialog, TimeSelect, IconPicker, Icon and ImageCropper
  assets/brand/              logo.png (the sidebar and Settings, Info, 96 px)
  lib/components/shell/      the shared sidebar, Home header and Settings frame, copied from ~/Code/app-shell
  lib/app-info.ts            the name, description, logo and logo credit (from logo-attribution.txt)
  test/setup.ts              Vitest setup: clears IPC mocks, stubs matchMedia and animate
  test/fake-store.ts         a fake store for component tests
features/                    Gherkin files, with step definitions in features/step-definitions/
  fixtures/time-v3.db        the made-up version-3 database, built by the example below
  step-definitions/app.ts     launching, closing and restarting the app between scenarios, and the e2e folder
  step-definitions/fixture.steps.ts  starting the app on a copy of the made-up database
  step-definitions/todoist.ts  the Todoist key from .env.e2e, and cleanup of test tasks
scripts/                     desktop entry installer and bundle script
vite.config.ts               Vite, with the Tailwind and Svelte plugins, and the Vitest config
wdio.conf.ts                 the WebdriverIO config, sharing the binary path with the steps
src-tauri/
  Cargo.toml                 package, dependencies, and the optional `wdio` feature
  build.rs                   Tauri build script
  src/main.rs                the binary entry point, which calls taskflow_lib::run
  src/lib.rs                 Tauri builder, plugins, managed state, command registration, wdio plugins behind the feature
  src/paths.rs               the data folder, the Work folder and the Knipmes folder the copy reads, with the e2e overrides
  migration.rs               the one-time copy of the old database and settings file into the data folder
  src/db.rs                  opens taskflow.db, runs the migrations, copies the file first
  src/error.rs               AppError, the { kind, message } error every command returns
  src/secrets.rs             the SecretStore trait, with the keyring store and the e2e file store
  src/todoist.rs             the Todoist client
  src/tracker.rs             clients, activities, timeblocks and the Time folders
  src/timer.rs               the one live timer: start, pause, stop, and the blocks a run saves
  src/routines.rs            the routine slots, blocks, dated edits and day states
  src/images.rs              decodes, scales and crops the profile picture, and reads its thumbnail
  src/clock.rs               today's date and the current time, whose date a wdio build can set
  src/reports.rs             the report query and the CSV save
  src/commands.rs            thin #[tauri::command] wrappers over the functions above
  examples/make_time_fixture.rs   rebuilds features/fixtures/time-v3.db
  tauri.conf.json            window, bundle and security config
  tauri.wdio.json            config merged into e2e builds only, adding the wdio capability
  capabilities/default.json  app permissions, used by every build
  capabilities/wdio.json     test plugin permissions, applied only to e2e builds
  icons/                     the generated icon set, built from references/logo.png
```

## Modules

The app shows two areas, Time and Settings. Time is a module in `src/modules/time/`:

- `index.ts` exports the module's id, title, Lucide icon and its sub-features in pill order. Each sub-feature has an id, a name, an icon and a loader, `() => import('./<SubFeature>.svelte')`.
- One `.svelte` file per sub-feature. It receives its sub-feature as the `subFeature` prop, which `src/modules/types.ts` requires of every screen, so the four Time screens keep it even though they no longer read it. A placeholder renders `<EmptyState {subFeature} />`.

`src/modules/registry.ts` exports `time`. Its sub-features are Tasks, Routines, Tracker and Reports. A sub-feature's component loads the first time it is shown, so screen code stays out of the startup bundle. To add one, add its `.svelte` file and an entry in `index.ts`.

Settings (`src/modules/settings/`) has no sub-features. `SettingsPage.svelte` fills the shared `SettingsShell`: Appearance holds Theme and Accent colour (`Appearance.svelte`), API key holds the Todoist key (`ApiKeys.svelte`), Info holds the logo, the description, Update (`Update.svelte`) and the logo credit, and Profile and Data are placeholders. Each section has a small subheading. Settings opens on Appearance, and the profile menu opens it on Profile.

## Navigation

`navigation.svelte.ts` holds three values in memory: the open area (`time` or `settings`), the active Time sub-feature and the open Settings tab. `go(id)` takes a sidebar click. Nothing here is saved, so a restart opens on Tasks again.

1. `App.svelte` has one window `keydown` handler.
2. `keys.ts` turns the key into an action: up, down, back or nothing. Enter is left to the focused control.
3. On a Time screen, Up and Down move through the four Time screens and wrap around at the ends. In Settings they do nothing.
4. Escape and Backspace leave Settings and do nothing on a Time screen.

A dialog's content and the time selector stop the keys they handle from reaching the window handler, so Up and Down never change screens while a dialog is open or the time wheels have focus.

`keys.ts` returns nothing for Escape and Backspace while focus is in an input, a textarea, a select or an editable element, so typing never leaves Settings.

`App.svelte` puts everything in the shared `AppShell`. Each Time screen shows one level-1 heading: the Home header's "Home" on Tasks, and the sub-feature's name in `text-2xl font-semibold` on Routines, Tracker and Reports. Settings' heading is "Settings". The sidebar's open item has a light accent tint. Settings has no Back button: the sidebar, Escape and Backspace leave it.

Sidebar tooltips show on pointer enter and pointer move, as well as on keyboard focus. WebDriver only sends mouse events, so the end-to-end steps send the pointer events from the page.

Screen changes use `screenTransition` from `src/lib/motion.ts`: Svelte's `fly` with a 150 ms fade and an 8 px slide. It reads `matchMedia('(prefers-reduced-motion: reduce)')` each time a transition starts, and uses a duration of 0 when it matches. Svelte's own `prefersReducedMotion` isn't used, because it reads the setting once, when the module loads. The transition runs when the area changes between the Time screens and Settings. Both areas are absolutely positioned inside the content panel, so the outgoing one fades out over the incoming one.

The keydown handler only cancels keys the shell used, so the arrow keys don't scroll and Enter reaches the focused control. There is no Quit control, and `capabilities/default.json` grants no exit permission. Closing the window quits, and a running timer is still there when the app reopens.

## Theming

- Each theme is a CSS file in `src/themes/` that sets shadcn-svelte's colour variables (`--background`, `--foreground`, `--card`, `--popover`, `--primary`, `--secondary`, `--muted`, `--muted-foreground`, `--accent`, `--destructive`, `--border`, `--input`, `--ring` and their `-foreground` pairs) on `:root[data-theme="<id>"]`. These are the app's only colour variables. `src/themes/index.ts` lists the themes for the Theme section. To add a theme, add a CSS file that sets the same variables, and add it to the list.
- Dark's background is #1e1e1e. Light keeps a light background.
- `app.css` imports Tailwind and `tw-animate-css`, and maps the variables to Tailwind colours in `@theme inline`, so `bg-background` and `text-muted-foreground` follow the theme. It declares `@custom-variant dark (&:where([data-theme="dark"], [data-theme="dark"] *))`, so `dark:` classes follow `data-theme` and no `.dark` class or mode-watcher is needed.
- `src/themes/index.ts` imports the theme files, so adding a theme touches only `src/themes/`.
- The settings code sets `--accent-bg` on `<html>` from the accent list. `--primary` and `--ring` take that value, so primary buttons and focus rings use the accent the user picked. `--accent-text` is the lightness-clamped variant for accent text and icons: `oklab(from var(--accent-bg) min(l, 0.5) a b)` in Light and `max(l, 0.85)` in Dark. shadcn's own `--accent` is a hover background and is not the user's accent.
- `src/lib/palette.ts` works out the other colours from an accent and a theme, as hex strings: the Today, Tomorrow and weekday pill colours, the JSON key, value and punctuation colours, and six pie colours from dark to light. The Overdue pill is a fixed red in both themes. The settings code writes the pill and JSON colours to CSS variables on `<html>` next to `--accent-bg`, and Reports reads the pie colours from `palette.ts`. A unit test checks every text colour against its background for all nine accents in both themes, at a contrast ratio of at least 4.5:1.
- `settings.json` in the app data folder holds `theme` (`light` or `dark`, default `dark`) and `accent` (default `blue`). An unknown value falls back to the default. `main.ts` loads the settings before mounting, so the first frame already has the right theme.
- A change applies at once and is then saved. Saves run one after another, because two quick changes would otherwise interleave their store writes. `Appearance.svelte` logs a failed save rather than undoing the change.
- The Theme section lists the themes from `src/themes/index.ts`, so a new theme appears there without UI changes.

## Controls

- Buttons, text fields, badges, cards, dialogs, the confirmation dialog, toasts and tooltips are shadcn-svelte components from `src/lib/components/ui/`. `App.svelte` mounts one `Toaster`.
- The Home header's + opens the add-task dialog through shared state in `src/modules/time/`, which `Tasks.svelte` renders, because Tasks owns the key state and the list reload. Closing a dialog with a draft in it discards the draft and shows "Task discarded" with Undo for 5 seconds, and Undo reopens the dialog with the draft.
- Times are typed or picked in `TimeSelect.svelte`. The field keeps free typing: `parseTime` turns "9", "930", "0930", "9:30" and "9.30" into HH:MM when the field loses focus, takes 24-hour input only, and wants two minute digits after a dot or colon. The wheels show the hours 00 to 23 and the minutes 00, 15, 30 and 45, set to the typed time or the next quarter hour. Tracker's timeblock dialog keeps its plain HH:MM fields.
- `ConfirmDialog.svelte` wraps the Alert Dialog, starts the focus on Cancel and keeps Escape inside the dialog.
- Dropdowns stay native `<select>` elements with the Input styling. The end-to-end `choose()` helper sets a native select's value, and bits-ui's Select has no native element to set.
- Date fields stay native `<input type="date">` through the Input component, because the end-to-end steps set their value directly.
- The sidebar's tooltips are bits-ui Tooltips with their own provider inside the shell. `App.svelte` holds a `Tooltip.Provider` for the app's other tooltips.
- `src/lib/field.ts` holds the Input classes that the Reports `<select>` and the Tracker's timer readout use, so the two match the shadcn Input.
- `app.css` has no hand-written button or field classes left. It holds the colour variables, the font and one unlayered `:focus-visible` rule, so a component's `outline-none` cannot hide the ring.
- Every focusable control shows the `--ring` focus ring.
- Every screen fits 1366 × 768 without scrolling sideways.

## Platform boundary

`src/lib/platform.ts` wraps every Tauri call:

- `loadSettings()` and `saveSettings()` use `LazyStore` from `@tauri-apps/plugin-store`. End-to-end builds use `settings.e2e.json` instead, so test runs never touch the user's settings. The loader reads only `theme`, `accent` and `profile`, so a settings file with a key nothing reads any more is still fine.
- `call(command, args)` wraps `invoke` from `@tauri-apps/api/core`. A module's `api.ts` uses it to give each backend command a typed function, so `platform.ts` stays the only file that imports `@tauri-apps/*`. Frontend tests fake a command with `mockIPC`.

Components never import `@tauri-apps/*` directly.

Tauri turns a Rust command argument such as `client_id` into `clientId` on the JavaScript side, so `api.ts` passes `clientId`. The fields of a struct sent as one argument, such as a timeblock's `client_id`, keep their names. `mockIPC` can't catch a wrong name, so the end-to-end scenarios do.

## Backend

The Rust side is the authority for every rule. A screen may repeat the title, time-needs-a-date and date-order checks to give quicker feedback, but Rust checks them again and its answer wins. Each `#[tauri::command]` in `commands.rs` is a thin wrapper over a plain function that `cargo test` can call without a window. A command returns an `AppError`, `{ kind, message }`, where `message` is ready to show as it is and `kind` is `no_key`, `rejected_key`, `network`, `invalid` or `storage`, so a screen can react to the kind. Commands that touch the keyring run on a blocking thread, so a slow Secret Service call can't stall the app.

`lib.rs` builds the managed state once at startup:

- the paths (`paths.rs`), which are the app data folder, `~/.local/share/com.petrusjohannesmaas.taskflow/`, the Work folder, `~/Documents/Work/`, and the Knipmes folder the copy reads, `~/.local/share/com.petrusjohannesmaas.knipmes/`.
- the one-time copy of the old data (`migration.rs`), which runs before the database opens.
- one SQLite connection behind a mutex (`db.rs`).
- a `SecretStore` (`secrets.rs`). The normal build uses the system keyring through `keyring`, under the service `com.petrusjohannesmaas.taskflow` and the entry `todoist-api-key`.

Commands:

| Area | Commands |
|---|---|
| Todoist key | `todoist_key_status` returns whether a key is saved and never the key. `save_todoist_key`. `remove_todoist_key`. If reading the status fails, Settings, API Keys shows the error with a Retry button. |
| Tasks | `list_tasks`, `add_task`, `update_task`, `complete_task`, `delete_task`. |
| Tracker | `list_clients`, `add_client`, `delete_client`, `list_activities`, `add_activity`, `delete_activity`, `list_timeblocks`, `add_timeblock`, `update_timeblock`, `delete_timeblock`, `timer_state`, `start_timer`, `pause_timer`, `stop_timer`, `update_timer`. |
| Reports | `report_entries`, `save_report_csv`. |
| Routines | `routine_day`, `set_routine_state`, `add_routine_item`, `rename_routine_item`, `remove_routine_item`. |
| End-to-end only | `e2e_set_today` and `e2e_reset_routines`, which exist only in a `wdio` build. |

## Data

The app has one database, `taskflow.db` in the app data folder, shared by every screen. `PRAGMA user_version` holds the number of migrations applied, and each feature adds its migrations to one numbered list in `db.rs`. Before the app applies pending migrations to an existing file, it copies the file to `taskflow.db.bak`, replacing any older copy. It runs the migrations in one transaction, so a failed one leaves the file as it was. A file whose version is higher than the app's migration list is refused, because it came from a newer app. Every connection sets `PRAGMA foreign_keys = ON`.

The profile picture lives in `images/` in the app data folder, as the scaled original and a 512 px thumbnail, and the profile menu shows the thumbnail as a data URL.

## Carrying the data across from Knipmes

The app was called Knipmes until 18 October 2026, and changing the identifier moved its data folder with it. `migration.rs` copies the old folder's contents into the new one, once, at startup and before the database opens. It is a copy and never a move: the old folder and the old keyring entry are left as they are.

1. The old folder is `~/.local/share/com.petrusjohannesmaas.knipmes/`, worked out from the home folder. `XDG_DATA_HOME` is unset on the machine the app runs on, so Tauri resolves the current data folder the same way.
2. Each file is copied only when the new folder holds no file of that name. `knipmes.db` becomes `taskflow.db` and `settings.json` keeps its name.
3. The copy runs before `Database::open`, because opening the path would create an empty `taskflow.db` and the gate would then fail.
4. Nothing else is copied. The WebKit caches, `logs` and `storage` in the old folder are left behind.
5. A start that finds `taskflow.db` already there copies nothing, so a later start cannot replace a database the owner has since worked in.
6. A copy that fails is an error that stops the app, not a skip. Carrying on would let the app open a fresh empty database over data the owner still has, and the first thing they would see is no clients and no timeblocks.
7. The new folder is created by the copy if it is missing, because the copy runs before the database opens and that is what would otherwise create it.

`Paths` carries the old folder as `legacy_dir`, worked out from the home folder alongside `data_dir` and `work_dir`, so a `wdio` build points all three under its temporary folder. Nothing else in the app reads `legacy_dir`.

The copy stays in the app. It costs one `exists()` call per file, and a second machine would need it again. The Todoist key is not copied: it lives in the keyring under a service named after the identifier, so the owner saves it once in API Keys.

A test pins the hash of each of the three migrations with a short FNV-1a, so removing, reordering, swapping or editing one fails and asks for a new migration instead. The guard is the function `check_pinned_migrations` in the `db.rs` tests. It passes the three pinned migrations followed by any number of others, so a fourth passes, and tests call it on changed lists to show each failure. The app runs against a live database, so this is what stops an edit from making the file unreadable.

`features/fixtures/time-v3.db` is a made-up database at version 3, committed with invented names and rebuilt by `cargo run --manifest-path src-tauri/Cargo.toml --example make_time_fixture`, which applies the real `MIGRATIONS`. A test copies it to a temporary folder, opens it with `open_with(path, MIGRATIONS)` and checks the version and every row. Real data is never committed.

`opens_a_copy_of_real_data` is ignored, because it needs a folder the machine owns. It reads `TASKFLOW_REAL_COPY`, refuses a path inside the live Knipmes data folder, and prints each table's row count without naming a client or a task:

```text
TASKFLOW_REAL_COPY=<folder> cargo test --manifest-path src-tauri/Cargo.toml \
    -- --ignored opens_a_copy_of_real_data
```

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

The Tasks screen shows the Add form across the top and the tasks in two columns under it. `tasks.ts` sorts them with plain functions that take today's date, which the screen reads from the browser clock with `todayIso()`:

- Upcoming, on the left, holds the tasks due today or later, soonest date first. On one date, tasks with no time come first, then the timed ones by time.
- Overdue, on the right, holds the tasks due before today, oldest first. Unplanned, under it, holds the tasks with no date, in the order Todoist returns them. A task due earlier today is not overdue.
- A task due today shows a "Today" pill, tomorrow a "Tomorrow" pill, and 2 to 6 days from today its weekday name. The pill takes the place of the date, and a time still shows. A task due 7 or more days away shows its date and no pill. An overdue task shows a red "Overdue" pill.
- An empty column or block shows a short line, such as "Nothing overdue." An empty Inbox shows "Your Inbox is empty." instead of the columns.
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
- Each time this week's calendar appears (Tracker opens, the user goes back to this week, or switches from the list view), it scrolls so the last whole hour before the current time is at the top, as far as the column can scroll. At 09:40 that is 09:00. A minute is a pixel, so the offset is the whole hours times 60. The time of day comes from the browser clock. Another week keeps its scroll position.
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

Routines is a daily checklist in three fixed slots of up to three blocks each. `routines.rs` holds every rule as plain functions that take today's date as an argument, so `cargo test` picks the day. The command wrappers get today from the `Clock` in `clock.rs`, which reads the local date.

- The slots are fixed in Rust, in this order, with these keys: `morning` ("Morning"), `afternoon` ("Afternoon") and `evening` ("Evening"). The screen shows them as three columns with the Lucide icons `sunrise`, `sun` and `moon`. No command adds, renames, removes or reorders a slot.
- A block has a title, a Lucide icon name and a description of up to 50 characters, which may be empty. The screen starts a new block on `circle-check`. Rust refuses an icon that isn't a lower-case, hyphenated name, and a description over 50 characters with "Keep the description to 50 characters or fewer."
- A slot holds at most three blocks live today. `add_routine_item` refuses a fourth with "A slot holds at most three blocks." A removed block frees its place.
- A block shows on a day from its `first_day` up to, but not including, its `end_day`. Blocks show in the order they were added, which is their id, so an edit keeps a block's place. A title can repeat.
- Every edit starts today. `add_routine_item(slot, title, icon, description)` creates a block whose first day is today. `edit_routine_item(id, title, icon, description)` adds a title row from today, and a second edit on the same day replaces the first. The icon and description are stored on the block itself, with no history, so an earlier day shows the old title with the current icon and description. `remove_routine_item(id)` sets the end day to today and deletes the block's states from today onward. A block whose first day is today was never shown earlier, so it is deleted outright. These commands take no date, so no screen can change an earlier day. Editing or removing a block that already ended answers "That item no longer exists."
- A title is trimmed and refused when empty with "Enter a title for the item."
- `routine_day(date)` returns `{ date, today, weekend, slots }`, where each slot is `{ key, name, items }` and each item is `{ id, title, icon, description, state }` with `state` set to `open`, `ticked` or `crossed`. With no date it uses today, and a date that isn't a real `YYYY-MM-DD` is refused. On a Saturday or Sunday `weekend` is true and `slots` is empty.
- `set_routine_state(item_id, date, state)` works on any day, past, today or future. It refuses a weekend date and a day the block doesn't show on. Setting `open` deletes the row.
- Migration 4 replaced the five windows of migrations 2 and 3 with the three slots. It drops and recreates the three routine tables, because SQLite can't change a CHECK in place, so the old routine items were cleared. No other table refers to them.
- Each block is a card: its icon and title on the top line, edit and remove at the top right, the description clamped to two lines, and Tick and Cross out in the footer. An empty place in a slot is a dashed card with an "Add block" button. Add and edit open a dialog with the title, the icon from `IconPicker.svelte` and the description.
- The screen uses the `today` from `routine_day` and has no clock of its own. It hides edit, remove and "Add block" while the date shown is before `today`, and says "Checklist changes start today. Go to today to change them." on a past weekday. The state buttons stay available. A change made on a future day shows on that day, because the block starts today. The day switcher works out the previous and next dates in TypeScript and asks `routine_day` for them.
- `Routines.svelte` owns the day and reloads it after every change, as Tracker does. `RoutineSlot.svelte` shows one slot with its cards.

## Reports

`report_entries(client_id, from, to)` returns that client's timeblocks with their activity names, oldest first, for the days from `from` to `to`. It refuses an end date before the start date. The screen works out the per-activity totals, the pie slices, the JSON text and the CSV text from those entries in plain TypeScript functions, so the table, the JSON and the CSV always agree.

- When loading a different client fails, the dropdown returns to the client the table shows. A refused date window stays in its field, and the table and Save CSV keep the last window that loaded.
- The JSON is `{ client, from, to, total_minutes, entries: [{ date, start, end, minutes, activity, description }] }`.
- The CSV has the header `Date,Start,End,Minutes,Activity,Description`, then one row per entry. A field containing a comma, a quote or a line break is quoted, with quotes doubled.
- `save_report_csv(client_id, from, to, contents)` builds the file name itself, `<from>_<to>.csv`, from the two validated dates. It recreates the client's `Time` folder when it is missing, replaces any file of that name, and returns the path. The screen never supplies a path or a file name.
- The JSON block is on the left and the pie chart with its totals on the right. The JSON block's maximum height is the chart section's measured height, and longer JSON scrolls inside it.
- The JSON block is black in both themes. A plain function splits the JSON text into keys, values and punctuation, and each part takes its colour from `palette.ts`: keys in the accent, values in a lighter tint of it, punctuation in grey.
- The pie chart is drawn as SVG arcs by a small function, with the six pie colours of the chosen accent from `palette.ts` repeating through the slices. The legend swatches use the same colours. There is no chart library.
- The Copy button sits inside the JSON block's top right corner, with a clipboard icon. It uses `navigator.clipboard.writeText` and shows "Copied".
- The Save CSV button sits under the chart's total.

## Settings

Settings holds the theme, the accent, the Todoist key and the profile, in the tabs of the shared Settings frame.

- Theme lists the themes from `src/themes/index.ts`, and Accent colour lists the nine accents from `src/lib/accents.ts`. A choice applies at once and is saved through `platform.ts`.
- Todoist API key saves the key in the system keyring through `SecretStore`. The key is never shown again once it is saved, and `todoist_key_status` returns only whether one is there.
- Profile holds a name, a subtitle and a picture. The name, the subtitle and a `photo` flag are saved under `profile` in `settings.json`. A picture is picked with the file dialog (PNG, JPEG or WebP), cropped to a square in `ImageCropper.svelte`, and saved through `prepare_profile_image_file`, `set_profile_image`, `read_profile_thumb` and `remove_profile_image`. The Home header's profile menu shows the name, the subtitle and the thumbnail, and its card button opens Settings on Profile.
- Data is a placeholder.
- Update is an empty placeholder. Packaging and releases are out of scope for now.

## End-to-end overrides

A build with the `wdio` cargo feature reads `TASKFLOW_E2E_DIR`. When it is set, the app keeps its database and its secret file in `<dir>/data/`, and uses `<dir>/Work/` as the Work folder. It also points the copy in `migration.rs` at `<dir>/legacy/`, so an end-to-end run can never copy the owner's real Knipmes data into its temporary folder. No scenario puts anything in `legacy/`, so the copy finds nothing and does nothing. The secret file replaces the keyring, which a headless run can't count on. A normal build ignores the variable, so the real app always uses the real paths and the real keyring.

A `wdio` build also lets a scenario set today's date and empty the routine tables. Routine edits start today and the app reads the real clock, so a scenario can only build history by moving the date. `e2e_set_today(date)` sets the date the `Clock` returns, and with no date it goes back to the real one. `Clock::now()` combines that date with the real time of day, so Tracker's "this week" and a timer started in a scenario follow the set date. `e2e_reset_routines` deletes every routine row. Neither command is available in a normal build. `wdio.conf.ts` creates a fresh temporary folder in `onPrepare`, removes it in `onComplete`, and passes the variable to every app launch.

The `wdio` capability adds `core:app:allow-exit`, because `restartApp()` exits the app to launch it again. The default capability has no exit permission, so a release build cannot call it.

The Todoist scenarios call the real Todoist API with the key in `.env.e2e`, a file `.gitignore` excludes. They are tagged `@todoist`, and `wdio.conf.ts` skips them when the file or the key is missing. Every task a scenario creates has a title that starts with `[test]`, and an `After` hook deletes those tasks. The steps wait 20 seconds for the list to change. When Todoist is slow (a `GET /projects` took 11 to 12 seconds against about 2 seconds normally), `tasks.feature` can fail on a task that does not appear, so rerun it before suspecting the app.

## Window and app identity

- Identifier `com.petrusjohannesmaas.taskflow`, product name Taskflow, version 0.1.0.
- One window, labelled `main`, with no title bar. It starts at 1280 × 720, with a minimum of 640 × 480.
- `capabilities/default.json` grants `core:default`, `store:default` and `dialog:allow-open`. There is no Quit control, so it grants no exit permission, and no clipboard permission, because Reports copies with the browser's own clipboard.
- The app icon is a coral (`#e76f51`) rounded square with a white checklist, made by `~/Code/app-shell/scripts/make-logo.sh` from `~/Code/app-shell/logos/taskflow.png`'s source icon. `npx tauri icon ~/Code/app-shell/logos/taskflow.png` generates `src-tauri/icons/` from the 1024 × 1024 logo. `src/assets/brand/logo.png` is a 96 × 96 copy, scaled with the Lanczos filter, for the sidebar and Settings, Info.
- `npm run desktop:install` (`scripts/install-desktop-entry.sh`) builds a release binary without packaging it (`tauri build --no-bundle`). It then writes `~/.local/share/applications/taskflow.desktop` and copies the icons into `~/.local/share/icons/hicolor/`. On Wayland, the launcher and taskbar take a window's icon from the desktop entry that matches its app id, because the compositor ignores icons the window sets itself.
- The script also deletes `knipmes.desktop` and the `knipmes.png` icons it wrote before the rename, because the binary they pointed at no longer exists. It does that after the new entry has been written and validated, so a failed build leaves the working launcher in place, and the glob it uses ends in the old app's own name, so no other icon can match it. It never touches the old data folder or the old keyring entry.
- `data="${XDG_DATA_HOME:-$HOME/.local/share}"`, so setting `XDG_DATA_HOME` runs the whole install against a temporary folder. That is how the script is checked without replacing the launcher on the machine that runs it.
- `Categories=Development;` is left as it was. It is the launcher's menu placement, not the app's description, and nothing in the rename settles where a time tracker belongs in the menu.
- The Wayland app id is `taskflow`, the binary's name, not the identifier. The desktop entry sets `StartupWMClass=taskflow` to match it.

## Logo

The full app name never shows. The wordmark and `mark.png` were the old header's and are unused now.

`scripts/make-logo.mjs` (`npm run make:logo`) uses opentype.js to turn the MADE Outer Sans fonts into the wordmark's SVG outlines once, so the app never bundles the font. It reads `references/made_outer_sans.zip`, which is not tracked, so this needs a copy of the fonts on the machine. The wordmark is "Task" in MADE Outer Sans Bold and "flow" in MADE Outer Sans Outline Black, on one baseline, as two `<path>` elements filled with `currentColor`, so it follows the theme's text colour. The output is committed, so the script only matters when the wordmark changes. The script writes the path data itself, because opentype.js's `toPathData` rounding turns some coordinates into `NaN`. MADE Outer Sans is licensed for personal use, which covers this app; it may not ship with it, so only the outlines are committed.

## Tests

| Layer | Command | Runs |
|---|---|---|
| Rust unit | `cargo test --manifest-path src-tauri/Cargo.toml` | Plain Rust functions. Migrations, paths and the Tracker rules run against temporary folders and in-memory databases, and the Todoist client against a `wiremock` server. One test checks the committed `features/fixtures/time-v3.db` opens with every row, and another pins the migration hashes. Two tests save and read a key in the real system keyring, one of them from a blocking task inside a Tokio runtime. `-- --ignored` runs them, because they need a running keyring or, for `opens_a_copy_of_real_data`, a folder named by `TASKFLOW_REAL_COPY`. |
| Frontend unit and component | `npm test` | Vitest in jsdom with `@testing-library/svelte`. `mockIPC` from `@tauri-apps/api/mocks` fakes the backend. |
| End-to-end | `npm run test:e2e` | Gherkin scenarios in `features/` run by WebdriverIO and Cucumber against a debug build of the real app. The `@todoist` scenarios also need `.env.e2e`, described under End-to-end overrides. |

- This project uses no Playwright, because Playwright can't drive a Tauri window on Linux.
- `npm run test:e2e` first builds with `VITE_E2E=1 npm run tauri build -- --debug --no-bundle --features wdio --config src-tauri/tauri.wdio.json`. `VITE_E2E` makes `main.ts` import `@wdio/tauri-plugin`, and normal builds leave it out. Then it runs `GDK_BACKEND=x11 xvfb-run -a wdio run wdio.conf.ts` against `src-tauri/target/debug/taskflow`.
- `tauri-plugin-wdio` and `tauri-plugin-wdio-webdriver` are optional dependencies behind a `wdio` cargo feature, and `src/lib.rs` registers them under `#[cfg(feature = "wdio")]`. Cargo ignores `debug_assertions` in a `[target.'cfg()']` selector, so a release build would compile them without this.
- `tauri.conf.json` enables only the `default` capability, which stops `capabilities/wdio.json` being applied. The e2e build merges `src-tauri/tauri.wdio.json`, which enables `default` and `wdio`. A release binary therefore carries no wdio permission strings.
- WebdriverIO stays on 9.x, because `@wdio/tauri-service` 1.5.0 needs `webdriverio` ^9. Every `@wdio/*` package is pinned to ^9.32.0, and `@wdio/tauri-service` to ^1.5.0. The service uses the embedded driver, its default.
- Each scenario starts by reloading the page from inside it (`location.reload()`), which resets the in-memory navigation state the way a fresh start does. WebDriver's own `refresh` command sometimes hangs in a relaunched app.
- Layout checks call `settle()` from `helpers.ts`, which waits until `document.getAnimations()` is empty, so they don't measure a screen halfway through its slide.
- The app-window scenarios set the window to 1366 × 768 and compare `document.documentElement.scrollWidth` with `clientWidth` on each screen. Another focuses every visible, enabled button, input and select on each screen and reads its computed outline or box-shadow, so a control without the focus ring fails the run.
- The service launches the app once per run, and `browser.reloadSession()` can't relaunch it, because the WebDriver server lives inside the app. `features/step-definitions/app.ts` relaunches the debug binary itself, with `TAURI_WEBDRIVER_PORT` and `WDIO_EMBEDDED_SERVER` set the way the service sets them, then calls `reloadSession()`. `restartApp()` serves the scenarios that check a restart, and `openScreen()` in `helpers.ts` serves the openers. `wdio.conf.ts` stops relaunched apps in `onComplete`. The date a scenario fakes with `today is` lives in the app's memory, so a restart drops it. A scenario that restarts the app and then reads a date screen sets the date again afterwards.
- `openScreen(name)` opens a screen through its sidebar button (Tasks is Home). A Time screen that is already showing is left and reopened through another one, so its component loads again and picks up what the backend holds. `openSettingsTab(id)` opens Settings on one tab.
- While Settings and a Time screen swap, both are in the page, so `theScreen()` in `helpers.ts` waits until only one is left before a step reads or clicks it.
- The `@made-up-database` scenario starts the app on a copy of `features/fixtures/time-v3.db` and an `After` hook removes the fixture's rows, so the scenarios that follow start clean.
- Appearance scenarios start with "no settings are saved", which clears `settings.e2e.json` through the real store plugin. The plugin keeps a loaded store in memory, so deleting the file isn't enough. Choosing a theme or accent waits until the backend store holds the value before the scenario moves on.
- WebKit's native date input fails validation after a script sets its value to `''`, so the form won't submit. The scenario step that clears a date sets `value = ''` and `valueAsDate = null` together, which leaves the input valid. The driver's key presses don't reach the date segments, so the keyboard can't clear it in a test.
- The driver's key presses have no default action. Tab doesn't move focus, and Enter and Space don't press a focused button. A scenario therefore checks that a control is a native `<button>` in the tab order, with tab index 0 and not disabled, and leaves Enter and Space to the browser.
- The driver's click on a `<select>` option doesn't always send the `change` event Svelte listens for, so the `choose()` helper in `helpers.ts` sets the value and sends the event itself.
- The embedded driver's server is written in Rust, and it rejects a pointer source with no `id`, so `clickAt()` names its pointer source. It dispatches synthetic `MouseEvent`s at the action's own coordinates, and sends the `click` itself when a press and a release land on the same spot. The pointer reaches only what `document.elementFromPoint` finds, so a click has to land on the element it means.
- The calendar's scrolling column carries `data-scroll`, which `pointAt()` in `helpers.ts` looks for. It scrolls that column so the point is on screen, then answers the point in the page, because a day column is a day tall and the driver cannot scroll to an offset inside an element. A minute of the grid is a pixel, so the offset in a column is the minute the pointer is over. Each call scrolls again, so a step calls it once and keeps the point it answers.
- A drag on the calendar is read from pointer events, which the driver never sends, so `dragPointer()` sends them from the page with `browser.execute`. The press goes to the element it names and the rest to its day column, which means the drag does not have to be on screen. A script sent this way must not declare a function inside itself: the bundler wraps those in a `__name` helper the page does not have.
- `browser.tauri.mock()` can't intercept the app's own Tauri calls: the plugin patches `window.__TAURI__.core.invoke`, but the bundled `@tauri-apps/api` calls `window.__TAURI_INTERNALS__.invoke`. Tests therefore drive the real backend.
- Reports copies the JSON with `navigator.clipboard.writeText`, so a scenario checks the screen's own message rather than the system clipboard, which a headless run cannot read.
- `src/test/setup.ts` clears the IPC mocks after each test and stubs `matchMedia` and `Element.prototype.animate`, which jsdom lacks.

## Decisions

- 9 October 2026. End-to-end tests drive the real app with WebdriverIO and `@wdio/tauri-service`, not Playwright. Playwright can't attach to a Tauri window on Linux, and one end-to-end tool keeps one set of step definitions.
- 9 October 2026. Themes are fixed files in the repository, with no option to follow the desktop's light or dark preference. Dark is the default. More themes will be added the same way.
- 9 October 2026. The logo ships as SVG outlines, not as a font.
- 10 October 2026. All Tauri calls go through `src/lib/platform.ts`, so frontend tests fake the backend in one place.
- 10 October 2026. The `VITE_E2E` build flag keeps `@wdio/tauri-plugin` out of normal builds. The WebdriverIO docs don't say how to do this.
- 10 October 2026. `npm run desktop:install` writes a local desktop entry, so the launcher and taskbar show the app icon on Wayland. Installers and packaging stay out of scope for now.
- 10 October 2026. The Todoist key lives in the system keyring, which is already running on the main machine. A settings file would hold it as plain text that other users can read. The e2e builds use a file instead, because a headless run can't count on a keyring.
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
- 14 October 2026. The running timer lives in a one-row SQLite table that Rust owns, so the run length, the rounding and the midnight split are covered by `cargo test`, and a restart keeps the timer.
- 14 October 2026. A timer run saves one timeblock per day, or two across midnight, and its pauses are absorbed into the block, which shortens it from the start. Both ends round outward to the 5-minute grid.
- 14 October 2026. Tracker reads "this week" from Rust's `Clock`, so an end-to-end scenario can fix the week with `e2e_set_today`.
- 15 October 2026. The timeblock modal owns its description, client and activity. It copies the top bar's values once when it opens on a new block and never writes them back, so editing a block cannot rename the running timer.
- 16 October 2026. The app opens on Tasks, with no screen before it. The other modules were not wanted, and a start screen with one real choice added a keypress to every launch.
- 16 October 2026. The work branches from #39 rather than `main`, because a build from `main` cannot open a version-3 database and would break the daily app.
- 16 October 2026. A migration guard pins the hash of each existing migration, because the app runs against a live database and an edit to one would make the file unreadable. A test hashes each string with FNV-1a, so the guard needs no new dependency.
- 16 October 2026. The dialog plugin stays for the import and export issue, and only the `.kdbx` code went. The clipboard plugin went with it, because Reports copies with the browser's own clipboard.
- 16 October 2026. A test pins a hash of the migrations and a committed made-up database checks that a version-3 file opens with every row. Real data is never committed.
- 16 October 2026. Removed code stays in git history, and Update stays an empty placeholder.
- 18 October 2026. The app is called Taskflow and its identifier is `com.petrusjohannesmaas.taskflow`. This breaks the usual rule never to change an app's identifier, because the data folder follows it. The owner chose it, and `migration.rs` copies the old database and settings file across before the database opens, so nothing is lost.
- 18 October 2026. The old data folder and the old keyring entry are left alone. Nothing in the app deletes them, and the install script only removes the launcher files it wrote itself.
- 18 October 2026. A `wdio` build points the copy at `<dir>/legacy/`, so an end-to-end run can never copy the owner's real Knipmes data into its temporary folder. No scenario seeds that folder, so the copy is proved by Rust tests and by a by-hand check on the real data instead.
- 18 October 2026. The keyring service, `KEYRING_SERVICE` in `secrets.rs`, is the app's identifier, and a test in `paths.rs` checks it against `tauri.conf.json`. Tauri resolves the data folder from that file, so nothing at build time would otherwise notice the two drifting apart.
- 19 October 2026. The shared controls are shadcn-svelte components, copied into `src/lib/components/ui/`. shadcn's colour variables replace the libadwaita ones, so the app has one set of colour names and no clash between the two meanings of `card`, `border` and `accent`.
- 19 October 2026. The theme stays a `data-theme` attribute on `<html>`, set by the settings code, and `@custom-variant dark` reads it. mode-watcher is not used, because it would keep a second copy of the theme in localStorage.
- 19 October 2026. Dropdowns and date fields stay native elements, because the end-to-end steps set their values directly.
- 19 October 2026. The accent-based colours are worked out in TypeScript, not in CSS, so a unit test can check their contrast for every accent in both themes.
- 19 October 2026. The last controls moved to shadcn-svelte. `ConfirmDialog.svelte` wraps the Alert Dialog, and the pill's tooltip is the shadcn Tooltip with the one provider in `App.svelte`. The Reports select and the date fields stay native, because the end-to-end helpers set the element's value directly.
- 19 October 2026. The gear left the Time pill. Settings opens from the header's Settings button, the only way in.
- 19 October 2026. A task is overdue only when its date is before today, because Tasks reloads only when it opens and after a change, so a rule based on the time would go stale.
- 20 October 2026. The page title moved into the header's middle and is the one level-1 heading on every screen. The hidden "Time" heading and Settings' body heading are gone, and every title uses the `text-xl` semibold the four Time screens had, so Settings' `text-2xl` went too.
- 20 October 2026. The header centres its title with a `1fr auto 1fr` grid rather than absolute positioning, so the title keeps its place in the flow and cannot sit under the logo or the button.
- 18 October 2026. A failed copy stops the app. The alternative is a silent skip, and an app with an empty database in front of data the owner still has is the one outcome this rename exists to prevent.
- 18 November 2026. Taskflow moved onto the shell shared with Zaimu and Allies. The header, the wordmark and the pill gave way to the collapsed sidebar, the Home header and a tabbed Settings page. The shell lives in `~/Code/app-shell`, and `scripts/sync.sh` there copies it into `src/lib/components/shell/`. A change goes into app-shell and is synced, never edited in this copy.
