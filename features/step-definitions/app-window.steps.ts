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

When('I set the window to {int} by {int}', async (width: number, height: number) => {
  await browser.setWindowSize(width, height);
  await settle();
});

// Home is Tasks in the sidebar.
function screenFor(name: string) {
  return name === 'Home' ? 'Tasks' : name;
}

async function expectNoSidewaysScroll(name: string) {
  await openScreen(screenFor(name));
  await settle();
  const sizes = await browser.execute(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  if (sizes.scrollWidth > sizes.clientWidth) {
    throw new Error(`${name} scrolls sideways: ${sizes.scrollWidth} > ${sizes.clientWidth}`);
  }
}

Then('Tasks, Routines, Tracker, Reports and Settings fit without scrolling sideways', async () => {
  for (const name of ['Tasks', 'Routines', 'Tracker', 'Reports', 'Settings']) {
    await expectNoSidewaysScroll(name);
  }
  // Leave the window at its configured size for the scenarios that follow.
  await browser.setWindowSize(1280, 720);
});

Then('the {word} screen fits without scrolling sideways', async (name: string) => {
  try {
    await expectNoSidewaysScroll(name);
  } finally {
    // Leave the window at its configured size for the scenarios that follow.
    await browser.setWindowSize(1280, 720);
  }
});

Then('the tracker top bar and calendar fit inside the content panel', async () => {
  const bar = $('[data-testid="tracker-top-bar"]');
  await bar.waitForDisplayed({ timeout: 10_000 });
  const calendar = $('[data-scroll]');
  await calendar.waitForDisplayed({ timeout: 10_000 });
  await settle();

  try {
    const edges = (await browser.execute(() => {
      const barNode = document.querySelector('[data-testid="tracker-top-bar"]');
      const calendarNode = document.querySelector('[data-scroll]');
      const panel = document.querySelector('[data-testid="content-panel"]');
      if (!panel) throw new Error('no content panel');
      return {
        panel: panel.getBoundingClientRect().right,
        bar: barNode?.getBoundingClientRect().right ?? null,
        calendar: calendarNode?.getBoundingClientRect().right ?? null,
      };
    })) as { panel: number; bar: number | null; calendar: number | null };

    // The webview rounds layout to fractions of a pixel, so a half pixel is not
    // an overflow.
    const tolerance = 0.5;
    for (const [name, edge] of [
      ['top bar', edges.bar],
      ['calendar', edges.calendar],
    ] as const) {
      if (edge === null) throw new Error(`no ${name} to measure`);
      if (edge > edges.panel + tolerance) {
        throw new Error(`Tracker's ${name} reaches ${edge}, past the content panel's right edge at ${edges.panel}`);
      }
    }
  } finally {
    // Leave the window at its configured size for the scenario that follows.
    await browser.setWindowSize(1280, 720);
    await settle();
  }
});

Then('every control on every screen shows a focus ring', async () => {
  for (const name of ['Tasks', 'Routines', 'Tracker', 'Reports', 'Settings']) {
    await openScreen(name);
    await settle();
    const missing = await browser.execute(() => {
      const scope = document.querySelector('[data-testid="app-shell"]');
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
