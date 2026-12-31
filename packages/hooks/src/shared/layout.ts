import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useInsertionEffect,
  useId,
  type CSSProperties,
} from "react";
import useMemoizedFn from "../use-memorized-fn/index.js";

// https://github.com/hangtiancheng/h
export function useResize(onResize: (rect: DOMRectReadOnly) => void) {
  const notify = useMemoizedFn(onResize);
  return useCallback(
    (node: Element | null) => {
      if (!node || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver((entries) => {
        for (const entry of entries) notify(entry.contentRect);
      });
      observer.observe(node);
      return () => observer.disconnect();
    },
    [notify],
  );
}

// https://github.com/hangtiancheng/yukino-sentry
export function useExposure(
  onVisible: (entry: IntersectionObserverEntry) => void,
  threshold = 0.5,
) {
  const notify = useMemoizedFn(onVisible);
  return useCallback(
    (node: Element | null) => {
      if (!node || typeof IntersectionObserver === "undefined") return;
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries)
            if (entry.isIntersecting && entry.intersectionRatio >= threshold)
              notify(entry);
        },
        { threshold },
      );
      observer.observe(node);
      return () => observer.disconnect();
    },
    [notify, threshold],
  );
}

// https://github.com/hangtiancheng/fe260228
// https://github.com/hangtiancheng/hangtiancheng
export function useReveal<T extends HTMLElement>(
  kind: "bars" | "panel" = "panel",
  active = true,
) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (
      !node ||
      !active ||
      !node.animate ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const animations =
      kind === "bars"
        ? Array.from(node.querySelectorAll("[data-bar]"), (el) =>
            el.animate(
              { transform: ["scaleX(0)", "scaleX(1)"] },
              { duration: 360, easing: "ease-out" },
            ),
          )
        : [
            node.animate(
              {
                opacity: [0, 1],
                transform: ["translateY(-4px)", "translateY(0)"],
              },
              { duration: 160, easing: "ease-out" },
            ),
          ];
    return () => animations.forEach((animation) => animation.cancel());
  }, [kind, active]);
  return ref;
}

// https://github.com/hangtiancheng/yukino-chat
export function useVisualViewport() {
  const [size, set] = useState({ height: 0, top: 0, bottom: 0 });
  useEffect(() => {
    const viewport = window.visualViewport;
    function measure() {
      if (viewport && viewport.scale !== 1) return;
      const height = viewport?.height ?? window.innerHeight;
      const top = viewport?.offsetTop ?? 0;
      set({
        height,
        top,
        bottom: Math.max(0, window.innerHeight - height - top),
      });
    }
    measure();
    window.addEventListener("resize", measure);
    viewport?.addEventListener("resize", measure);
    viewport?.addEventListener("scroll", measure);
    return () => {
      window.removeEventListener("resize", measure);
      viewport?.removeEventListener("resize", measure);
      viewport?.removeEventListener("scroll", measure);
    };
  }, []);
  return size;
}

// https://github.com/hangtiancheng/yukino-chat
export function useWindowedRows(
  count: number,
  rowHeight: number,
  overscan = 8,
) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [{ top, height }, set] = useState({ top: 0, height: 0 });
  useLayoutEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    const measure = () =>
      set({ top: node.scrollTop, height: node.clientHeight });
    measure();
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(measure);
    observer?.observe(node);
    node.addEventListener("scroll", measure);
    return () => {
      observer?.disconnect();
      node.removeEventListener("scroll", measure);
    };
  }, []);
  if (
    !Number.isInteger(count) ||
    count < 0 ||
    !Number.isFinite(rowHeight) ||
    rowHeight <= 0 ||
    !Number.isInteger(overscan) ||
    overscan < 0
  )
    throw new RangeError("Invalid row dimensions");
  const totalSize = count * rowHeight;
  const offset = Math.min(top, Math.max(0, totalSize - height));
  const start = Math.max(0, Math.floor(offset / rowHeight) - overscan);
  const end = Math.min(
    count,
    Math.ceil((offset + height) / rowHeight) + overscan,
  );
  const items = useMemo(
    () =>
      Array.from({ length: end - start }, (_, i) => {
        const index = start + i;
        return {
          index,
          key: index,
          size: rowHeight,
          start: index * rowHeight,
          end: (index + 1) * rowHeight,
        };
      }),
    [start, end, rowHeight],
  );
  return {
    scrollRef,
    items,
    totalSize,
    paddingTop: start * rowHeight,
    paddingBottom: (count - end) * rowHeight,
  };
}

// https://github.com/hangtiancheng/yukino-code
export function useAutoScroll(resetKey: unknown) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [atBottom, set] = useState(true);
  const scrollToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    set(true);
  }, []);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let pinned = true;
    function measure() {
      if (!el) return;
      pinned = el.scrollHeight - el.scrollTop - el.clientHeight <= 2;
      set(pinned);
    }
    scrollToBottom();
    el.addEventListener("scroll", measure);
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            if (pinned) scrollToBottom();
          });
    observer?.observe(el);
    if (contentRef.current) observer?.observe(contentRef.current);
    return () => {
      observer?.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, [resetKey, scrollToBottom]);
  return { scrollRef, contentRef, atBottom, scrollToBottom };
}

// Only use trusted style values. CSSOM handles property escaping.
// https://github.com/hangtiancheng/h
export function useStyled(tag: string, styles: CSSProperties) {
  const className =
    "y-" + tag.replace(/[^\w-]/g, "-") + "-" + useId().replace(/[^\w-]/g, "");
  useInsertionEffect(() => {
    const element = document.createElement("style");
    document.head.append(element);
    const sheet = element.sheet;
    if (sheet) {
      const rule = sheet.cssRules[
        sheet.insertRule("." + className + "{}")
      ] as CSSStyleRule;
      Object.assign(rule.style, styles);
    }
    return () => element.remove();
  }, [styles, className]);
  return { className };
}

// https://github.com/hangtiancheng/yukino-code
export function usePanel<T extends string>(initial: T) {
  const [active, select] = useState(initial);
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (
      !ref.current?.animate ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const animation = ref.current.animate(
      { opacity: [0, 1], transform: ["translateY(4px)", "translateY(0)"] },
      { duration: 160, easing: "ease-out" },
    );
    return () => animation.cancel();
  }, [active]);
  return { active, select, panel: ref };
}
