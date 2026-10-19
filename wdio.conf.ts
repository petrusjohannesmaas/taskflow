import '@wdio/tauri-service';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { APP_BINARY, RELAUNCHED_PIDS } from './features/step-definitions/app';

// The Todoist key for the @todoist scenarios lives in .env.e2e, which git
// ignores. Without the key those scenarios are skipped.
try {
  process.loadEnvFile('.env.e2e');
} catch {
  // No .env.e2e file.
}
const skipTodoist = !process.env.TODOIST_API_KEY;

// A wdio build keeps its database and Work folder under this folder, so a run
// never touches the real ones. onPrepare creates it in the launcher process, and
// the workers and the apps they start inherit TASKFLOW_E2E_DIR.
let e2eDir: string | undefined;

// Stops the apps that scenarios relaunched after closing or restarting the
// one the service started.
function stopRelaunchedApps() {
  if (!existsSync(RELAUNCHED_PIDS)) return;
  for (const pid of readFileSync(RELAUNCHED_PIDS, 'utf8').split('\n').filter(Boolean)) {
    try {
      process.kill(Number(pid));
    } catch {
      // Already gone.
    }
  }
  rmSync(RELAUNCHED_PIDS);
}

// The service reads `tauri:options` at runtime. It is absent from the base
// config capability type, so the cast crosses that gap.
const capabilities = [
  {
    browserName: 'tauri',
    'tauri:options': {
      application: APP_BINARY,
    },
  },
] as unknown as WebdriverIO.Capabilities[];

export const config: WebdriverIO.Config = {
  runner: 'local',
  specs: ['./features/**/*.feature'],
  maxInstances: 1,
  capabilities,
  services: ['@wdio/tauri-service'],
  framework: 'cucumber',
  cucumberOpts: {
    require: ['./features/step-definitions/*.ts'],
    timeout: 30_000,
    tags: skipTodoist ? 'not @todoist' : '',
  },
  reporters: ['spec'],
  logLevel: 'warn',
  onPrepare() {
    stopRelaunchedApps();
    e2eDir = mkdtempSync(join(tmpdir(), 'taskflow-e2e-'));
    process.env.TASKFLOW_E2E_DIR = e2eDir;
    if (skipTodoist) console.log('Skipping @todoist scenarios, because .env.e2e has no TODOIST_API_KEY.');
  },
  // The apps stop first, so none of them writes into the folder while it goes.
  onComplete() {
    stopRelaunchedApps();
    if (e2eDir) rmSync(e2eDir, { recursive: true, force: true });
  },
};
