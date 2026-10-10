export type Action = 'up' | 'down' | 'enter';

// Turns a key press into a navigation action, or null for keys the shell
// doesn't use.
export function keyAction(event: KeyboardEvent): Action | null {
  switch (event.key) {
    case 'ArrowUp':
      return 'up';
    case 'ArrowDown':
      return 'down';
    case 'Enter':
      return 'enter';
    default:
      return null;
  }
}
