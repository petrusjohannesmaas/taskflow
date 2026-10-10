<script lang="ts">
  import wordmark from '../assets/brand/wordmark.svg?raw';
  import hero from '../assets/hero.webp';
  import { menuItems } from '../modules/registry';
  import { navigation } from '../lib/navigation.svelte';
  import { getAppVersion } from '../lib/platform';

  const version = getAppVersion();
</script>

<div class="flex h-screen w-screen overflow-hidden">
  <nav
    aria-label="Main menu"
    class="flex w-72 shrink-0 flex-col border-r border-sidebar-border bg-sidebar px-8 pt-10 pb-6 text-sidebar-fg"
  >
    <div class="w-48 text-sidebar-fg [&>svg]:h-auto [&>svg]:w-full">
      {@html wordmark}
    </div>

    <ul class="mt-14 flex flex-col gap-2">
      {#each menuItems as item, index (item.id)}
        {@const selected = index === navigation.selectedIndex}
        <li>
          <!-- Hover selects on mousemove, not mouseenter: WebDriver only sends
               mousemove, and a resting mouse never undoes a keyboard choice. -->
          <button
            type="button"
            aria-current={selected ? 'true' : undefined}
            class={[
              'flex w-full items-center gap-3 rounded-md py-1.5 text-left transition-[font-size,color] duration-150 motion-reduce:transition-none',
              selected ? 'text-2xl font-semibold text-sidebar-fg' : 'text-lg text-dim',
            ]}
            onmousemove={() => selected || navigation.select(index)}
            onclick={() => navigation.activate(index)}
          >
            <item.icon
              aria-hidden="true"
              class={['shrink-0', selected ? 'size-6 text-accent' : 'size-5 text-dim']}
            />
            <span>{item.title}</span>
          </button>
        </li>
      {/each}
    </ul>

    <p class="mt-auto text-xs text-dim">
      {#await version}
      <span></span>
    {:then value}v{value}{:catch}
      <span title="The app version could not be read">v?</span>
    {/await}
    </p>
  </nav>

  <div class="relative min-w-0 flex-1">
    <img data-testid="hero" src={hero} alt="" class="h-full w-full object-cover" />
    <p
      class="absolute right-6 bottom-6 rounded-md bg-popover/80 px-3 py-1.5 text-sm text-popover-fg backdrop-blur-sm"
    >
      ↵ Select
    </p>
  </div>
</div>
