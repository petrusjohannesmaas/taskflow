import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import Picker from './Picker.svelte';
import type { Client } from './api';

const clients: Client[] = [
  { id: 1, name: 'Acme Ltd', timeblocks: 3 },
  { id: 2, name: 'Beta Ltd', timeblocks: 0 },
];

type Item = { id: number; name: string; timeblocks: number };

// A picker with the calls it needs recorded.
function harness(over: { chosen?: Item | null } = {}) {
  const calls: { add: string[]; delete: number[]; chosen: (Item | null)[] } = { add: [], delete: [], chosen: [] };
  const props = {
    label: 'Client',
    listLabel: 'Clients',
    fieldLabel: 'New client',
    addLabel: 'Add client',
    emptyLabel: 'No clients yet.',
    items: clients,
    chosen: over.chosen ?? null,
    onadd: (name: string) => calls.add.push(name),
    onchoose: (item: Item | null) => calls.chosen.push(item),
    ondelete: (id: number) => calls.delete.push(id),
    confirmTitle: (item: Item) => `Delete "${item.name}"?`,
  };
  render(Picker, { props });
  return { calls, open: () => fireEvent.click(screen.getByRole('button', { name: 'Client' })) };
}

const popover = () => screen.getByRole('dialog', { name: 'Client' });
// The button holds the name and an icon, so the text is trimmed.
const chosenText = () => screen.getByRole('button', { name: 'Client' }).textContent?.trim();

describe('Picker', () => {
  it('shows the chosen name, or an invitation to choose one', () => {
    harness();
    expect(chosenText()).toBe('Choose a client');
  });

  it('shows the chosen name on the button', () => {
    harness({ chosen: clients[0] });
    expect(chosenText()).toBe('Acme Ltd');
  });

  it('keeps the list to itself until it is opened', () => {
    harness();
    expect(screen.queryByRole('dialog', { name: 'Client' })).toBeNull();
  });

  it('lists the items and filters them by the typed text', async () => {
    const { open } = harness();
    await open();

    expect(within(popover()).getAllByRole('listitem')).toHaveLength(2);

    await fireEvent.input(screen.getByLabelText('New client'), { target: { value: 'Beta' } });

    await waitFor(() => expect(within(popover()).getAllByRole('listitem')).toHaveLength(1));
    expect(within(popover()).getByRole('button', { name: 'Beta Ltd' })).toBeTruthy();
  });

  it('says when the list is empty', async () => {
    render(Picker, {
      props: {
        label: 'Activity',
        listLabel: 'Activities',
        fieldLabel: 'New activity',
        addLabel: 'Add activity',
        emptyLabel: 'No activities yet.',
        items: [],
        chosen: null,
        onadd: vi.fn(),
        onchoose: vi.fn(),
        ondelete: vi.fn(),
        confirmation: (item: Item) => `Delete "${item.name}"?`,
      },
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Activity' }));

    expect(screen.getByText('No activities yet.')).toBeTruthy();
  });

  it('offers to add a name that is not there yet', async () => {
    const { calls, open } = harness();
    await open();
    expect(screen.queryByRole('button', { name: 'Add client' })).toBeNull();

    await fireEvent.input(screen.getByLabelText('New client'), { target: { value: 'Gamma Ltd' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Add client' }));

    expect(calls.add).toEqual(['Gamma Ltd']);
  });

  it('does not offer to add a name that is already there, whatever the capitals', async () => {
    const { open } = harness();
    await open();

    await fireEvent.input(screen.getByLabelText('New client'), { target: { value: 'ACME LTD' } });

    expect(screen.queryByRole('button', { name: 'Add client' })).toBeNull();
  });

  it('clears the field once a name has been added', async () => {
    const { open } = harness();
    await open();
    await fireEvent.input(screen.getByLabelText('New client'), { target: { value: 'Gamma Ltd' } });

    await fireEvent.click(screen.getByRole('button', { name: 'Add client' }));

    await waitFor(() => expect((screen.getByLabelText('New client') as HTMLInputElement).value).toBe(''));
  });

  it('chooses an item from the list', async () => {
    const { calls, open } = harness();
    await open();

    await fireEvent.click(within(popover()).getByRole('button', { name: 'Beta Ltd' }));

    expect(calls.chosen).toEqual([clients[1]]);
  });

  it('asks to delete an item, with the confirmation it is given', async () => {
    const { open } = harness();
    await open();

    await fireEvent.click(screen.getByRole('button', { name: 'Delete client Acme Ltd' }));

    const dialog = screen.getByRole('alertdialog');
    expect(dialog.textContent).toContain('Delete "Acme Ltd"?');
  });

  it('shows the refusal the add gave, and keeps the field', async () => {
    const refused = () => {
      throw { kind: 'invalid', message: 'A client named "Gamma Ltd" already exists.' };
    };
    render(Picker, {
      props: {
        label: 'Client',
        listLabel: 'Clients',
        fieldLabel: 'New client',
        addLabel: 'Add client',
        emptyLabel: 'No clients yet.',
        items: clients,
        chosen: null,
        onadd: () => refused(),
        onchoose: vi.fn(),
        ondelete: vi.fn(),
        confirmation: (item: Item) => `Delete "${item.name}"?`,
      },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Client' }));
    await fireEvent.input(screen.getByLabelText('New client'), { target: { value: 'Gamma Ltd' } });

    await fireEvent.click(screen.getByRole('button', { name: 'Add client' }));

    expect((await screen.findByRole('alert')).textContent).toContain('already exists');
    expect((screen.getByLabelText('New client') as HTMLInputElement).value).toBe('Gamma Ltd');
  });

  it('closes on Escape, which never leaves the module', async () => {
    const { open } = harness();
    await open();

    await fireEvent.keyDown(screen.getByLabelText('New client'), { key: 'Escape' });

    expect(screen.queryByRole('dialog', { name: 'Client' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Client' })).toBeTruthy();
  });

  it('takes Backspace in the field as typing, not as leaving the module', async () => {
    const { open } = harness();
    await open();
    const field = screen.getByLabelText('New client');

    await fireEvent.input(field, { target: { value: 'Gamm' } });
    await fireEvent.keyDown(field, { key: 'Backspace' });

    expect(screen.getByRole('dialog', { name: 'Client' })).toBeTruthy();
    expect((field as HTMLInputElement).value).toBe('Gamm');
  });

  it('moves through the list with the arrow keys and takes the highlighted one', async () => {
    const { calls, open } = harness();
    await open();

    await fireEvent.keyDown(screen.getByLabelText('New client'), { key: 'ArrowDown' });
    await fireEvent.keyDown(screen.getByLabelText('New client'), { key: 'Enter' });

    expect(calls.chosen).toEqual([clients[0]]);
  });

  it('offers no Delete button when it is given no way to delete', async () => {
    render(Picker, {
      props: {
        label: 'Client',
        listLabel: 'Clients',
        fieldLabel: 'New client',
        addLabel: 'Add client',
        emptyLabel: 'No clients yet.',
        items: clients,
        chosen: null,
        onadd: vi.fn(),
        onchoose: vi.fn(),
      },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Client' }));

    expect(within(popover()).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /^Delete client/ })).toBeNull();
  });
});
