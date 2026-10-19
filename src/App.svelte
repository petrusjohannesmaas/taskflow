<script lang="ts">
  import ModuleScreen from './components/ModuleScreen.svelte';
  import { TooltipProvider } from './lib/components/ui/tooltip/index.js';
  import { navigation } from './lib/navigation.svelte';
  import { keyAction, type Action } from './lib/keys';
  import { screenTransition } from './lib/motion';
  import { time } from './modules/registry';
  import SettingsPage from './modules/settings/SettingsPage.svelte';

  // Applies a navigation action to the screen that's showing, and reports
  // whether the shell used it.
  function handle(action: Action): boolean {
    // Up and Down move through the Time pill. Back leaves Settings, and does
    // nothing on a Time screen, which has nowhere to go.
    if (action === 'up') return navigation.previous();
    if (action === 'down') return navigation.next();
    if (action === 'back') return navigation.back();
    return false;
  }

  function onkeydown(event: KeyboardEvent) {
    const action = keyAction(event);
    // Only keys the shell used are cancelled. That stops the arrow keys
    // scrolling on a Time screen and leaves Enter to the focused control. In
    // Settings the arrows do nothing, so they keep their scrolling behaviour.
    if (action && handle(action)) event.preventDefault();
  }
</script>

<svelte:window {onkeydown} />

<!-- One provider carries the tooltip timing for the whole app. The pill's
     tooltips show with no delay, as the hand-written one did. -->
<TooltipProvider delayDuration={0}>
  <!-- Both screens are absolutely positioned, so the outgoing one can fade out
       over the incoming one. -->
  <main class="relative h-screen w-screen overflow-hidden" data-testid="app-shell">
    {#key navigation.area}
      <div class="absolute inset-0" transition:screenTransition>
        {#if navigation.area === 'time'}
          <ModuleScreen
            module={time}
            active={navigation.activeIndex}
            onselect={(index) => navigation.selectSubFeature(index)}
            onsettings={() => navigation.openSettings()}
          />
        {:else}
          <SettingsPage onback={() => navigation.back()} />
        {/if}
      </div>
    {/key}
  </main>
</TooltipProvider>
