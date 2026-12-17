# @yukino.js/icon

同一份 SVG 数据可用于 React、Preact、Vue、Lit 和原生 JavaScript。安装 `@yukino.js/icon` 后，按使用场景选择入口。

| 入口                          | 返回值与用途                                              |
| ----------------------------- | --------------------------------------------------------- |
| `@yukino.js/icon`、`/vanilla` | 图标数据、DOM 操作和 SVG 字符串，无需 UI 框架             |
| `/react`、`/preact`           | 转发 SVG ref 的组件、`IconProvider` 和自定义图标工厂      |
| `/vue`                        | Vue 3 函数组件，支持透传属性、事件和默认插槽              |
| `/lit`                        | 通过 `@yukino.js/lit-jsx` 生成的 Lit 模板，使用浏览器 DOM |
| `/static`                     | 原始 SVG 字符串，保留源文件内容                           |

## 组件

```tsx
import { HIcon, IconProvider } from "@yukino.js/icon/react";

export function Logo() {
  return (
    <IconProvider size={32}>
      <HIcon title="Yukino" />
    </IconProvider>
  );
}
```

在 Preact 中将入口改成 `@yukino.js/icon/preact`，并使用 Preact 的 JSX 运行时。单个图标还可通过 `import HIcon from "@yukino.js/icon/react/icons/h-icon"` 引入。按名称异步加载时，React 和 Preact 分别提供 `/react/dynamic` 和 `/preact/dynamic`。

```tsx
import { DynamicIcon } from "@yukino.js/icon/react/dynamic";

export const Mark = () => <DynamicIcon name="h-mark" fallback={<span>…</span>} />;
```

```vue
<script setup lang="ts">
import { HIcon } from "@yukino.js/icon/vue";
</script>

<template>
  <HIcon :size="32" title="Yukino" />
</template>
```

Lit 用户安装 `lit` 和 `@yukino.js/lit-jsx`。在 TSX 文件中可使用 JSX，也可在普通 JavaScript 中将 `HIcon({ size: 32 })` 传给 Lit 的 `render`。

```tsx
/** @jsxImportSource @yukino.js/lit-jsx */
import { render } from "lit";
import { HIcon } from "@yukino.js/icon/lit";

render(<HIcon size={32} title="Yukino" />, document.querySelector("#app")!);
```

## 原生 JavaScript

```js
import { HIcon, createElement, createIcons, toSvg } from "@yukino.js/icon";

const svg = createElement(HIcon, { size: 32, title: "Yukino" });
document.querySelector("#app").replaceChildren(svg);

// 替换 <i data-yukino="h-icon"></i>
createIcons({ icons: { HIcon } });

// 在 Node.js 中也可生成字符串
const markup = toSvg(HIcon, { size: 32 });
```

## 自定义图标

```ts
import { defineIcon } from "@yukino.js/icon";
import { createIcon } from "@yukino.js/icon/react";

const source = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>';
const data = defineIcon("Dot", source);
export const Dot = createIcon(data);
```

- 四个组件入口都支持 `createIcon("Dot", source)`。原生入口的 `createIcon` 是 `defineIcon` 的别名，返回可复用的 `IconData`。
- SVG 字符串最多 64 KB，支持分组、路径和基本图形。解析器会忽略原始标题与描述，并拒绝脚本、事件属性、外部引用及不支持的元素。手写 `IconData` 和透传属性应来自可信代码。
- `size` 默认为 24，`width` 和 `height` 可分别覆盖尺寸。`color` 设置描边，使用 `currentColor` 的填充图标可通过 CSS 的 `color` 调色。固定色路径会保留原色。
- 装饰图标默认带有 `aria-hidden="true"`。需要朗读时可传入 `title` 或 `aria-label`。原生入口使用 `attributes: { "aria-label": "Yukino" }`。

## 本地开发

在仓库根目录安装依赖，并先运行 `pnpm --filter @yukino.js/lit-jsx build`。在 `packages/icon` 目录下运行以下命令。

```sh
pnpm test
pnpm example
pnpm example:build
```

`example/app.tsx` 使用 Lit JSX 和 Lit 渲染页面。`example/renderers/` 下的模块通过动态导入接管预览图标，切换框架时保留图标、参数、表单和代码选项卡。新增内置图标时，将含有 `viewBox` 的 SVG 放入 `icons/`，使用短横线分隔的小写文件名，运行 `pnpm build`。
