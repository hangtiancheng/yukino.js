"use client";

import { IconData, IconType } from "./types";
import Icon from './icon';
// @ts-ignore
import dynamicIconImports from './dynamic-icon-imports';


export interface DynamicIconModule {
  default: IconType;
  __iconData?: IconData | undefined;
}

export type IconName = keyof typeof dynamicIconImports;
