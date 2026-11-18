<script lang="ts">
  import { cropPixels, moveCrop, zoomCrop, type Crop } from '$lib/crop';

  let {
    src,
    crop,
    onchange,
  }: { src: string; crop: Crop; onchange: (crop: Crop) => void } = $props();

  let displayWidth = $state(0);
  let displayHeight = $state(0);
  let drag = $state<{ clientX: number; clientY: number; crop: Crop } | null>(null);

  const pixels = $derived(
    displayWidth > 0 && displayHeight > 0
      ? cropPixels(crop, displayWidth, displayHeight)
      : { x: 0, y: 0, size: 0 },
  );
  const zoom = $derived(Math.round(crop.size * 100));

  function startDrag(event: PointerEvent) {
    if (displayWidth === 0 || displayHeight === 0) return;
    drag = { clientX: event.clientX, clientY: event.clientY, crop };
  }

  function moveDrag(event: PointerEvent) {
    if (!drag) return;
    const next = moveCrop(
      drag.crop,
      event.clientX - drag.clientX,
      event.clientY - drag.clientY,
      displayWidth,
      displayHeight,
    );
    onchange(next);
  }

  function endDrag() {
    drag = null;
  }

  function chooseZoom(event: Event) {
    if (displayWidth === 0 || displayHeight === 0) return;
    const value = Number((event.currentTarget as HTMLInputElement).value);
    const size = (value / 100) * Math.min(displayWidth, displayHeight);
    onchange(zoomCrop(crop, size, displayWidth, displayHeight));
  }
</script>

<svelte:window onpointermove={moveDrag} onpointerup={endDrag} />

<div class="space-y-3" data-testid="image-cropper">
  <div class="relative inline-block max-w-full overflow-hidden rounded-xl bg-black/20">
    <img
      {src}
      alt=""
      class="block max-h-[320px] w-auto max-w-full select-none"
      draggable="false"
      bind:clientWidth={displayWidth}
      bind:clientHeight={displayHeight}
    />
    {#if pixels.size > 0}
      <div
        class="absolute cursor-move border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
        style:left="{pixels.x}px"
        style:top="{pixels.y}px"
        style:width="{pixels.size}px"
        style:height="{pixels.size}px"
        role="presentation"
        data-testid="crop-square"
        onpointerdown={startDrag}
      ></div>
    {/if}
  </div>

  <label class="flex items-center gap-3 text-sm">
    <span class="w-10 text-muted-foreground">Zoom</span>
    <input
      type="range"
      min="10"
      max="100"
      value={zoom}
      class="accent-[var(--accent-bg)] w-48"
      data-testid="crop-zoom"
      disabled={pixels.size === 0}
      oninput={chooseZoom}
    />
    <span class="text-xs text-muted-foreground">{zoom}%</span>
  </label>
</div>
