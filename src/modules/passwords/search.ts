import { searchEntries } from './api';
import type { EntrySummary } from './api';

// How long to wait after the last keystroke before asking the backend.
const DELAY = 150;

/**
 * A debounced vault search. The vault lives in the backend and its entries are
 * never held in the frontend, so filtering is a call rather than a local slice.
 * Each screen creates its own, so one screen's pending query cannot cancel
 * another's.
 */
export function vaultSearch() {
  let timer: ReturnType<typeof setTimeout> | undefined;

  return (query: string): Promise<EntrySummary[]> =>
    new Promise((resolve, reject) => {
      clearTimeout(timer);

      timer = setTimeout(async () => {
        try {
          resolve(await searchEntries(query));
        } catch (e) {
          reject(e);
        }
      }, DELAY);
    });
}