<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" alt="Taskflow logo" width="96" height="96">
</p>

<h1 align="center">Taskflow</h1>

<p align="center">A Linux desktop time tracker that connects to Todoist and plans your daily routines.</p>

## What it does

Taskflow tracks where your time goes and turns it into reports you can export. It reads and adds tasks in your Todoist Inbox with your own API key.

- Tasks lists your Todoist Inbox, with Upcoming on the left and Overdue and Unplanned on the right. The + button adds a task, with a due date and an optional time.
- Routines plans each weekday in three columns, Morning, Afternoon and Evening.
- Tracker runs a timer with a description, activity and client, and shows the week's time blocks as a calendar or a list.
- Reports shows one client's time between two dates as highlighted JSON and a pie chart of the totals per activity. You can copy the JSON or save it as a CSV.
- Settings holds the theme and accent colour, your Todoist API key, and your profile name, subtitle and picture.

## Install

Download the latest `.deb` from [Releases](https://github.com/petrusjohannesmaas/taskflow/releases/latest) and install it:

```bash
sudo apt install ./Taskflow_*_amd64.deb
```

To connect Todoist, open Settings, then API key, and paste the token from Todoist's integration settings.

## Your data

- The database, `taskflow.db`, and `settings.json` are in `~/.local/share/com.petrusjohannesmaas.taskflow/`.
- Each client gets a folder, `~/Documents/Work/<client>/Time/`, and Save CSV writes reports there as `<from>_<to>.csv`.
- The Todoist API key is in your system keyring (Secret Service), not on disk.

## Build from source

You need Node.js, Rust and the Tauri build dependencies. On Debian or Ubuntu:

```bash
sudo apt install build-essential curl file libwebkit2gtk-4.1-dev libxdo-dev libssl-dev librsvg2-dev patchelf
```

Then:

```bash
npm install
npm run tauri dev                      # run the app with hot reload
npm run tauri build -- --bundles deb   # build a .deb in src-tauri/target/release/bundle/deb/
```

## Tests

```bash
npm test                                         # frontend unit and component tests (Vitest)
npm run test:e2e                                 # the scenarios in features/, against a debug build
cargo test --manifest-path src-tauri/Cargo.toml  # Rust tests, with a mock Todoist server
```

The end-to-end tests open real windows and need `xvfb` when no display is available.

## Built with

- Tauri 2 and Rust, with SQLite
- Svelte 5 and TypeScript
- Tailwind CSS 4 and shadcn-svelte
- Vitest, WebdriverIO and Cucumber

`DESIGN.md` describes the architecture, the data model and the Todoist integration.
