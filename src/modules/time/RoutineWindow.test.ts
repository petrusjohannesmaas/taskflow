import { describe, expect, it, vi, type Mock } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import RoutineWindow from './RoutineWindow.svelte';
import type { RoutineItem, RoutineState, RoutineWindow as Window } from './api';

const pray: RoutineItem = { id: 1, title: 'Pray', state: 'open' };
const read: RoutineItem = { id: 2, title: 'Read', state: 'ticked' };
const eat: RoutineItem = { id: 3, title: 'Eat', state: 'crossed' };

type Handlers = {
  onstate: Mock<(item: RoutineItem, state: RoutineState) => void>;
  onadd: Mock<(slot: string, title: string) => Promise<unknown>>;
  onrename: Mock<(item: RoutineItem, title: string) => Promise<unknown>>;
  onremove: Mock<(item: RoutineItem) => Promise<unknown>>;
};

// Every handler succeeds unless the test gives it a rejection.
function handlers(overrides: Partial<Handlers> = {}): Handlers {
  return {
    onstate: vi.fn(),
    onadd: vi.fn<Handlers['onadd']>().mockResolvedValue(undefined),
    onrename: vi.fn<Handlers['onrename']>().mockResolvedValue(undefined),
    onremove: vi.fn<Handlers['onremove']>().mockResolvedValue(undefined),
    ...overrides,
  };
}

function render_(items: RoutineItem[], extra: Partial<Handlers> = {}, props: { canEdit?: boolean; busy?: boolean } = {}) {
  const window: Window = { key: 'morning_routine', name: 'Morning routine', items };
  const given = handlers(extra);
  render(RoutineWindow, { window, ...given, ...props });
  return given;
}

function show(items: RoutineItem[]) {
  return render_(items).onstate;
}

const refused = { kind: 'invalid', message: 'Enter a title for the item.' };
const newItem = () => screen.getByLabelText('New item in Morning routine') as HTMLInputElement;

const tick = (title: string) => screen.getByRole('button', { name: `Tick ${title}` });
const cross = (title: string) => screen.getByRole('button', { name: `Cross out ${title}` });

describe('RoutineWindow', () => {
  it('names the window and lists its items in order', () => {
    show([pray, read]);

    const region = within(screen.getByRole('region', { name: 'Morning routine' }));
    expect(region.getAllByRole('listitem').map((li) => li.textContent?.trim())).toEqual([
      expect.stringContaining('Pray'),
      expect.stringContaining('Read'),
    ]);
  });

  it('shows an item as open, ticked or crossed out with its two buttons', () => {
    show([pray, read, eat]);

    expect([tick('Pray'), cross('Pray')].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false']);
    expect([tick('Read'), cross('Read')].map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    expect([tick('Eat'), cross('Eat')].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
  });

  it('strikes through the title of a crossed-out item only', () => {
    show([pray, read, eat]);

    expect(screen.getByText('Eat').className).toContain('line-through');
    expect(screen.getByText('Pray').className).not.toContain('line-through');
    expect(screen.getByText('Read').className).not.toContain('line-through');
  });

  it('asks to tick or cross out an open item', async () => {
    const onstate = show([pray]);

    await fireEvent.click(tick('Pray'));
    await fireEvent.click(cross('Pray'));

    expect(onstate.mock.calls).toEqual([
      [pray, 'ticked'],
      [pray, 'crossed'],
    ]);
  });

  it('asks to set an item open when its active button is pressed again', async () => {
    const onstate = show([read, eat]);

    await fireEvent.click(tick('Read'));
    await fireEvent.click(cross('Eat'));

    expect(onstate.mock.calls).toEqual([
      [read, 'open'],
      [eat, 'open'],
    ]);
  });

  it('switches a ticked item straight to crossed out', async () => {
    const onstate = show([read]);

    await fireEvent.click(cross('Read'));

    expect(onstate).toHaveBeenCalledWith(read, 'crossed');
  });

  it('has no control for the window itself', () => {
    show([pray]);

    const region = within(screen.getByRole('region', { name: 'Morning routine' }));
    expect(region.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      'Tick Pray',
      'Cross out Pray',
      'Rename Pray',
      'Remove Pray',
      'Add to Morning routine',
    ]);
  });

  it('disables the buttons while a change is saving', () => {
    render_([pray], {}, { busy: true });

    expect((tick('Pray') as HTMLButtonElement).disabled).toBe(true);
    expect((cross('Pray') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('RoutineWindow, editing the checklist', () => {
  it('says an empty window has no items yet, and still offers the add field', () => {
    show([]);

    expect(screen.getByText('No items yet.')).toBeTruthy();
    expect(newItem()).toBeTruthy();
  });

  it('does not say there are no items when there are some', () => {
    show([pray]);

    expect(screen.queryByText('No items yet.')).toBeNull();
  });

  it('adds the typed title to this window and clears the field', async () => {
    const { onadd } = render_([]);

    await fireEvent.input(newItem(), { target: { value: 'Wake up' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Add to Morning routine' }));

    await waitFor(() => expect(newItem().value).toBe(''));
    expect(onadd).toHaveBeenCalledWith('morning_routine', 'Wake up');
  });

  it('shows a refused title as it is and keeps the typed text', async () => {
    const onadd = vi.fn<Handlers['onadd']>().mockRejectedValue(refused);
    render_([], { onadd });

    await fireEvent.input(newItem(), { target: { value: '   ' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Add to Morning routine' }));

    expect((await screen.findByRole('alert')).textContent).toBe('Enter a title for the item.');
    expect(newItem().value).toBe('   ');
  });

  it('opens a rename form with the current title, and saves the new one', async () => {
    const { onrename } = render_([pray]);

    await fireEvent.click(screen.getByRole('button', { name: 'Rename Pray' }));
    const field = screen.getByLabelText('Rename Pray') as HTMLInputElement;
    expect(field.value).toBe('Pray');
    await fireEvent.input(field, { target: { value: 'Pray and read' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Rename Pray' })).toBeNull());
    expect(onrename).toHaveBeenCalledWith(pray, 'Pray and read');
  });

  it('keeps the rename form open with the typed text when the title is refused', async () => {
    const onrename = vi.fn<Handlers['onrename']>().mockRejectedValue(refused);
    render_([pray], { onrename });

    await fireEvent.click(screen.getByRole('button', { name: 'Rename Pray' }));
    await fireEvent.input(screen.getByLabelText('Rename Pray'), { target: { value: '  ' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect((await screen.findByRole('alert')).textContent).toBe('Enter a title for the item.');
    expect((screen.getByLabelText('Rename Pray') as HTMLInputElement).value).toBe('  ');
  });

  it('closes the rename form on Cancel without renaming', async () => {
    const { onrename } = render_([pray]);

    await fireEvent.click(screen.getByRole('button', { name: 'Rename Pray' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('textbox', { name: 'Rename Pray' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Tick Pray' })).toBeTruthy();
    expect(onrename).not.toHaveBeenCalled();
  });

  it('asks once before removing, naming the item, and removes it on confirm', async () => {
    const { onremove } = render_([pray]);

    await fireEvent.click(screen.getByRole('button', { name: 'Remove Pray' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog.textContent).toContain('Remove "Pray"?');
    expect(onremove).not.toHaveBeenCalled();
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(onremove).toHaveBeenCalledWith(pray));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('keeps the item when the removal is cancelled', async () => {
    const { onremove } = render_([pray]);

    await fireEvent.click(screen.getByRole('button', { name: 'Remove Pray' }));
    await fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onremove).not.toHaveBeenCalled();
  });

  it('shows a failed removal as it is', async () => {
    const onremove = vi.fn<Handlers['onremove']>().mockRejectedValue({ kind: 'invalid', message: 'That item no longer exists.' });
    render_([pray], { onremove });

    await fireEvent.click(screen.getByRole('button', { name: 'Remove Pray' }));
    await fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove' }));

    expect((await screen.findByRole('alert')).textContent).toBe('That item no longer exists.');
  });

  it('disables the add field and the rename and remove buttons when editing is off, but not the state buttons', () => {
    render_([pray], {}, { canEdit: false });

    const disabled = (el: HTMLElement) => (el as HTMLButtonElement | HTMLInputElement).disabled;
    expect(disabled(newItem())).toBe(true);
    expect(disabled(screen.getByRole('button', { name: 'Add to Morning routine' }))).toBe(true);
    expect(disabled(screen.getByRole('button', { name: 'Rename Pray' }))).toBe(true);
    expect(disabled(screen.getByRole('button', { name: 'Remove Pray' }))).toBe(true);
    expect(disabled(screen.getByRole('button', { name: 'Tick Pray' }))).toBe(false);
    expect(disabled(screen.getByRole('button', { name: 'Cross out Pray' }))).toBe(false);
  });

  it('closes an open rename form, with its message, when editing is switched off', async () => {
    const onrename = vi.fn<Handlers['onrename']>().mockRejectedValue(refused);
    const window: Window = { key: 'morning_routine', name: 'Morning routine', items: [pray] };
    const { rerender } = render(RoutineWindow, { window, ...handlers({ onrename }), canEdit: true });
    await fireEvent.click(screen.getByRole('button', { name: 'Rename Pray' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByRole('alert');

    await rerender({ canEdit: false });

    expect(screen.queryByRole('textbox', { name: 'Rename Pray' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect((screen.getByRole('button', { name: 'Rename Pray' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

