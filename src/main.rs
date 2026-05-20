use clap::Parser;

#[derive(Parser)]
struct Args {
    file: String,
    #[arg(short, long)]
    filter: Option<String>,
}

fn main() {
    let args = Args::parse();
    println!("Watching: {}", args.file);
    println!("Filter: {:?}", args.filter);
}
