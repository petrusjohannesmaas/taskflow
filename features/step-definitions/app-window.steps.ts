import { When, Then } from '@wdio/cucumber-framework';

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
