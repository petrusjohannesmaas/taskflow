mod watcher;
use clap::Parser;
use regex::Regex;
use std::fs::File;
use std::io::Write;
use watcher::{emit_line, read_last_lines, tail_file};

#[derive(Parser)]
struct Args {
    file: String,
    #[arg(short, long)]
    filter: Option<String>,
    #[arg(short = 'i', long)]
    case_insensitive: bool,
    #[arg(short = 'n', long)]
    lines: Option<usize>,
}

fn main() {
    let args = Args::parse();

    let re_flags = if args.case_insensitive { "(?i)" } else { "" };
    let pattern = args.filter.map(|f| {
        Regex::new(&format!("{re_flags}{f}")).unwrap_or_else(|e| {
            eprintln!("error: invalid regex: {e}");
            std::process::exit(1);
        })
    });

    let file = File::open(&args.file).unwrap_or_else(|e| {
        eprintln!("error: could not open file: {e}");
        std::process::exit(1);
    });

    if let Some(n) = args.lines {
        for line in read_last_lines(&file, n) {
            emit_line(&line, &pattern);
        }
    }
    std::io::stdout().flush().ok();

    tail_file(file, &pattern);
}
