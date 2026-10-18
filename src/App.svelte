<script lang="ts">
  import ModuleScreen from './components/ModuleScreen.svelte';
  import { navigation } from './lib/navigation.svelte';
  import { keyAction, type Action } from './lib/keys';
  import { screenTransition } from './lib/motion';
  import { settings } from './modules/registry';

  // The gear after the Time pill's icons, which opens Settings.
  const gear = { name: settings.title, icon: settings.icon, onclick: () => navigation.openSettings() };

  // Applies a navigation action to the screen that's showing, and reports
  // whether the shell used it.
  function handle(action: Action): boolean {
    // Up and Down move through the open area's pill. Back leaves Settings, and
    // does nothing on a Time screen, which has nowhere to go.
    if (action === 'up') navigation.previous();
    else if (action === 'down') navigation.next();
    else if (action === 'back') return navigation.back();
    else return false;
    return true;
  }

  function onkeydown(event: KeyboardEvent) {
    const action = keyAction(event);
    // Only keys the shell used are cancelled. That stops the arrow keys
    // scrolling, and leaves Enter to the focused control, which is how the gear
    // opens Settings.
    if (action && handle(action)) event.preventDefault();
  }
</script>

<svelte:window {onkeydown} />

<!-- Both screens are absolutely positioned, so the outgoing one can fade out
     over the incoming one. -->
<main class="relative h-screen w-screen overflow-hidden" data-testid="app-shell">
  {#key navigation.area}
    <div class="absolute inset-0" transition:screenTransition>
      <ModuleScreen
        module={navigation.openModule}
        active={navigation.activeIndex}
        onback={navigation.area === 'settings' ? () => navigation.back() : undefined}
        onselect={(index) => navigation.selectSubFeature(index)}
        action={navigation.area === 'time' ? gear : undefined}
        actionActive={navigation.gearActive}
      />
    </div>
  {/key}
</main>