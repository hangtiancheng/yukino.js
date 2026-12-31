import { html } from "lit/static-html.js";
import { find, svg } from "property-information";
import { getNativeEventName } from "./event-utils";
import { unwrapTemplateResult } from "./template-result";
import type { ElementRegistry } from "../types";
import type { ElementNamespace } from "../core/element-registry";

export function parseProps(
  props: Record<string, unknown>,
  isNative: boolean,
  namespace: ElementNamespace,
) {
  const parsedProps: Record<string, unknown> = Object.create(null);

  for (const propName of Object.keys(props)) {
    const value = props[propName];
    if (isNative) {
      if (value == null) continue;
      const eventName = getNativeEventName(propName);
      if (eventName) {
        parsedProps[`@${eventName}`] = value;
        continue;
      }
      if (namespace !== "html" && !/^on/i.test(propName)) {
        const attribute =
          namespace === "svg"
            ? find(svg, propName).attribute
            : propName === "className"
              ? "class"
              : propName;
        parsedProps[attribute] = value;
        continue;
      }
      if (propName === "class") {
        parsedProps[".className"] = value;
        continue;
      }
      // An empty download attribute still triggers a download. Remove the
      // attribute entirely when a link switches back to normal navigation.
      if (propName === "download") {
        if (value !== false) parsedProps.download = value === true ? "" : value;
        continue;
      }
      if (propName.includes("-")) {
        parsedProps[propName] = value;
        continue;
      }
      if (typeof value === "boolean") {
        parsedProps[`?${propName}`] = value;
      }
    }
    parsedProps[`.${propName}`] = value;
  }

  return parsedProps;
}

export function parseChildren(
  children: unknown = [],
  overrides: ElementRegistry,
) {
  const parsedChildren: unknown[] = [];
  const value = unwrapTemplateResult(children);
  const childList = Array.isArray(value) ? value : [value];
  for (const item of childList) {
    const child = unwrapTemplateResult(item);
    if (typeof child === "boolean" || child == null) continue;
    const wrapper = overrides[typeof child];
    parsedChildren.push(
      wrapper ? (html`<${wrapper}>${child}</${wrapper}>` as never) : child,
    );
  }
  return parsedChildren;
}
