<script setup lang="ts">
import { useTemplateRef } from "vue";
import type { Playground } from "#/playground";
import Glyph from "./glyph.vue";

defineProps<{ model: Playground; error: string }>();
const dialog = useTemplateRef("dialog");
const form = useTemplateRef("form");
const file = useTemplateRef("file");
</script>

<template>
  <dialog ref="dialog" id="dialog" class="panel" aria-labelledby="dialog-title">
    <form
      ref="form"
      id="form"
      class="grid gap-5"
      novalidate
      @submit.prevent="model.register(form!)"
    >
      <div class="flex justify-between items-center">
        <h2 id="dialog-title">Register a custom SVG</h2>
        <button class="tool" type="button" id="close" aria-label="Close" @click="dialog?.close()">
          <Glyph name="close" />
        </button>
      </div>
      <label class="font-semibold">
        Icon name
        <input
          class="field mt-2"
          id="icon-name"
          required
          maxlength="40"
          placeholder="e.g. MyGitHub"
          autocomplete="off"
        />
      </label>
      <div>
        <div class="flex items-center gap-2 sm:gap-4 mb-2 font-medium text-accent max-sm:text-xs">
          <label for="source" class="mr-auto font-semibold text-ink">SVG code</label>
          <button type="button" id="sample" @click="model.useSample(form!)">Use example</button>
          <button type="button" id="upload" @click="file?.click()">Upload SVG</button>
          <input
            ref="file"
            hidden
            type="file"
            accept=".svg,image/svg+xml"
            id="file"
            @change="model.upload(file!)"
          />
        </div>
        <textarea
          class="field font-mono text-[13px]"
          id="source"
          required
          placeholder='<svg viewBox="0 0 24 24">…</svg>'
          spellcheck="false"
          rows="8"
        />
        <p class="text-muted text-xs leading-5 mt-2">
          Use paths, groups or basic shapes up to 64 KB. Set fill or stroke to
          <code>currentColor</code> to enable the color picker. Registered icons last until you
          refresh the page.
        </p>
      </div>
      <p id="error" role="alert" class="text-red-500 empty:hidden">{{ error }}</p>
      <button class="primary" type="submit">Register and preview</button>
    </form>
  </dialog>
</template>
