use clap::Parser;
use regex::Regex;
use std::fs::File;
use std::io::{BufRead, BufReader, Seek, SeekFrom};
use std::thread;
use std::time::Duration;

#[derive(Parser)]
struct Args {
    file: String,
    #[arg(short, long)]
    filter: Option<String>,
}

fn main() {
    let args = Args::parse();

    let pattern = args.filter.map(|f| Regex::new(&f).expect("Invalid regex"));

    let mut file = File::open(&args.file).expect("Could not open file");
    file.seek(SeekFrom::End(0)).expect("Could not seek");

    let mut reader = BufReader::new(file);
    let mut line = String::new();

    loop {
        let bytes_read = reader.read_line(&mut line).expect("Could not read");

        if bytes_read == 0 {
            thread::sleep(Duration::from_millis(200));
        } else {
            if let Some(ref pat) = pattern {
                if pat.is_match(&line) {
                    print!("{}", line);
                }
            } else {
                print!("{}", line);
            }
            line.clear();
        }
    }
}
