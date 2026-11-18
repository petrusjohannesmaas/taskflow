export const SIDEBAR = 'aside[data-testid="sidebar"]';

// Tasks is the sidebar's Home. The other screens keep their names.
export const sidebarLabel = (name: string) => (name === 'Tasks' ? 'Home' : name);

export function sidebarButton(name: string) {
  return $(`${SIDEBAR} button[aria-label="${sidebarLabel(name)}"]`);
}

// The name of the sidebar button marked as open.
export async function openInSidebar(): Promise<string | null> {
  return browser.execute(
    (sidebar) => document.querySelector(`${sidebar} button[aria-current="page"]`)?.getAttribute('aria-label') ?? null,
    SIDEBAR,
  );
}

// The screen on show. While Settings and a Time screen swap, both are in the
// page for 150 ms, so this waits until only one is left.
export async function theScreen() {
  await browser.waitUntil(
    () =>
      browser.execute(
        () => document.querySelectorAll('[data-testid="sub-feature"], [data-testid="settings-page"]').length === 1,
      ),
    { timeout: 5_000, interval: 50, timeoutMsg: 'Two screens were still on show after 5 s' },
  );
}

async function clickInSidebar(name: string) {
  const label = sidebarLabel(name);
  await (await sidebarButton(name)).click();
  await browser.waitUntil(async () => (await openInSidebar()) === label, {
    timeout: 5_000,
    timeoutMsg: `${label} was not marked as open in the sidebar`,
  });
  await theScreen();
}

// Opens a screen from the sidebar, from wherever the app is. Settings opens on
// its Appearance tab.
//
// A Time screen that is already showing is left and reopened through another
// one, so its component loads again and picks up what the backend holds.
export async function openScreen(name: string) {
  if (name === 'Settings') {
    await (await sidebarButton('Settings')).click();
    await $('[data-testid="settings-page"]').waitForDisplayed({ timeout: 5_000 });
    await theScreen();
    return;
  }

  await theScreen();
  if ((await openInSidebar()) === sidebarLabel(name)) {
    const other = ['Tasks', 'Routines', 'Tracker', 'Reports'].find((screen) => screen !== name)!;
    await clickInSidebar(other);
  }
  await clickInSidebar(name);
}

// Opens Settings on one of its tabs, by the tab's id: appearance, unique (the
// API key), info, profile or data.
export async function openSettingsTab(id: string) {
  await openScreen('Settings');
  await $(`[data-testid="settings-tab-${id}"]`).click();
  await $(`[data-testid="settings-section"][data-section="${id}"]`).waitForDisplayed({ timeout: 5_000 });
}

// Resolves a CSS colour expression, such as var(--accent-color), to the
// rgb() string the webview computes for it.
export async function resolveColour(expression: string): Promise<string> {
  return browser.execute((value) => {
    const probe = document.createElement('span');
    probe.style.color = value;
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }, expression);
}

export type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };

export async function box(selector: string): Promise<Box> {
  return browser.execute((sel) => {
    const r = document.querySelector(sel)!.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  }, selector);
}

export async function viewport() {
  return browser.execute(() => ({ width: window.innerWidth, height: window.innerHeight }));
}

// Waits until no CSS or Web Animations are running, so layout checks don't
// measure a screen halfway through its slide.
export async function settle() {
  await browser.waitUntil(() => browser.execute(() => document.getAnimations().length === 0), {
    timeout: 5_000,
    timeoutMsg: 'Animations were still running after 5 s',
  });
}

// Calls a backend command through the real app, the way the screens do.
export async function backend<T = unknown>(command: string, args: Record<string, unknown> = {}): Promise<T> {
  return (await browser.tauri.execute(
    async ({ core }, cmd, cmdArgs) => core.invoke(cmd, cmdArgs),
    command,
    args,
  )) as T;
}

// Scrolls the element's scrolling parent so the point is on screen, then
// answers where that point is in the page. The calendar is taller than the
// window, so an offset inside it has to be scrolled to before a click lands.
export async function pointAt(selector: string, offsetY: number): Promise<{ x: number; y: number }> {
  return browser.execute(
    (sel, y) => {
      const node = document.querySelector(sel);
      if (!node) throw new Error(`no element for ${sel}`);
      const scroller = node.closest<HTMLElement>('[data-scroll]');
      if (scroller) {
        // The column's offset from the top of the scrollable content, which does
        // not depend on where the calendar is scrolled right now.
        const top = node.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
        // A third of the window stays above the point, so the day below it is
        // still on screen for a drag.
        scroller.scrollTop = top + y - scroller.clientHeight / 3;
      }
      const box = node.getBoundingClientRect();
      return { x: Math.round(box.left + box.width / 2), y: Math.round(box.top + y) };
    },
    selector,
    offsetY,
  );
}

// Presses and lets go at a point in the page, the way a hand would. The
// driver's offset click only reaches an element it can scroll into view, which
// the calendar's height defeats, so the pointer goes to real coordinates.
//
// Every input source carries an `id`, because the embedded driver's server
// rejects a pointer source without one.
export async function clickAt(point: { x: number; y: number }) {
  await browser.performActions([
    {
      type: 'pointer',
      id: 'mouse',
      parameters: { pointerType: 'mouse' },
      actions: [
        { type: 'pointerMove', duration: 0, x: point.x, y: point.y },
        { type: 'pointerDown', button: 0 },
        { type: 'pointerUp', button: 0 },
        { type: 'pause', duration: 60 },
      ],
    },
  ]);
  await browser.releaseActions();
}

// Drags over the calendar, pressing on the element `press` names and letting
// go over the day column it sits in.
//
// The driver's own actions only reach the webview as mouse events, and the
// calendar reads a drag from pointer events, so a scenario sends them from the
// page. That also means the drag does not have to be on screen: the press goes
// to the element and the rest to its column. The two offsets are pixels down
// the column, where a minute of the grid is a pixel, and a press with no offset
// lands in the middle of the element.
export async function dragPointer(press: string, from: number | null, to: number) {
  await browser.execute(
    (selector, start, end) => {
      const node = document.querySelector(selector);
      if (!node) throw new Error(`no element for ${selector}`);
      const column = node.closest('[data-date]');
      if (!column) throw new Error(`no day column for ${selector}`);
      const box = node.getBoundingClientRect();
      // The offsets are not rounded, because a fraction of a pixel past a grid
      // step would round the end of a drag up a whole step.
      const down = box.top + (start ?? box.height / 2);
      const up = column.getBoundingClientRect().top + end;
      node.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientY: down, pointerId: 1, isPrimary: true }));
      column.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientY: up, pointerId: 1, isPrimary: true }));
      column.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientY: up, pointerId: 1, isPrimary: true }));
    },
    press,
    from,
    to,
  );
}

// Sets a field's value the way typing would, for inputs WebDriver can't type
// into, such as a native date input.
export async function setValue(selector: ReturnType<typeof $>, value: string) {
  const element = await selector;
  await element.waitForDisplayed({ timeout: 5_000 });
  await browser.execute(
    (el, v) => {
      const input = el as unknown as HTMLInputElement;
      input.value = v;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    },
    element,
    value,
  );
}

export async function typeInto(selector: ReturnType<typeof $>, value: string) {
  const element = await selector;
  await element.waitForDisplayed({ timeout: 5_000 });
  await element.click();
  await element.setValue(value);
}

// Chooses an option of a select by its text. The driver's own option click
// doesn't always send the change event the page listens for, so this sets the
// value and sends it.
export async function choose(selector: ReturnType<typeof $>, text: string) {
  const element = await selector;
  await element.waitForDisplayed({ timeout: 5_000 });
  const found = await browser.execute(
    (el, wanted) => {
      const select = el as unknown as HTMLSelectElement;
      const option = [...select.options].find((o) => o.textContent?.trim() === wanted);
      if (!option) return false;
      select.value = option.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    },
    element,
    text,
  );
  if (!found) throw new Error(`No option "${text}" in the dropdown`);
}
