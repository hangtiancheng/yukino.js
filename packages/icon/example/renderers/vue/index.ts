import { createApp } from "vue";
import type { Playground } from "#/playground";
import IconPlayground from "./icon-playground.vue";

export function mount(host: HTMLElement, model: Playground) {
  const app = createApp(IconPlayground, { model });
  app.mount(host);
  return () => app.unmount();
}
