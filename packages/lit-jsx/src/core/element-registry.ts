import { htmlTagNames } from "html-tag-names";
import { unsafeStatic } from "lit/static-html.js";
import { mathmlTagNames } from "mathml-tag-names";
import { svgTagNames } from "svg-tag-names";
import { webNamespaces } from "web-namespaces";
import type { ElementRegistry } from "../types";

const htmlTags = new Set(htmlTagNames);
const svgTags = new Set(svgTagNames);
const mathmlTags = new Set(mathmlTagNames);
const tags = new Set([...htmlTags, ...svgTags, ...mathmlTags]);

export const sharedNamespaceTags = new Set([
  ...svgTagNames.filter(
    (tag) => tag !== "svg" && (htmlTags.has(tag) || mathmlTags.has(tag)),
  ),
  ...mathmlTagNames.filter((tag) => tag !== "math" && htmlTags.has(tag)),
]);

export const defaultElementRegistry: ElementRegistry = Object.assign(
  Object.create(null),
  Object.fromEntries(Array.from(tags, (tag) => [tag, unsafeStatic(tag)])),
  { default: unsafeStatic("div") },
);

export type ElementNamespace = "html" | "svg" | "mathml";

const svgHtmlIntegrationPoints = new Set(["desc", "foreignObject", "title"]);
const mathmlTextIntegrationPoints = new Set(["mi", "mn", "mo", "ms", "mtext"]);
const htmlAnnotationEncodings = new Set(["text/html", "application/xhtml+xml"]);

export function resolveNamespace(
  type: string,
  parent?: Element,
): ElementNamespace {
  if (type === "svg") return "svg";
  if (type === "math") return "mathml";
  if (parent) {
    if (
      svgTags.has(type) &&
      parent.namespaceURI === webNamespaces.svg &&
      !svgHtmlIntegrationPoints.has(parent.localName)
    ) {
      return "svg";
    }
    if (
      mathmlTags.has(type) &&
      parent.namespaceURI === webNamespaces.mathml &&
      !mathmlTextIntegrationPoints.has(parent.localName) &&
      !(
        parent.localName === "annotation-xml" &&
        htmlAnnotationEncodings.has(
          parent.getAttribute("encoding")?.toLowerCase() ?? "",
        )
      )
    ) {
      return "mathml";
    }
  }
  if (htmlTags.has(type)) return "html";
  if (svgTags.has(type)) return "svg";
  return mathmlTags.has(type) ? "mathml" : "html";
}
