import type { IconName } from "../generated/names.js";
import type { IconData } from "./types.js";

export interface IconModule<Component> {
  default: Component;
  __iconData: IconData;
}

interface Hooks {
  useState<T>(initial: T): [T, (next: T) => void];
  useEffect(effect: () => void | (() => void), deps: unknown[]): void;
  useRef<T>(initial: T): { current: T };
}

export function createIconLoader<Component>(
  imports: Record<IconName, () => Promise<IconModule<Component>>>,
  { useEffect, useState, useRef }: Hooks,
) {
  function isIconName(name: string): name is IconName {
    return Object.prototype.hasOwnProperty.call(imports, name);
  }

  async function loadIcon(name: IconName): Promise<IconModule<Component>> {
    if (!isIconName(name)) throw new Error("Unknown icon: " + name);
    return imports[name]();
  }

  function useDynamicIcon(name: IconName, onLoadError?: (error: unknown) => void) {
    const [loaded, setLoaded] = useState<{ name: IconName; component: Component } | null>(null);
    // Updating an inline error handler should not restart the import.
    const onError = useRef(onLoadError);
    useEffect(() => {
      onError.current = onLoadError;
    }, [onLoadError]);
    useEffect(() => {
      let active = true;
      loadIcon(name).then(
        (module) => {
          if (active) setLoaded({ name, component: module.default });
        },
        (error) => {
          if (active) onError.current?.(error);
        },
      );
      return () => {
        active = false;
      };
    }, [name]);
    return loaded?.name === name ? loaded.component : null;
  }
  return { isIconName, loadIcon, useDynamicIcon };
}
