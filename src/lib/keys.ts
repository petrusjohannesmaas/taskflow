export type Action = 'up' | 'down' | 'back';

// True while the user is typing, so Escape and Backspace edit text instead of
// leaving Settings.
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.isContentEditable ||
    target.contentEditable === 'true'
  );
}

// Turns a key press into a navigation action, or null for keys the shell
// doesn't use. Enter is left to the focused control.
export function keyAction(event: KeyboardEvent): Action | null {
  switch (event.key) {
    case 'ArrowUp':
      return 'up';
    case 'ArrowDown':
      return 'down';
    case 'Escape':
    case 'Backspace':
      return isTyping(event.target) ? null : 'back';
    default:
      return null;
  }
}