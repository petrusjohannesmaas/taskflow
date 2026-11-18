<script lang="ts">
  import { onMount } from 'svelte';
  import { ImagePlus } from '@lucide/svelte';
  import ImageCropper from '../../components/ImageCropper.svelte';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import { Label } from '$lib/components/ui/label/index.js';
  import { defaultCrop } from '../../lib/crop';
  import { errorMessage } from '../../lib/errors';
  import { pickImageFile } from '../../lib/platform';
  import { settings } from '../../lib/settings.svelte';
  import { prepareProfileImageFile, readProfileThumb, removeProfileImage, setProfileImage } from './api';
  import type { Crop } from '../../lib/crop';
  import type { PreparedImage } from './api';

  let name = $state(settings.profile.name);
  let subtitle = $state(settings.profile.subtitle);
  let prepared = $state<PreparedImage | null>(null);
  let crop = $state<Crop | null>(null);
  let imageSrc = $state<string | null>(null);
  let photoSrc = $state<string | null>(null);
  // A saved picture the user has asked to remove, once Save writes it.
  let removing = $state(false);
  let error = $state('');
  let saved = $state(false);
  let saving = $state(false);
  let busy = $state(false);

  function dataUrl(base64: string): string {
    return `data:image/jpeg;base64,${base64}`;
  }

  async function loadPhoto() {
    if (!settings.profile.photo) {
      photoSrc = null;
      return;
    }
    try {
      photoSrc = dataUrl(await readProfileThumb());
    } catch {
      photoSrc = null;
    }
  }

  onMount(loadPhoto);

  async function choosePhoto() {
    busy = true;
    error = '';
    saved = false;
    try {
      const path = await pickImageFile();
      if (!path) return;
      const image = await prepareProfileImageFile(path);
      prepared = image;
      imageSrc = dataUrl(image.data);
      crop = defaultCrop(image.width, image.height);
      removing = false;
    } catch (value) {
      error = errorMessage(value);
    } finally {
      busy = false;
    }
  }

  // The picture leaves on Save, so a cancelled form keeps it.
  function removePhoto() {
    removing = true;
    prepared = null;
    imageSrc = null;
    crop = null;
    photoSrc = null;
    error = '';
    saved = false;
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    saving = true;
    error = '';
    saved = false;
    try {
      let photo = settings.profile.photo;
      if (removing) {
        await removeProfileImage();
        photo = false;
      }
      if (prepared && crop) {
        await setProfileImage(prepared.data, crop);
        photo = true;
      }
      await settings.setProfile({ name: name.trim(), subtitle: subtitle.trim(), photo });
      removing = false;
      prepared = null;
      imageSrc = null;
      crop = null;
      await loadPhoto();
      saved = true;
    } catch (value) {
      error = errorMessage(value);
    } finally {
      saving = false;
    }
  }
</script>

<section class="max-w-2xl space-y-6" data-testid="profile-settings-section">
  <form class="space-y-5" data-testid="profile-settings" onsubmit={save}>
    <div class="space-y-1.5">
      <Label for="profile-name">Name</Label>
      <Input
        id="profile-name"
        data-testid="profile-name"
        bind:value={name}
        autocomplete="off"
        placeholder="Your name"
      />
    </div>

    <div class="space-y-1.5">
      <Label for="profile-subtitle">Subtitle</Label>
      <Input
        id="profile-subtitle"
        data-testid="profile-subtitle"
        bind:value={subtitle}
        autocomplete="off"
        placeholder="Optional"
      />
    </div>

    <div class="space-y-2">
      <Label>Picture</Label>
      {#if imageSrc && crop}
        <ImageCropper src={imageSrc} {crop} onchange={(next) => (crop = next)} />
        <p class="text-xs text-muted-foreground">Drag the square to reframe it, or use the slider to zoom.</p>
      {:else if photoSrc}
        <img
          src={photoSrc}
          alt="Your profile"
          class="size-20 rounded-full object-cover"
          data-testid="profile-photo-preview"
        />
      {:else}
        <div
          class="grid size-20 place-items-center rounded-full border border-dashed border-border text-muted-foreground"
          data-testid="profile-photo-empty"
        >
          <ImagePlus class="size-6" />
        </div>
      {/if}
      <div class="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-testid="profile-choose-photo"
          disabled={busy}
          onclick={choosePhoto}
        >
          {photoSrc || prepared ? 'Change picture' : 'Choose picture'}
        </Button>
        {#if photoSrc || prepared}
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="profile-remove-photo"
            disabled={busy}
            onclick={removePhoto}
          >
            Remove
          </Button>
        {/if}
      </div>
    </div>

    {#if error}
      <p class="text-sm text-destructive" role="alert" data-testid="profile-error">{error}</p>
    {/if}

    <div class="flex items-center gap-3">
      <Button type="submit" data-testid="profile-save" disabled={saving}>Save</Button>
      {#if saved}
        <span class="text-sm text-muted-foreground" data-testid="profile-saved">Saved</span>
      {/if}
    </div>
  </form>
</section>
