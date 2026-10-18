import { describe, expect, it } from 'vitest';
import { keyAction } from './keys';

const key = (key: string, target: EventTarget = document.body) => {
  const event = new KeyboardEvent('keydown', { key });
  Object.defineProperty(event, 'target', { value: target });
  return event;
};

describe('keyAction', () => {
  it('maps Up and Down to navigation actions', () => {
    expect(keyAction(key('ArrowUp'))).toBe('up');
    expect(keyAction(key('ArrowDown'))).toBe('down');
  });

  it('maps Escape and Backspace to back', () => {
    expect(keyAction(key('Escape'))).toBe('back');
    expect(keyAction(key('Backspace'))).toBe('back');
  });

  it.each([
    ['an input', () => document.createElement('input')],
    ['a textarea', () => document.createElement('textarea')],
    ['a select', () => document.createElement('select')],
    [
      'an editable element',
      () => {
        const div = document.createElement('div');
        div.contentEditable = 'true';
        return div;
      },
    ],
  ])('ignores Escape and Backspace while typing in %s', (_, make) => {
    const field = make();
    document.body.append(field);
    expect(keyAction(key('Escape', field))).toBeNull();
    expect(keyAction(key('Backspace', field))).toBeNull();
    field.remove();
  });

  it('leaves Enter to the focused control', () => {
    expect(keyAction(key('Enter'))).toBeNull();
  });

  it('ignores other keys', () => {
    expect(keyAction(key('a'))).toBeNull();
    expect(keyAction(key('Tab'))).toBeNull();
  });
});