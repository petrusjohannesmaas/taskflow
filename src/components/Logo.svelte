<script lang="ts">
  import mark from '../assets/brand/mark.png';
  import wordmark from '../assets/brand/wordmark.svg?raw';

  // The wordmark is inline so its currentColor follows the theme. The raw file is
  // already labelled, and the wrapper below is the one label the header needs.
  const art = wordmark.replace('role="img"', 'aria-hidden="true"').replace(' aria-label="Taskflow"', '');
</script>

<div class="flex items-center gap-2 text-foreground" role="img" aria-label="Taskflow" data-testid="logo">
  <img src={mark} alt="" class="size-[21px] shrink-0 rounded-md" />
  <span class="flex h-[21px] items-center [&_svg]:h-[15px] [&_svg]:w-auto">{@html art}</span>
</div>
