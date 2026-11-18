<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus';
  import { appInfo } from './lib/app-info';
  import { AppShell, HeaderButton, HomeHeader, type NavItem } from './lib/components/shell';
  import { Toaster } from './lib/components/ui/sonner/index.js';
  import { TooltipProvider } from './lib/components/ui/tooltip/index.js';
  import { navigation } from './lib/navigation.svelte';
  import { keyAction, type Action } from './lib/keys';
  import { screenTransition } from './lib/motion';
  import { settings } from './lib/settings.svelte';
  import { readProfileThumb } from './modules/settings/api';
  import { time } from './modules/registry';
  import SettingsPage from './modules/settings/SettingsPage.svelte';
  import { taskDialog } from './modules/time/taskDialog.svelte';

  // Tasks is Home. Routines, Tracker and Reports are the three features.
  const [tasks, ...rest] = time.subFeatures;
  const home: NavItem = { id: tasks.id, label: 'Home', icon: tasks.icon };
  const features = rest.map(({ id, name, icon }) => ({ id, label: name, icon })) as [NavItem, NavItem, NavItem];

  const subFeature = $derived(navigation.activeSubFeature);
  const current = $derived(navigation.area === 'settings' ? 'settings' : subFeature.id);

  // The header's picture follows every save, not only the first one, so the
  // effect reads the whole saved profile rather than its `photo` flag alone.
  let photoUrl = $state<string | null>(null);

  $effect(() => {
    const saved = settings.profile;
    photoUrl = null;
    if (!saved.photo) return;
    let current = true;
    readProfileThumb()
      .then((thumb) => {
        if (current) photoUrl = `data:image/jpeg;base64,${thumb}`;
      })
      .catch((error: unknown) => console.error('Could not read the profile picture', error));
    return () => {
      current = false;
    };
  });

  const profile = $derived({
    name: settings.profile.name,
    subtitle: settings.profile.subtitle,
    photoUrl,
  });

  // Applies a navigation action to the screen that's showing, and reports
  // whether the shell used it.
  function handle(action: Action): boolean {
    // Up and Down move through the Time screens. Back leaves Settings, and
    // does nothing on a Time screen, which has nowhere to go.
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

  function toggleTheme() {
    settings.setTheme(settings.theme === 'dark' ? 'light' : 'dark').catch((error: unknown) => {
      console.error('Could not save settings', error);
    });
  }
</script>

<svelte:window {onkeydown} />

<!-- One provider carries the tooltip timing for the whole app. -->
<TooltipProvider delayDuration={0}>
  <AppShell
    logo={appInfo.logo}
    appName={appInfo.name}
    {home}
    {features}
    {current}
    onnavigate={(id) => navigation.go(id)}
  >
    <!-- Both areas are absolutely positioned, so the outgoing one can fade out
         over the incoming one. -->
    <div class="relative h-full" data-testid="open-area">
      {#key navigation.area}
        <div class="absolute inset-0 overflow-y-auto" transition:screenTransition>
          {#if navigation.area === 'time'}
            <section
              class="flex h-full flex-col px-8 pt-6 pb-6"
              data-testid="sub-feature"
              data-sub-feature={subFeature.id}
            >
              {#if subFeature.id === tasks.id}
                <HomeHeader
                  dark={settings.theme === 'dark'}
                  ontoggletheme={toggleTheme}
                  profile={profile}
                  onopenprofile={() => navigation.openSettings('profile')}
                >
                  {#snippet special()}
                    <HeaderButton label="Add task" testid="add-task" onclick={() => taskDialog.open()}>
                      <Plus size={20} strokeWidth={1.8} aria-hidden="true" />
                    </HeaderButton>
                  {/snippet}
                </HomeHeader>
              {:else}
                <h1 class="text-2xl font-semibold">{subFeature.name}</h1>
              {/if}

              <div class="min-h-0 flex-1">
                {#key subFeature.id}
                  {#await subFeature.load()}
                    <p class="pt-6 text-muted-foreground">Loading {subFeature.name}…</p>
                  {:then loaded}
                    <loaded.default {subFeature} />
                  {:catch error}
                    <p class="pt-6 text-muted-foreground">{subFeature.name} could not be loaded: {error}</p>
                  {/await}
                {/key}
              </div>
            </section>
          {:else}
            <SettingsPage />
          {/if}
        </div>
      {/key}
    </div>
  </AppShell>
</TooltipProvider>

<!-- One Toaster carries every toast the app shows. -->
<Toaster theme={settings.theme} />
