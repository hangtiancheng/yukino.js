import type { ReadonlySignal } from "@preact/signals-core";
import type { JSX as PreactJSX, Ref, VNode } from "preact";

export type Child =
  | Node
  | VNode<any>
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

type ReactiveCSS = {
  [Property in keyof PreactJSX.CSSProperties]:
    | PreactJSX.CSSProperties[Property]
    | ReadonlySignal<PreactJSX.CSSProperties[Property]>;
};
export type Style = string | ReactiveCSS | null | undefined;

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

export type DOMProps<Props, Target extends EventTarget = RefTarget<Props>> = {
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

export type ElementFor<Tag extends PropertyKey> = Tag extends keyof HTMLElementTagNameMap
  ? HTMLElementTagNameMap[Tag]
  : Tag extends keyof SVGElementTagNameMap
    ? SVGElementTagNameMap[Tag]
    : Tag extends keyof MathMLElementTagNameMap
      ? MathMLElementTagNameMap[Tag]
      : HTMLElement;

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

type Tags = IntrinsicElements;
export declare namespace JSX {
  export type CSSProperties = ReactiveCSS;
  export type TargetedEvent<
    T extends EventTarget = EventTarget,
    E extends Event = Event,
  > = PreactJSX.TargetedEvent<T, E>;
  export type EventHandler<E extends TargetedEvent> = PreactJSX.EventHandler<E>;
  export type TargetedAnimationEvent<T extends EventTarget> = PreactJSX.TargetedAnimationEvent<T>;
  export type TargetedClipboardEvent<T extends EventTarget> = PreactJSX.TargetedClipboardEvent<T>;
  export type TargetedCommandEvent<T extends EventTarget> = PreactJSX.TargetedCommandEvent<T>;
  export type TargetedCompositionEvent<T extends EventTarget> =
    PreactJSX.TargetedCompositionEvent<T>;
  export type TargetedDragEvent<T extends EventTarget> = PreactJSX.TargetedDragEvent<T>;
  export type TargetedFocusEvent<T extends EventTarget> = PreactJSX.TargetedFocusEvent<T>;
  export type TargetedInputEvent<T extends EventTarget> = PreactJSX.TargetedInputEvent<T>;
  export type TargetedKeyboardEvent<T extends EventTarget> = PreactJSX.TargetedKeyboardEvent<T>;
  export type TargetedMouseEvent<T extends EventTarget> = PreactJSX.TargetedMouseEvent<T>;
  export type TargetedPointerEvent<T extends EventTarget> = PreactJSX.TargetedPointerEvent<T>;
  export type TargetedSnapEvent<T extends EventTarget> = PreactJSX.TargetedSnapEvent<T>;
  export type TargetedSubmitEvent<T extends EventTarget> = PreactJSX.TargetedSubmitEvent<T>;
  export type TargetedTouchEvent<T extends EventTarget> = PreactJSX.TargetedTouchEvent<T>;
  export type TargetedToggleEvent<T extends EventTarget> = PreactJSX.TargetedToggleEvent<T>;
  export type TargetedTransitionEvent<T extends EventTarget> = PreactJSX.TargetedTransitionEvent<T>;
  export type TargetedUIEvent<T extends EventTarget> = PreactJSX.TargetedUIEvent<T>;
  export type TargetedWheelEvent<T extends EventTarget> = PreactJSX.TargetedWheelEvent<T>;
  export type TargetedPictureInPictureEvent<T extends EventTarget> =
    PreactJSX.TargetedPictureInPictureEvent<T>;
  export type AnimationEventHandler<T extends EventTarget> = PreactJSX.AnimationEventHandler<T>;
  export type ClipboardEventHandler<T extends EventTarget> = PreactJSX.ClipboardEventHandler<T>;
  export type CommandEventHandler<T extends EventTarget> = PreactJSX.CommandEventHandler<T>;
  export type CompositionEventHandler<T extends EventTarget> = PreactJSX.CompositionEventHandler<T>;
  export type DragEventHandler<T extends EventTarget> = PreactJSX.DragEventHandler<T>;
  export type ToggleEventHandler<T extends EventTarget> = PreactJSX.ToggleEventHandler<T>;
  export type FocusEventHandler<T extends EventTarget> = PreactJSX.FocusEventHandler<T>;
  export type GenericEventHandler<T extends EventTarget> = PreactJSX.GenericEventHandler<T>;
  export type InputEventHandler<T extends EventTarget> = PreactJSX.InputEventHandler<T>;
  export type KeyboardEventHandler<T extends EventTarget> = PreactJSX.KeyboardEventHandler<T>;
  export type MouseEventHandler<T extends EventTarget> = PreactJSX.MouseEventHandler<T>;
  export type PointerEventHandler<T extends EventTarget> = PreactJSX.PointerEventHandler<T>;
  export type SnapEventHandler<T extends EventTarget> = PreactJSX.SnapEventHandler<T>;
  export type SubmitEventHandler<T extends EventTarget> = PreactJSX.SubmitEventHandler<T>;
  export type TouchEventHandler<T extends EventTarget> = PreactJSX.TouchEventHandler<T>;
  export type TransitionEventHandler<T extends EventTarget> = PreactJSX.TransitionEventHandler<T>;
  export type UIEventHandler<T extends EventTarget> = PreactJSX.UIEventHandler<T>;
  export type WheelEventHandler<T extends EventTarget> = PreactJSX.WheelEventHandler<T>;
  export type PictureInPictureEventHandler<T extends EventTarget> =
    PreactJSX.PictureInPictureEventHandler<T>;
  export type HTMLAttributes<T extends HTMLElement = HTMLElement> = DOMProps<
    PreactJSX.HTMLAttributes<T>,
    T
  >;
  export type SVGAttributes<T extends SVGElement = SVGElement> = DOMProps<
    PreactJSX.SVGAttributes<T>,
    T
  >;
  export type MathMLAttributes<T extends MathMLElement = MathMLElement> = DOMProps<
    PreactJSX.MathMLAttributes<T>,
    T
  >;
  export type DOMAttributes<T extends EventTarget = EventTarget> = DOMProps<
    PreactJSX.DOMAttributes<T>,
    T
  >;
  export type AllHTMLAttributes<T extends HTMLElement = HTMLElement> = DOMProps<
    PreactJSX.AllHTMLAttributes<T>,
    T
  >;
  export type IntrinsicSVGElements = Pick<Tags, keyof PreactJSX.IntrinsicSVGElements>;
  export type IntrinsicMathMLElements = Pick<Tags, keyof PreactJSX.IntrinsicMathMLElements>;
  export type AriaAttributes = PreactJSX.AriaAttributes;
  export type Element = Node;
  export type ElementType = keyof Tags | Component<never>;
  export type IntrinsicElements = Tags;
  export interface ElementChildrenAttribute {
    children: object;
  }
  export interface IntrinsicAttributes {
    key?: Key;
  }
}
