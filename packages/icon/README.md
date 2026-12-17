# @yukino.js/icon

一份 SVG 源文件生成 React、Preact、Vue、Lit JSX、原生 JavaScript 和静态 SVG 入口。支持 ESM、CommonJS 和 TypeScript。按使用场景安装对应的可选依赖，原生和静态入口无需 UI 框架。

| 组件名 | 动态名称 | SVG 文件                       |
| ------ | -------- | ------------------------------ |
| HIcon  | `h-icon` | [h-icon.svg](icons/h-icon.svg) |
| HMark  | `h-mark` | [h-mark.svg](icons/h-mark.svg) |
| RIcon  | `r-icon` | [r-icon.svg](icons/r-icon.svg) |
| RMark  | `r-mark` | [r-mark.svg](icons/r-mark.svg) |

## 交互示例

[Icon Playground](example/) 使用 Vite 和 Tailwind CSS。在仓库根目录安装依赖后，进入 `packages/icon` 执行以下命令。首次运行需先构建 Lit JSX。

```sh
pnpm --filter @yukino.js/lit-jsx build
pnpm example
```

在同一页面切换 React、Preact、Vue、Lit JSX 和 Vanilla JS（jQuery 4），对比相同图标的实际渲染结果和用法。Vite 按需加载 [五个渲染入口](example/renderers/)，切换时卸载上一个实例并保留图标、尺寸和颜色。jQuery 只用于示例。

- 选择内置图标，查看对应框架的具名导入示例。
- [六个自定义示例](example/icons/) 包括 GitHub、React、Preact、Vue、Lit 和 Vanilla，默认选中 GitHub。点击「Register SVG」后，可以填入 GitHub 示例、粘贴源码或选择本地文件。支持 64 KB 以内的路径、分组和基本形状，使用 `currentColor` 可调色。注册结果仅在当前页面有效。
- 代码区使用 Shiki 和 Catppuccin Latte / Mocha 主题。将「icon-data.ts」中的内容保存到「Usage」示例旁的同名文件。四个 JSX 入口用 `createIcon(data)` 创建组件，Vanilla 用 `createElement(data)` 创建 SVG，再通过 jQuery 挂载到 `#app`。也可直接下载当前尺寸、颜色的 SVG。

运行 `pnpm example:build` 检查示例类型并生成 `example/dist/`，再运行 `pnpm example:preview` 预览生产构建。

## React

React 入口使用自动 JSX 运行时，支持 React 16.14、17、18 和 19。已知图标优先使用具名导入。也可通过 `import HMark from "@yukino.js/icon/react/icons/h-mark"` 直接引入单个组件。

```tsx
import { useRef } from "react";
import { HMark, Icon, IconProvider, createIcon } from "@yukino.js/icon/react";
import { RIcon as rico } from "@yukino.js/icon";

const check = [["path", { d: "m5 12 4 4L19 6" }]] as const;
const Check = createIcon({ name: "check", nodes: check });

export function Header() {
  const ref = useRef<SVGSVGElement>(null);
  return (
    <IconProvider size={32} className="brand">
      <HMark ref={ref} aria-label="hangtiancheng" />
      <Icon icon={rico} size={40} role="img" aria-label="Rico" />
      <Icon iconNodes={check} color="green" />
      <Check nonScalingStroke />
    </IconProvider>
  );
}
```

- `Icon` 接受完整 `icon` 数据或节点数组 `iconNodes`，也支持 Lucide 风格的 `iconNode`。三者只传一个。节点格式为 `[标签名, 属性, 可选子节点数组]`。
- `IconProvider` 可嵌套。组件属性优先于最近一层提供的默认值，类名合并去重。可用 `useIconContext()` 读取配置。
- `ref` 指向真实的 `SVGSVGElement`。支持原生 SVG 属性、事件、样式和子元素。

### 运行时选择图标

```tsx
import { DynamicIcon, isIconName } from "@yukino.js/icon/react/dynamic";

export function Logo({ name }: { name: string }) {
  if (!isIconName(name)) return null;
  return (
    <DynamicIcon
      name={name}
      size={28}
      aria-label="Logo"
      fallback={<span aria-hidden="true">…</span>}
      onLoadError={(error) => console.error(error)}
    />
  );
}
```

`name` 由生成的 `IconName` 联合类型约束。服务端和首次渲染显示 `fallback`，默认值为 `null`，也可传入无参数组件。挂载后按名称加载模块，切换名称或卸载时忽略旧请求。加载失败保留占位并调用 `onLoadError`。需要服务端直接输出 SVG 时使用具名组件。

`/react/dynamic` 同时导出 `iconNames`、`loadIcon(name)`、`dynamicIconImports`。单个模块的 `default` 为组件，`__iconData` 为共享数据。也可从 `@yukino.js/icon/react/dynamicIconImports` 默认导入加载函数表。

## Preact

安装 `preact` 后即可使用。组件使用 `preact/jsx-runtime` 和 `preact/hooks`，通过 Preact 自带的 `preact/compat` 转发 SVG 引用，无需安装 React 或设置别名。

```tsx
/** @jsxImportSource preact */
import { render, createRef } from "preact";
import { HMark, IconProvider } from "@yukino.js/icon/preact";
import { DynamicIcon } from "@yukino.js/icon/preact/dynamic";

const ref = createRef<SVGSVGElement>();
render(
  <IconProvider size={32}>
    <HMark ref={ref} title="H" />
    <DynamicIcon name="r-mark" title="Rico" fallback={<span>…</span>} />
  </IconProvider>,
  document.getElementById("app")!,
);
```

`/preact` 还提供 `Icon`、`createIcon` 和 `useIconContext`。支持从 `/preact/icons/h-mark` 单独导入组件，或使用 `/preact/dynamicIconImports` 获取 Preact 专用的加载函数表。

## 原生 JavaScript

```js
import { HIcon, RMark, createElement, createIcons, toSvg } from "@yukino.js/icon";

const svg = createElement(HIcon, { size: 32, attributes: { "aria-label": "H" } });
document.body.append(svg);

// 将 <i data-yukino="r-mark" class="brand"></i> 替换为 SVG
createIcons({ icons: { RMark }, root: document, size: 24 });

const markup = toSvg(HIcon, { size: 48 });
```

`/vanilla` 与根入口等价。`createIcons` 支持自定义 `nameAttr`，只处理传入的图标，保留占位元素的其他属性，返回新建的 SVG 数组。`toSvg` 可在 Node.js 运行。只传入可信的节点和属性，字符串转义不会过滤脚本或事件属性。

## Lit JSX

使用工作区的 [@yukino.js/lit-jsx](../lit-jsx)。在浏览器中加载运行时，也可以在 Lit 模板中直接调用 `HIcon({ size: 32 })` 得到模板结果。

```tsx
/** @jsxImportSource @yukino.js/lit-jsx */
import { createRoot } from "@yukino.js/lit-jsx";
import { HIcon } from "@yukino.js/icon/lit";

createRoot(document.getElementById("app")!).render(<HIcon size={32} aria-label="H" />);
```

## Vue 3

Vue 入口使用 `vue/jsx-runtime`。在使用自动 JSX 转换的 TSX 文件中可直接渲染组件。

```tsx
/** @jsxImportSource vue */
import { RMark } from "@yukino.js/icon/vue";

export const Logo = () => <RMark size={32} class="brand" title="Rico" />;
```

单文件组件也支持通过默认插槽添加 SVG 内容。

```vue
<script setup lang="ts">
import { RMark } from "@yukino.js/icon/vue";
</script>

<template>
  <RMark :size="32" class="brand" role="img">
    <title>Rico</title>
  </RMark>
</template>
```

Lit 和 Vue 也提供 `Icon` 和 `createIcon`。各框架入口均支持 `icons` 集合和 `/icons/<名称>` 单图标导入。引用整个集合会引入所有图标。

## 静态 SVG

```js
import { RIcon } from "@yukino.js/icon/static"; // 原始 SVG 字符串
import logoUrl from "@yukino.js/icon/icons/r-icon.svg"; // 由构建工具处理资源 URL
```

`/static/icons/r-icon` 默认导出原始字符串。静态文件保留源文件的标题和辅助说明，重复内联时请注意原始 ID 的唯一性。

## 尺寸、颜色和可访问性

- 默认显示尺寸为 24，`width` 和 `height` 分别覆盖 `size`，保留原始 `viewBox`。
- 内置品牌图标保留固定填色。`color` 控制描边，`strokeWidth` 控制线宽。自定义节点默认使用 `currentColor` 描边、线宽 2、无填充。
- `nonScalingStroke` 作用于嵌套图形，优先于按数值宽度换算的 `absoluteStrokeWidth`。
- React、Preact、Vue 和 Lit 的 `title` 属性会生成 SVG 的 `<title>` 子元素。
- 组件默认使用 `aria-hidden="true"`。提供 `aria-label`、`role`、`title` 或子内容时自行管理可访问性。纯图标按钮应在按钮本身提供可访问名称。

## 开发

在仓库根目录安装依赖并先构建 Lit JSX，之后在本目录执行以下命令。

```sh
pnpm --filter @yukino.js/lit-jsx build
pnpm build
pnpm typecheck
pnpm test
pnpm format:check
pnpm lint
```

将可信的 SVG 放入 `icons/`，使用小写短横线文件名和有效的 `viewBox`。例如 `arrow-up.svg` 会生成 `ArrowUp` 和 `"arrow-up"`。使用路径、形状和分组，文字请先转为路径。组件生成时移除源文件的标题与描述，避免多个实例共享标题 ID。运行 `pnpm build` 重新生成模块、名称类型和动态导入表，再由 Rolldown 打包并通过 TypeScript 输出声明。`generated/` 和 `dist/` 无需提交。
