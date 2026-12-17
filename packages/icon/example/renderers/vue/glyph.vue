<script setup lang="ts">
import { glyphs } from "#/playground";

defineProps<{ name: keyof typeof glyphs }>();
</script>

<template>
  <svg class="glyph" viewBox="0 0 24 24" aria-hidden="true">
    <path :d="glyphs[name]" />
  </svg>
</template>
