use clap::Parser;
use regex::Regex;
use std::fs::File;
use std::io::{BufRead, BufReader, Seek, SeekFrom, Write};
use std::process;
use std::thread;
use std::time::Duration;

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
    let pattern = args
        .filter
        .map(|f| Regex::new(&format!("{re_flags}{f}")).unwrap_or_else(|e| {
            eprintln!("error: invalid regex: {e}");
            std::process::exit(1);
        }));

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

fn read_last_lines(file: &File, n: usize) -> Vec<String> {
    let reader = BufReader::new(file);
    let mut lines: Vec<String> = Vec::new();
    for result in reader.lines() {
        match result {
            Ok(line) => {
                lines.push(line);
                if lines.len() > n {
                    lines.remove(0);
                }
            }
            Err(e) => {
                eprintln!("error: could not read line: {e}");
                std::process::exit(1);
            }
        }
    }
    lines
}

fn tail_file(mut file: File, pattern: &Option<Regex>) {
    file.seek(SeekFrom::End(0)).unwrap_or_else(|e| {
        eprintln!("error: could not seek: {e}");
        std::process::exit(1);
    });

    let mut reader = BufReader::new(file);
    let mut line = String::new();

    loop {
        match reader.read_line(&mut line) {
            Ok(0) => {
                thread::sleep(Duration::from_millis(200));
            }
            Ok(_) => {
                emit_line(&line, pattern);
                line.clear();
            }
            Err(e) => {
                eprintln!("error: could not read: {e}");
                std::process::exit(1);
            }
        }
    }
}

fn emit_line(line: &str, pattern: &Option<Regex>) {
    if let Some(pat) = pattern {
        if pat.is_match(line) {
            print_highlighted(line, pat);
        }
    } else {
        print!("{line}");
    }
}

fn print_highlighted(line: &str, pattern: &Regex) {
    let mut last_end = 0;
    for m in pattern.find_iter(line) {
        print!("{}", &line[last_end..m.start()]);
        print!("\x1b[31m{}\x1b[0m", &line[m.start()..m.end()]);
        last_end = m.end();
    }
    print!("{}", &line[last_end..]);
}