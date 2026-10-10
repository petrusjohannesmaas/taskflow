<script lang="ts">
  import MainMenu from './components/MainMenu.svelte';
  import { navigation } from './lib/navigation.svelte';
  import { keyAction } from './lib/keys';

  function onkeydown(event: KeyboardEvent) {
    const action = keyAction(event);
    if (!action) return;

    // Stops arrow keys scrolling, and stops Enter also clicking whichever
    // button has focus, which may not be the selected one.
    event.preventDefault();

    if (action === 'up') navigation.previous();
    else if (action === 'down') navigation.next();
    else navigation.activate(navigation.selectedIndex);
  }
</script>

<svelte:window {onkeydown} />

<main class="h-screen w-screen" data-testid="app-shell">
  <MainMenu />
</main>
