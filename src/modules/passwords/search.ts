import { searchEntries } from './api';
import type { EntrySummary } from './api';

// How long to wait after the last keystroke before asking the backend.
const DELAY = 150;

type Waiting = { resolve: (entries: EntrySummary[]) => void; reject: (error: unknown) => void };

// A debounced vault search. The entries live in the backend, so filtering is a
// call and not a slice of a local list. Only one request is out at a time. A
// search typed while one is out waits for it, and every search that was waiting
// gets the answer to the last one, so an older answer never replaces a newer
// one and none stays pending. Each screen makes its own, so one screen's
// pending search cannot cancel another's.
export function vaultSearch() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let waiting: Waiting[] = [];
  let latest = '';
  let running = false;

  async function answer() {
    if (running) return;
    running = true;

    while (waiting.length > 0) {
      const callers = waiting;
      waiting = [];

      try {
        const entries = await searchEntries(latest);

        if (waiting.length > 0) {
          // A newer search arrived meanwhile. These callers get its answer.
          waiting = [...callers, ...waiting];
        } else {
          callers.forEach((caller) => caller.resolve(entries));
        }
      } catch (error) {
        callers.forEach((caller) => caller.reject(error));
      }
    }

    running = false;
  }

  return (query: string): Promise<EntrySummary[]> =>
    new Promise((resolve, reject) => {
      waiting.push({ resolve, reject });
      latest = query;
      clearTimeout(timer);
      timer = setTimeout(answer, DELAY);
    });
}
