/** @jsxImportSource preact */
import { createContext, type ComponentChildren } from "preact";
import { useContext, useMemo } from "preact/hooks";
import { mergeConfig, type IconConfig } from "../shared/provider.js";

const IconContext = createContext<IconConfig>({});
export type IconProviderProps = IconConfig & { children?: ComponentChildren };

export function IconProvider({ children, ...props }: IconProviderProps) {
  const parent = useIconContext();
  const { size, color, strokeWidth, absoluteStrokeWidth, nonScalingStroke, className } = props;
  const value = useMemo(
    () =>
      mergeConfig(parent, {
        size,
        color,
        strokeWidth,
        absoluteStrokeWidth,
        nonScalingStroke,
        className,
      }),
    [parent, size, color, strokeWidth, absoluteStrokeWidth, nonScalingStroke, className],
  );
  return <IconContext.Provider value={value}>{children}</IconContext.Provider>;
}

export function useIconContext() {
  return useContext(IconContext);
}
