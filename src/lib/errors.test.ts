import { describe, expect, it } from 'vitest';
import { errorKind, errorMessage } from './errors';

describe('errorMessage', () => {
  it('reads the message of a command error', () => {
    expect(errorMessage({ kind: 'network', message: 'Todoist is unreachable.' })).toBe('Todoist is unreachable.');
  });

  it('accepts a plain string and an Error', () => {
    expect(errorMessage('Plain text')).toBe('Plain text');
    expect(errorMessage(new Error('Boom'))).toBe('Boom');
  });

  it('falls back to a generic message', () => {
    expect(errorMessage(undefined)).toBe('Something went wrong.');
    expect(errorMessage({ kind: 'x' })).toBe('Something went wrong.');
  });
});

describe('errorKind', () => {
  it('returns the kind of a command error, and undefined for anything else', () => {
    expect(errorKind({ kind: 'no_key', message: 'm' })).toBe('no_key');
    expect(errorKind('text')).toBeUndefined();
    expect(errorKind(null)).toBeUndefined();
  });
});
