import { withSvg } from "../shared/define-icon.js";
import { createIcon as createComponent } from "./icon.js";

export * from "./context.js";
export { Icon } from "./icon.js";
export const createIcon = /* @__PURE__ */ withSvg(createComponent);
export type * from "./types.js";
export type { DynamicIconProps, DynamicIconModule } from "./dynamic-icon.js";
