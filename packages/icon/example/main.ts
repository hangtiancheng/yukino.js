import "./style.css";
import { createPlayground } from "./playground";
import { renderers, type Framework } from "./renderers";

const host = document.getElementById("app")!;
const playground = createPlayground(switchPage);
let unmount: (() => void) | undefined;
let request = 0;

async function switchPage(framework: Framework) {
  const id = ++request;
  if (unmount && framework === playground.snapshot().framework) return;
  try {
    const { mount } = await renderers[framework]();
    if (id !== request) return;
    unmount?.();
    unmount = undefined;
    playground.setFramework(framework);
    // Give each runtime a fresh root, including Lit's template cache.
    const root = document.createElement("div");
    host.replaceChildren(root);
    unmount = mount(root, playground);
  } catch (error) {
    if (id !== request) return;
    if (!unmount) host.textContent = "Could not load the playground. Refresh and try again.";
    console.error(error);
  }
}

void switchPage("react");
