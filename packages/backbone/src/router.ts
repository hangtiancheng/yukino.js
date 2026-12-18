import { batch, computed, signal } from "@preact/signals-core";
import type { ReadonlySignal, Signal } from "@preact/signals-core";
import { LRUCache } from "lru-cache";
import { EventEmitter } from "./event-emitter.js";
import type { Child } from "./jsx-types.js";
import { parseUrl, appendQuery } from "./url.js";
import type { ParsedUrl, QueryInput, QueryParams } from "./url.js";

export interface Route {
  readonly render: (location: RouteLocation) => Child;
  readonly title?: string | ((location: RouteLocation) => string);
}

export interface RouterOptions {
  readonly routes?: Readonly<Record<string, Route>>;
  readonly defaultPath?: string;
  readonly defaultRoute?: Route;
  readonly fallbackRoute?: Route;
  readonly hashPrefix?: string;
  readonly rewrite?: (path: string, params: QueryParams) => string;
}

export interface RouteLocation {
  readonly href: string;
  readonly hash: ParsedUrl;
  readonly query: ParsedUrl;
  readonly path: string;
  readonly params: QueryParams;
  readonly route: Route | undefined;
  get(key: string, fallback: string): string;
  get(key: string, fallback?: string): string | undefined;
}

export interface RouteChange {
  readonly previous: RouteLocation | undefined;
  readonly current: RouteLocation;
  readonly pathChanged: boolean;
  readonly routeChanged: boolean;
  readonly params: ReadonlyMap<string, ParameterChange>;
}

export interface ParameterChange {
  readonly from: string | undefined;
  readonly to: string | undefined;
}

export interface Navigation {
  readonly from: RouteLocation;
  readonly to: RouteLocation;
  defer(): void;
  resume(): void;
  cancel(): void;
}

export interface NavigateOptions {
  readonly params?: QueryInput;
  readonly replace?: boolean;
  readonly silent?: boolean;
}

interface RouterEvents {
  beforeNavigate: Navigation;
  change: RouteChange;
  beforeUnload: BeforeUnloadEvent;
}

function combineParams(query: QueryParams, hash: QueryParams): QueryParams {
  const params = { ...query, ...hash };
  Object.setPrototypeOf(params, null);
  return Object.freeze(params);
}

function describeChange(previous: RouteLocation | undefined, current: RouteLocation): RouteChange {
  const keys = new Set([...Object.keys(previous?.params ?? {}), ...Object.keys(current.params)]);
  const params = new Map<string, ParameterChange>();
  for (const key of keys) {
    const from = previous?.params[key];
    const to = current.params[key];
    if (from !== to) params.set(key, { from, to });
  }
  return {
    previous,
    current,
    pathChanged: previous?.path !== current.path,
    routeChanged: previous === undefined || previous.route !== current.route,
    params,
  };
}

export class Router extends EventEmitter<RouterEvents> {
  readonly #window: Window;
  readonly #options: RouterOptions;
  readonly #hashPrefix: string;
  readonly #initialTitle: string;
  readonly #locations = new LRUCache<string, RouteLocation>({ max: 50 });
  readonly #current: Signal<RouteLocation>;
  #lastChange: RouteChange | undefined;
  #pending: { readonly href: string } | undefined;
  #running = false;

  constructor(window: Window, options: RouterOptions = {}) {
    super();
    this.#window = window;
    this.#options = options;
    this.#hashPrefix = options.hashPrefix ?? "#";
    if (!this.#hashPrefix.startsWith("#")) throw new Error("A hash prefix must start with #");
    this.#initialTitle = window.document.title;
    this.#current = signal(this.parse());
  }

  parse(href = this.#window.location.href): RouteLocation {
    const url = new URL(href, this.#window.location.href);
    const cached = this.#locations.get(url.href);
    if (cached) return cached;

    const query = parseUrl(url.pathname + url.search);
    const hash = parseUrl(
      url.hash.startsWith(this.#hashPrefix)
        ? url.hash.slice(this.#hashPrefix.length)
        : url.hash.slice(1),
    );
    const params = combineParams(query.params, hash.params);
    const defaultPath = this.#options.defaultPath || "/";
    const requestedPath = hash.path || defaultPath;
    const path = this.#options.rewrite?.(requestedPath, params) ?? requestedPath;
    const routes = this.#options.routes;
    const matched = routes && Object.hasOwn(routes, path) ? routes[path] : undefined;
    const route =
      matched ??
      (requestedPath === defaultPath
        ? (this.#options.defaultRoute ?? this.#options.fallbackRoute)
        : (this.#options.fallbackRoute ?? this.#options.defaultRoute));
    function get(key: string, fallback: string): string;
    function get(key: string, fallback?: string): string | undefined;
    function get(key: string, fallback?: string): string | undefined {
      return params[key] ?? fallback;
    }
    const location: RouteLocation = Object.freeze({
      href: url.href,
      hash,
      query,
      path,
      params,
      route,
      get,
    });
    this.#locations.set(url.href, location);
    return location;
  }

  readonly snapshot = (): RouteLocation => this.#current.value;

  select<Value>(selector: (location: RouteLocation) => Value): ReadonlySignal<Value> {
    return computed(() => selector(this.#current.value));
  }

  readonly subscribe = (listener: () => void): (() => void) => this.on("change", listener);

  get lastChange(): RouteChange | undefined {
    return this.#lastChange;
  }

  start(): void {
    if (this.#running) return;
    this.#running = true;
    this.#window.addEventListener("hashchange", this.syncFromLocation);
    this.#window.addEventListener("popstate", this.syncFromLocation);
    this.#window.addEventListener("beforeunload", this.#beforeUnload);
    try {
      const location = this.parse();
      this.#commit(location, this.#title(location), true);
    } catch (error) {
      this.stop();
      throw error;
    }
  }

  stop(): void {
    this.#pending = undefined;
    if (!this.#running) return;
    this.#running = false;
    this.#window.removeEventListener("hashchange", this.syncFromLocation);
    this.#window.removeEventListener("popstate", this.syncFromLocation);
    this.#window.removeEventListener("beforeunload", this.#beforeUnload);
  }

  navigate(target: string | QueryInput, options: NavigateOptions = {}): void {
    const parsed = typeof target === "string" ? parseUrl(target) : undefined;
    const current = this.#current.peek();
    const path = parsed?.path || current.hash.path || this.#options.defaultPath || "/";
    const query = current.query.params;
    const defaults = parsed?.path
      ? Object.fromEntries(Object.keys(query).map((key) => [key, ""]))
      : current.params;
    const patches = typeof target === "string" ? parsed?.params : target;
    const params = { ...defaults, ...patches, ...options.params };
    for (const [key, value] of Object.entries(params)) {
      if (value == null && Object.hasOwn(query, key)) {
        Object.defineProperty(params, key, { value: "" });
      }
    }
    const url = new URL(current.href);
    url.hash = this.#hashPrefix + appendQuery(path, params);
    this.#navigate(this.parse(url.href), options, false);
  }

  readonly syncFromLocation = (): void => {
    const current = this.parse();
    if (this.#pending?.href !== current.href) this.#navigate(current, {}, true);
  };

  readonly #beforeUnload = (event: BeforeUnloadEvent): void => {
    this.emit("beforeUnload", event);
  };

  #navigate(location: RouteLocation, options: NavigateOptions, fromBrowser: boolean): void {
    const previous = this.#current.peek();
    if (previous.href === location.href) {
      this.#pending = undefined;
      this.#writeLocation(location.href, true);
      return;
    }
    const pending = { href: location.href };
    this.#pending = pending;
    let deferred = false;
    const navigation: Navigation = {
      from: previous,
      to: location,
      defer: () => {
        deferred = true;
      },
      resume: () => {
        if (this.#pending !== pending) return;
        let title: string | undefined;
        try {
          if (!options.silent) title = this.#title(location);
        } catch (error) {
          navigation.cancel();
          throw error;
        }
        if (this.#pending !== pending) return;
        this.#pending = undefined;
        this.#writeLocation(location.href, fromBrowser || !!options.replace);
        this.#commit(location, title);
      },
      cancel: () => {
        if (this.#pending !== pending) return;
        this.#pending = undefined;
        this.#writeLocation(previous.href, true);
      },
    };

    try {
      this.emit("beforeNavigate", navigation);
    } catch (error) {
      navigation.cancel();
      throw error;
    }
    if (!deferred) navigation.resume();
  }

  #writeLocation(href: string, replace: boolean): void {
    if (this.#window.location.href === href) return;
    const { history } = this.#window;
    if (replace) history.replaceState(history.state, "", href);
    else history.pushState(null, "", href);
  }

  #title(location: RouteLocation): string {
    const title = location.route?.title;
    return (typeof title === "function" ? title(location) : title) ?? this.#initialTitle;
  }

  #commit(location: RouteLocation, title: string | undefined, initial = false): void {
    if (title === undefined) {
      this.#current.value = location;
      return;
    }
    const change = describeChange(initial ? undefined : this.#current.peek(), location);
    batch(() => {
      this.#current.value = location;
      this.#lastChange = change;
      this.#window.document.title = title;
      this.emit("change", change);
    });
  }
}
