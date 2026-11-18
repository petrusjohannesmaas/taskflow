// The add-task dialog's state, shared by the + button in the Home header and
// the Tasks screen behind it, so either one can open it.
import { blankDraft, type TaskDraft } from './tasks';

let open = $state(false);
let draft = $state<TaskDraft>(blankDraft());
// The draft a closed dialog held, kept for the Undo in its toast.
let discarded = $state<TaskDraft | null>(null);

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

  // Opens with an empty form.
  open() {
    draft = blankDraft();
    discarded = null;
    open = true;
  },

  // Closes without an Undo, after a save or on the way into Settings.
  close() {
    discarded = null;
    open = false;
  },

  // Closes from the user and keeps anything typed for Undo. It answers the
  // draft that was kept, or null when the dialog was empty.
  discard(): TaskDraft | null {
    const kept = hasAnything(draft) ? draft : null;
    discarded = kept;
    open = false;
    return kept;
  },

  // Puts the discarded draft back in an open dialog.
  undo() {
    if (!discarded) return;
    draft = discarded;
    discarded = null;
    open = true;
  },
};
