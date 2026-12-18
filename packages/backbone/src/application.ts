import type { Child } from "./jsx-types.js";
import { runAll } from "./lifecycle.js";
import { Router } from "./router.js";
import type { RouteLocation, RouterOptions } from "./router.js";
import type { State } from "./state.js";
import { ViewFrame } from "./view-frame.js";
import { View } from "./view.js";
import type { ViewConstructor } from "./view.js";

export interface BootOptions<AppData extends object> extends RouterOptions {
  readonly root: Element | string;
  readonly window?: Window;
  readonly state?: State<AppData>;
  readonly view?: ViewConstructor<RouteLocation, AppData>;
  readonly onError?: (error: unknown) => void;
}

export interface Application<AppData extends object> {
  readonly root: ViewFrame<AppData>;
  readonly router: Router;
  readonly state: State<AppData>;
  whenReady(): Promise<void>;
  destroy(): void;
}

export function boot<AppData extends object = Record<never, never>>(
  options: BootOptions<AppData>,
): Application<AppData> {
  const { root, state, onError } = options;
  const window =
    options.window ??
    (typeof root === "string" ? globalThis.window : root.ownerDocument.defaultView);
  if (!window) throw new Error("An application requires a browser window");
  const element = typeof root === "string" ? window.document.getElementById(root) : root;
  if (!element) throw new Error(`Application root "${root}" was not found`);
  if (element.ownerDocument !== window.document)
    throw new Error("The root belongs to a different window");

  class RouteView extends View<RouteLocation, AppData> {
    protected render(): Child {
      return this.props.route?.render(this.props);
    }
  }

  const router = new Router(window, options);
  const frame = new ViewFrame<AppData>(element, {
    router,
    ...(state && { state }),
    ...(onError && { onError }),
  });
  const view = options.view ?? RouteView;
  // Silent navigation changes the router snapshot without replacing the mounted view.
  let renderedRoute: RouteLocation["route"];
  const unsubscribe = router.on("change", ({ current }) => {
    if (renderedRoute !== current.route) frame.unmount();
    renderedRoute = current.route;
    void frame.mount(view, current).catch(frame.reportError);
  });
  const destroy = () => runAll([unsubscribe, () => router.stop(), () => frame.destroy()]);
  try {
    router.start();
  } catch (error) {
    runAll([
      destroy,
      () => {
        throw error;
      },
    ]);
  }

  return { root: frame, router, state: frame.state, whenReady: () => frame.whenReady(), destroy };
}
