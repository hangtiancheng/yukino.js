<script setup lang="ts">
import { computed, onUnmounted, shallowRef } from "vue";
import { createIcon, HIcon, HMark, Icon, icons } from "@yukino.js/icon/vue";
import { builtinIcons, frameworkIcons, githubIcon, iconLookup, palette } from "#/library";
import { frameworks, labels, tabs, tabNames, themed, type Playground } from "#/playground";
import Glyph from "./glyph.vue";
import RegisterDialog from "./register-dialog.vue";

const { model } = defineProps<{ model: Playground }>();
const state = shallowRef(model.snapshot());
const unsubscribe = model.subscribe(() => {
  state.value = model.snapshot();
});
onUnmounted(unsubscribe);

const lookup = iconLookup(icons, createIcon);
const galleries = computed(() => [
  {
    id: "builtin",
    title: "Built-in icons",
    columns: "grid-cols-4 md:grid-cols-2",
    entries: builtinIcons,
  },
  {
    id: "custom",
    title: "Custom icons",
    columns: "grid-cols-3 sm:max-md:grid-cols-6",
    entries: state.value.custom,
  },
]);
const size = computed({
  get: () => state.value.size,
  set: model.resize,
});
const color = computed({
  get: () => themed(state.value.color, state.value.dark) ?? "#000000",
  set: model.recolor,
});
</script>

<template>
  <div data-page="vue">
    <header class="bg-panel border-b border-line">
      <div class="wrap flex items-center justify-between h-17">
        <div class="flex items-center gap-2.5 font-bold tracking-tight text-lg sm:text-xl">
          <span id="brand" class="size-9">
            <HMark v-if="state.dark" :size="36" />
            <HIcon v-else :size="36" />
          </span>
          Yukino Icons
        </div>
        <div class="flex items-center gap-3 sm:gap-5 text-sm font-medium">
          <a
            class="flex gap-2 items-center hover:text-accent"
            href="https://github.com/hangtiancheng/yukino.js/tree/main/packages/icon"
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub repository"
          >
            <Icon :icon="githubIcon.data" :size="20" />
            <span class="max-[360px]:hidden">GitHub</span>
          </a>
          <div class="h-5 w-px bg-line" />
          <button
            id="theme"
            class="tool"
            aria-label="Dark mode"
            :aria-pressed="state.dark"
            title="Toggle theme"
            @click="model.toggleTheme"
          >
            <Glyph name="theme" />
          </button>
        </div>
      </div>
    </header>
    <main class="wrap pb-12">
      <div class="page-heading">
        <h1 class="font-bold tracking-[-0.04em] text-[32px]">Icon Playground</h1>
        <div class="frameworks" role="group" aria-label="Framework">
          <button
            v-for="key in frameworks"
            :key="key"
            :data-framework="key"
            :aria-pressed="state.framework === key"
            :title="key === 'vanilla' ? 'Vanilla JS + jQuery 4' : undefined"
            @click="model.switchPage(key)"
          >
            <Icon
              :icon="frameworkIcons[key].data"
              :size="20"
              :style="{ color: frameworkIcons[key].color }"
            />
            {{ labels[key] }}
          </button>
        </div>
      </div>
      <div class="workspace">
        <aside class="panel p-3.5 sm:p-5 grid gap-5">
          <section
            v-for="gallery in galleries"
            :key="gallery.id"
            :class="{ 'border-t border-line pt-5': gallery.id === 'custom' }"
          >
            <h2>{{ gallery.title }} <span>{{ gallery.entries.length }}</span></h2>
            <div :id="gallery.id" class="gallery" :class="gallery.columns">
              <button
                v-for="entry in gallery.entries"
                :key="entry.name"
                :title="entry.name"
                :aria-pressed="state.selected === entry"
                @click="model.select(entry)"
              >
                <component
                  :is="lookup(entry)"
                  :size="40"
                  :style="{ color: themed(entry.color, state.dark) }"
                />
                <span>{{ entry.name }}</span>
              </button>
            </div>
          </section>
          <button id="register" class="primary" @click="model.open">
            <Glyph name="register" />
            Register SVG
          </button>
        </aside>
        <div class="contents md:grid min-w-0 gap-5">
          <section class="panel overflow-hidden max-md:row-start-1" id="preview">
            <div class="flex justify-between gap-3 px-4 sm:px-5 py-3 items-center">
              <div class="flex items-center gap-2 sm:gap-3 min-w-0">
                <h2 id="name" class="truncate text-lg tracking-tight">{{ state.selected.name }}</h2>
                <span class="kind" id="kind">{{
                  state.selected.builtin ? "Built-in" : "Custom"
                }}</span>
              </div>
              <div class="flex gap-2">
                <button
                  id="dots"
                  class="tool"
                  title="Toggle grid"
                  aria-label="Show grid"
                  :aria-pressed="state.grid"
                  @click="model.toggleGrid"
                >
                  <Glyph name="dots" />
                </button>
                <button
                  id="download"
                  class="tool"
                  title="Download SVG"
                  aria-label="Download SVG"
                  @click="model.download"
                >
                  <Glyph name="download" />
                </button>
              </div>
            </div>
            <div
              id="stage"
              :class="{ dotted: state.grid }"
              role="img"
              :aria-label="state.selected.name + ' · ' + state.framework"
            >
              <component
                :is="lookup(state.selected)"
                :size="size"
                :style="{ color: themed(state.color, state.dark) }"
              />
            </div>
            <div class="controls">
              <label class="size-control">
                Size
                <input
                  id="size"
                  v-model.number="size"
                  class="flex-1 min-w-18"
                  type="range"
                  min="16"
                  max="240"
                  step="4"
                  :style="{ '--progress': ((size - 16) / 224) * 100 + '%' }"
                />
                <output id="pixels" for="size">{{ size }} px</output>
              </label>
              <div class="flex gap-2 sm:gap-4 items-center">
                Color
                <div id="palette" :hidden="!state.color">
                  <button
                    v-for="value in palette"
                    :key="value"
                    :aria-label="themed(value, state.dark)"
                    :aria-pressed="value === state.color"
                    :style="{ '--swatch': themed(value, state.dark) }"
                    @click="model.recolor(value)"
                  />
                  <label :aria-pressed="!palette.includes(state.color ?? '')">
                    <input v-model="color" type="color" aria-label="Custom color" />
                  </label>
                </div>
                <span id="fixed" :hidden="!!state.color" class="text-muted font-normal"
                  >Original colors</span
                >
              </div>
              <button
                id="reset"
                class="tool"
                title="Reset size and color"
                aria-label="Reset size and color"
                @click="model.reset"
              >
                <Glyph name="reset" />
              </button>
            </div>
          </section>
          <section class="panel overflow-hidden">
            <div class="code-toolbar">
              <div class="flex gap-3 sm:gap-5" role="group" aria-label="Code samples">
                <button
                  v-for="tab in tabs"
                  :key="tab"
                  :id="tab + '-tab'"
                  :hidden="tab === 'data' && !!state.selected.builtin"
                  :data-tab="tab"
                  :aria-pressed="state.tab === tab"
                  @click="model.setTab(tab)"
                >
                  {{ tabNames[tab] }}
                </button>
              </div>
              <button
                id="copy"
                class="tool px-1.5 gap-1.5"
                aria-label="Copy code"
                @click="model.copy"
              >
                <Glyph name="copy" class="size-4" />
                <span class="max-[360px]:sr-only" aria-live="polite">{{ state.copyLabel }}</span>
              </button>
            </div>
            <pre
              class="bg-code overflow-auto text-[13px] leading-6 py-4 px-5 max-h-80"
              tabindex="0"
            ><code id="code"><span v-for="(token, i) in state.tokens" :key="i" :style="{ color: token.color }">{{ token.content }}</span></code></pre>
          </section>
        </div>
      </div>
    </main>
    <RegisterDialog :model="model" :error="state.error" />
  </div>
</template>
