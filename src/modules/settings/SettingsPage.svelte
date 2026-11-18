<script lang="ts">
  import { appInfo } from '$lib/app-info';
  import { InfoSection, Placeholder, SettingsShell } from '$lib/components/shell';
  import { navigation } from '$lib/navigation.svelte';
  import ApiKeys from './ApiKeys.svelte';
  import Appearance from './Appearance.svelte';
  import Update from './Update.svelte';
</script>

<SettingsShell uniqueLabel="API key" bind:section={navigation.settingsSection}>
  {#snippet appearance()}
    <div class="flex max-w-xl flex-col gap-8"><Appearance /></div>
  {/snippet}
  {#snippet unique()}
    <div class="max-w-xl"><ApiKeys /></div>
  {/snippet}
  {#snippet info()}
    <InfoSection
      logo={appInfo.logo}
      appName={appInfo.name}
      description={appInfo.description}
      attribution={appInfo.attribution}
    >
      <Update />
    </InfoSection>
  {/snippet}
  {#snippet profile()}
    <Placeholder title="Profile" note="Your name, subtitle and picture, as Zaimu has them. Not built yet." />
  {/snippet}
  {#snippet data()}
    <Placeholder title="Data" note="Backup and export. Not built yet." />
  {/snippet}
</SettingsShell>
