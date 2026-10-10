import '@wdio/tauri-service';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { RELAUNCHED_PIDS } from './features/step-definitions/app';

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
      application: './src-tauri/target/debug/knipmes',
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
  },
  reporters: ['spec'],
  logLevel: 'warn',
  onPrepare: stopRelaunchedApps,
  onComplete: stopRelaunchedApps,
};
