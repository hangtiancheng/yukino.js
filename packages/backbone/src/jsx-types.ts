import type { ReadonlySignal } from "@preact/signals-core";
import type { JSX as PreactJSX, Ref } from "preact";

export type Child =
  | Node
  | string
  | number
  | bigint
  | boolean
  | null
  | undefined
  | readonly Child[]
  | ReadonlySignal<Child>;
export type Key = string | number;
export type Component<Props extends object = Record<never, never>> = (props: Props) => Child;

export type Style = string | PreactJSX.CSSProperties | null | undefined;

type AttributeValue = string | number | boolean;
type ReactiveAttribute<Value, Plain = Exclude<Value, PreactJSX.SignalLike<unknown>>> = [
  Extract<Plain, AttributeValue>,
] extends [never]
  ? Plain
  : Plain | ReadonlySignal<Extract<Plain, AttributeValue | null | undefined>>;
type RefTarget<Props> = Props extends { ref?: Ref<infer Target extends EventTarget> }
  ? Target
  : never;
type RuntimeProps = "children" | "dangerouslySetInnerHTML" | "jsx" | "key" | "ref" | "style";
type NativeHandlers<Target extends EventTarget> = {
  [Name in keyof GlobalEventHandlersEventMap as `on:${Name}`]?: (
    event: PreactJSX.TargetedEvent<Target, GlobalEventHandlersEventMap[Name]>,
  ) => void;
};

type DOMProps<Props, Target extends EventTarget = RefTarget<Props>> = {
  [Name in keyof Props as Name extends RuntimeProps ? never : Name]: Name extends `on${string}`
    ? Props[Name]
    : ReactiveAttribute<Props[Name]>;
} & NativeHandlers<Target> & {
    children?: Child;
    key?: Key;
    ref?: Ref<Target>;
    style?: Style | ReadonlySignal<Style>;
    [attribute: `data-${string}`]: ReactiveAttribute<AttributeValue | null | undefined>;
  };

export type IntrinsicElements = {
  [Tag in keyof PreactJSX.IntrinsicElements]: DOMProps<PreactJSX.IntrinsicElements[Tag]>;
} & {
  [tag: `${string}-${string}`]: DOMProps<PreactJSX.HTMLAttributes<HTMLElement>, HTMLElement>;
};

export type ComponentProps<T extends keyof IntrinsicElements | Component<never>> =
  T extends keyof IntrinsicElements
    ? IntrinsicElements[T]
    : T extends Component<infer P>
      ? P
      : never;
export type PropsWithChildren<P = unknown> = P & { children?: Child };
