// The add-task dialog's state, shared by the + button in the Home header and
// the Tasks screen behind it, so either one can open it.
import { blankDraft, type TaskDraft } from './tasks';

let open = $state(false);
let draft = $state<TaskDraft>(blankDraft());
// The draft a closed dialog held, kept for the Undo in its toast.
let discarded = $state<TaskDraft | null>(null);
// The message the dialog shows, apart from the Tasks screen's own error.
let error = $state('');
// Set while the time field holds something that is not a 24-hour time.
let timeInvalid = $state(false);

const hasAnything = (value: TaskDraft) =>
  Boolean(value.title.trim() || value.description.trim() || value.date || value.time.trim());

export const taskDialog = {
  get isOpen() {
    return open;
  },
  get draft() {
    return draft;
  },
  set draft(next: TaskDraft) {
    draft = next;
  },
  get error() {
    return error;
  },
  set error(next: string) {
    error = next;
  },
  get timeInvalid() {
    return timeInvalid;
  },
  set timeInvalid(next: boolean) {
    timeInvalid = next;
  },

  // Opens with an empty form.
  open() {
    draft = blankDraft();
    discarded = null;
    error = '';
    timeInvalid = false;
    open = true;
  },

  // Closes without an Undo, after a save or on the way into Settings.
  close() {
    discarded = null;
    error = '';
    open = false;
  },

  // Closes from the user and keeps anything typed for Undo. It answers the
  // draft that was kept, or null when the dialog was empty.
  discard(): TaskDraft | null {
    const kept = hasAnything(draft) ? draft : null;
    discarded = kept;
    error = '';
    open = false;
    return kept;
  },

  // Puts the discarded draft back in an open dialog.
  undo() {
    if (!discarded) return;
    draft = discarded;
    discarded = null;
    error = '';
    timeInvalid = false;
    open = true;
  },
};
