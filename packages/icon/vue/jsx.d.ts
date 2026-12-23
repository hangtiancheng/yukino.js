import "vue/jsx-runtime";
import type { Slots, VNodeChild } from "vue";

// The automatic runtime forwards JSX children to h() as VNodes or a slots object.
declare module "vue/jsx-runtime" {
  namespace JSX {
    interface IntrinsicAttributes {
      children?: VNodeChild | Slots;
    }
  }
}

declare module "vue" {
  interface SVGAttributes {
    children?: VNodeChild;
  }
  interface HTMLAttributes {
    children?: VNodeChild;
  }
}
