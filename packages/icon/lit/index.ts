import { withSvg } from "@/define-icon.js";
import { createIcon as createComponent } from "./icon.js";

export { Icon } from "./icon.js";
export const createIcon = /* @__PURE__ */ withSvg(createComponent);
export type { IconData, IconNode } from "@/types.js";
export type { IconProps, IconComponentProps } from "./icon.js";
