import { When, Then } from '@wdio/cucumber-framework';
import { openScreen, settle } from './helpers';

// `withGlobalTauri` exposes the Tauri API modules on the global object. The
// native-types declaration models core, event and log, but not the window
// module this scenario reads.
type WindowModule = {
  getCurrentWindow: () => { isDecorated: () => Promise<boolean> };
};

When('the app starts', async () => {
  await browser.waitUntil(async () => (await browser.getTitle()) !== '', {
    timeout: 20_000,
  });
});

Then('the main window is not decorated', async () => {
  const decorated = (await browser.tauri.execute(() =>
    (window.__TAURI__ as unknown as { window: WindowModule })
      .window.getCurrentWindow()
      .isDecorated(),
  )) as boolean;

  expect(decorated).toBe(false);
});

When('I set the window to 1366 by 768', async () => {
  await browser.setWindowSize(1366, 768);
  await settle();
});

Then('Tasks, Routines, Tracker, Reports and Settings fit without scrolling sideways', async () => {
  for (const name of ['Tasks', 'Routines', 'Tracker', 'Reports', 'Settings']) {
    await openScreen(name);
    await settle();
    const sizes = await browser.execute(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    if (sizes.scrollWidth > sizes.clientWidth) {
      throw new Error(`${name} scrolls sideways: ${sizes.scrollWidth} > ${sizes.clientWidth}`);
    }
  }
  // Leave the window at its configured size for the scenarios that follow.
  await browser.setWindowSize(1280, 720);
});

Then('every control on every screen shows a focus ring', async () => {
  for (const name of ['Tasks', 'Routines', 'Tracker', 'Reports', 'Settings']) {
    await openScreen(name);
    await settle();
    const missing = await browser.execute(() => {
      const scope = document.querySelector('main[data-testid="app-shell"]');
      if (!scope) throw new Error('no app shell');
      const controls = [
        ...scope.querySelectorAll<HTMLElement>('button, input, select, [tabindex]:not([tabindex="-1"])'),
      ];
      const bad: string[] = [];
      for (const control of controls) {
        if ((control as HTMLButtonElement).disabled || control.getClientRects().length === 0) continue;
        control.focus();
        const style = getComputedStyle(control);
        const outline = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
        const shadow = style.boxShadow !== 'none';
        if (!outline && !shadow) {
          bad.push(`${control.tagName} ${control.getAttribute('aria-label') ?? control.textContent?.trim().slice(0, 40)}`);
        }
      }
      return bad;
    });
    if (missing.length > 0) throw new Error(`${name} controls without a focus ring: ${missing.join(', ')}`);
  }
});
