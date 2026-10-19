<script lang="ts">
  let { text, id }: { text: string; id: string } = $props();
</script>

<!-- Sits to the left of its pill button, since the pill is on the right edge. -->
<span
  {id}
  role="tooltip"
  class="pointer-events-none absolute top-1/2 right-full mr-3 -translate-y-1/2 rounded-md bg-popover px-2.5 py-1 text-sm whitespace-nowrap text-popover-foreground shadow-md"
>
  {text}
</span>
