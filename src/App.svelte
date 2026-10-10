<script lang="ts">
  import MainMenu from './components/MainMenu.svelte';
  import ModuleScreen from './components/ModuleScreen.svelte';
  import { navigation } from './lib/navigation.svelte';
  import { keyAction, type Action } from './lib/keys';
  import { screenTransition } from './lib/motion';

  // Applies a navigation action to the screen that's showing, and reports
  // whether the shell used it.
  function handle(action: Action): boolean {
    if (navigation.openModule) {
      // Up and Down move through the pill; Enter is left to the focused control.
      if (action === 'up') navigation.previousSubFeature();
      else if (action === 'down') navigation.nextSubFeature();
      else if (action === 'back') navigation.back();
      else return false;
      return true;
    }

    if (action === 'up') navigation.previous();
    else if (action === 'down') navigation.next();
    else if (action === 'enter') navigation.activate(navigation.selectedIndex);
    else return false;
    return true;
  }

  function onkeydown(event: KeyboardEvent) {
    const action = keyAction(event);
    // Only keys the shell used are cancelled. That stops arrow keys scrolling
    // and Enter on the menu clicking a focused button that isn't the selected
    // one, and leaves Enter to buttons inside a module.
    if (action && handle(action)) event.preventDefault();
  }
</script>

<svelte:window {onkeydown} />

<!-- Both screens are absolutely positioned, so the outgoing one can fade out
     over the incoming one. -->
<main class="relative h-screen w-screen overflow-hidden" data-testid="app-shell">
  {#if navigation.openModule}
    <div class="absolute inset-0" transition:screenTransition>
      <ModuleScreen
        module={navigation.openModule}
        active={navigation.activeSubIndex}
        onback={() => navigation.back()}
        onselect={(index) => navigation.selectSubFeature(index)}
      />
    </div>
  {:else}
    <div class="absolute inset-0" transition:screenTransition>
      <MainMenu />
    </div>
  {/if}
</main>
