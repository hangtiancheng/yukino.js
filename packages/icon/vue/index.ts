import { withSvg } from "@/shared/define-icon.js";
import { createIcon as createComponent } from "./icon.js";

export { Icon } from "@/vue/icon.js";
export const createIcon = /* @__PURE__ */ withSvg(createComponent);
export type { IconData, IconNode } from "@/shared/types.js";
export type { IconProps, IconComponentProps } from "@/vue/icon.js";
