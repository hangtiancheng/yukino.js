"use client";
import {
  PropsWithChildren,
  createContext,
  useMemo,
  useContext,
  // createElement,
} from "react";
import { IconProps } from "./types";
interface Config {
  size: number | string;
  color: string;
  strokeWidth: number | string;
  absoluteStrokeWidth: boolean;
  nonScalingStroke: boolean;
  className: string;
}

const IconContext = createContext<IconProps>({} /** defaultValue */);

type IconProviderProps = PropsWithChildren<Partial<Config>>;

export function IconProvider({
  children,
  size,
  color,
  strokeWidth,
  absoluteStrokeWidth,
  nonScalingStroke,
  className,
}: IconProviderProps) {
  const value = useMemo(
    () => ({
      size,
      color,
      strokeWidth,
      absoluteStrokeWidth,
      nonScalingStroke,
      className,
    }),
    [size, color, absoluteStrokeWidth, nonScalingStroke, className],
  );

  // return createElement(
  //   Context.Provider, // type: FunctionComponent<ProviderProps<Props>>
  //   { value }, // props: (Attributes & ProviderProps<Props>) | null | undefined
  //   children, // ...children: ReactNode[]
  // );

  return <IconContext.Provider value={value}>{children}</IconContext.Provider>;
}

export function useIconContext() {
  return useContext(IconContext);
}
