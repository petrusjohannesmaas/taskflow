# logwatch

A modern `tail -f` clone with regex filtering and syntax highlighting. Watch log files in real-time and filter output using regex patterns.

## Features

- Real-time log file monitoring
- Regex-based filtering
- Case-insensitive matching
- Syntax highlighting for matches
- Print last N lines on startup (like `tail -n`)

## Installation

```bash
cargo build --release
```

## Usage

```bash
# Tail a file (starts from end, like tail -f)
cargo run -- /tmp/test.log

# Filter by regex pattern
cargo run -- /tmp/test.log --filter "ERROR|WARNING"

# Case-insensitive filter
cargo run -- /tmp/test.log --filter "error" -i

# Print last 10 lines on startup, then tail
cargo run -- /tmp/test.log --filter "error" -i -n 10
```

## Requirements

- Rust 1.70+ 
