import { After } from '@wdio/cucumber-framework';
import { appIsClosed, launchApp } from './app';

// Quit really closes the app, so launch it again for the scenarios that follow.
After({ tags: '@closes-app' }, async () => {
  if (await appIsClosed()) await launchApp();
});
