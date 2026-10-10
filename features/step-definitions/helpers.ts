export const MENU = 'nav[aria-label="Main menu"]';

export async function menuItems() {
  return $$(`${MENU} button`);
}

export async function menuItem(name: string) {
  for (const item of await menuItems()) {
    if ((await item.getText()).trim() === name) return item;
  }
  throw new Error(`No menu item named "${name}"`);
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
