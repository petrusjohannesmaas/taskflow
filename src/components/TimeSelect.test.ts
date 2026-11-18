import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import TimeSelect from './TimeSelect.svelte';

function open(options: Record<string, unknown> = {}) {
  const onchange = vi.fn();
  render(TimeSelect, { label: 'Time', value: '', onchange, ...options });
  return { onchange, field: screen.getByLabelText('Time') as HTMLInputElement };
}

const hours = () => screen.getByRole('listbox', { name: 'Hours' });
const minutes = () => screen.getByRole('listbox', { name: 'Minutes' });
const pickButton = () => screen.getByRole('button', { name: 'Pick time' });
const selected = (wheel: HTMLElement) => within(wheel).getByRole('option', { selected: true }).textContent?.trim();

afterEach(() => {
  vi.useRealTimers();
});

describe('TimeSelect', () => {
  it('typing 930 and leaving the field shows 09:30', async () => {
    const { onchange, field } = open();

    await fireEvent.input(field, { target: { value: '930' } });
    await fireEvent.blur(field);

    expect(field.value).toBe('09:30');
    expect(onchange).toHaveBeenLastCalledWith('09:30');
  });

  it('an impossible time shows the error', async () => {
    const { field } = open();

    await fireEvent.input(field, { target: { value: '21.5' } });
    await fireEvent.blur(field);

    expect(screen.getByText('Enter a time such as 09:30.')).toBeTruthy();
    expect(field.getAttribute('aria-invalid')).toBe('true');
  });

  it('the wheels open on the typed time or the next quarter hour', async () => {
    open({ value: '09:30' });
    await fireEvent.click(pickButton());

    expect(selected(hours())).toBe('09');
    expect(selected(minutes())).toBe('30');
  });

  it('the wheels open on the next quarter hour when the field is empty', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 14, 14, 7));
    open();
    await fireEvent.click(pickButton());

    expect(selected(hours())).toBe('14');
    expect(selected(minutes())).toBe('15');
  });

  it('the wheels turn with the arrow keys', async () => {
    const { field } = open({ value: '09:30' });
    await fireEvent.click(pickButton());

    await fireEvent.keyDown(hours(), { key: 'ArrowDown' });
    await fireEvent.keyDown(hours(), { key: 'ArrowRight' });
    await fireEvent.keyDown(minutes(), { key: 'ArrowDown' });
    await fireEvent.keyDown(minutes(), { key: 'Enter' });

    expect(field.value).toBe('10:45');
    // The popover unmounts a frame after it closes.
    await waitFor(() => expect(screen.queryByRole('listbox', { name: 'Hours' })).toBeNull());

    await fireEvent.click(pickButton());
    await fireEvent.keyDown(hours(), { key: 'ArrowDown' });
    await fireEvent.keyDown(hours(), { key: 'Escape' });

    expect(field.value).toBe('10:45');
    await waitFor(() => expect(screen.queryByRole('listbox', { name: 'Hours' })).toBeNull());
  });

  it('the wheel keys stay inside the selector', async () => {
    open();
    await fireEvent.click(pickButton());
    const reached = vi.fn();
    window.addEventListener('keydown', reached);

    expect(document.activeElement).toBe(hours());
    await fireEvent.keyDown(hours(), { key: 'ArrowDown' });
    await fireEvent.keyDown(hours(), { key: 'ArrowUp' });
    window.removeEventListener('keydown', reached);

    expect(reached).not.toHaveBeenCalled();
  });

  it('without a date the selector is disabled', () => {
    open({ disabled: true });

    expect((screen.getByLabelText('Time') as HTMLInputElement).disabled).toBe(true);
    expect((pickButton() as HTMLButtonElement).disabled).toBe(true);
  });

  it('clicking an hour keeps the wheels open on the minutes', async () => {
    const { field } = open();
    await fireEvent.click(pickButton());
    await fireEvent.click(within(hours()).getByRole('option', { name: '14' }));

    expect(minutes()).toBeTruthy();
    expect(field.value).toBe('');

    await fireEvent.click(within(minutes()).getByRole('option', { name: '30' }));

    expect(field.value).toBe('14:30');
    await waitFor(() => expect(screen.queryByRole('listbox', { name: 'Minutes' })).toBeNull());
  });
});
