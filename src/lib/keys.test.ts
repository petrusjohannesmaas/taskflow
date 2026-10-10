import { describe, expect, it } from 'vitest';
import { keyAction } from './keys';

const key = (key: string, target: EventTarget = document.body) => {
  const event = new KeyboardEvent('keydown', { key });
  Object.defineProperty(event, 'target', { value: target });
  return event;
};

describe('keyAction', () => {
  it('maps Up, Down and Enter to navigation actions', () => {
    expect(keyAction(key('ArrowUp'))).toBe('up');
    expect(keyAction(key('ArrowDown'))).toBe('down');
    expect(keyAction(key('Enter'))).toBe('enter');
  });

  it('ignores other keys', () => {
    expect(keyAction(key('a'))).toBeNull();
    expect(keyAction(key('Tab'))).toBeNull();
  });
});
