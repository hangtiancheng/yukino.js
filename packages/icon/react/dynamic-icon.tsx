import { forwardRef, useEffect, useState, useRef, type ComponentType, type ReactNode } from "react";
import { createIconLoader, type IconModule } from "../shared/dynamic.js";
import type { IconProps, IconType } from "./types.js";
import dynamicIconImports, { type IconName } from "./dynamic-icon-imports.js";

export * from "./dynamic-icon-imports.js";
export type DynamicIconModule = IconModule<IconType>;
export type DynamicIconProps = Omit<IconProps, "name"> & {
  name: IconName;
  fallback?: ReactNode | ComponentType;
  onLoadError?: (error: unknown) => void;
};

const { isIconName, loadIcon, useDynamicIcon } = createIconLoader<IconType>(dynamicIconImports, {
  useEffect,
  useState,
  useRef,
});
export { isIconName, loadIcon };

export const DynamicIcon = forwardRef<SVGSVGElement, DynamicIconProps>(
  ({ name, fallback: Fallback = null, onLoadError, ...props }, ref) => {
    const LoadedIcon = useDynamicIcon(name, onLoadError);
    if (!LoadedIcon) return typeof Fallback === "function" ? <Fallback /> : Fallback;
    return <LoadedIcon {...props} ref={ref} />;
  },
);
DynamicIcon.displayName = "DynamicIcon";
export default DynamicIcon;
