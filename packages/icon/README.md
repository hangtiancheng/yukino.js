# @yukino.js/icon

Render the same SVG artwork in React, Preact, Vue 3, Lit, plain JavaScript, or Node.js. Use a built-in icon, turn your own SVG into a component, or share one icon definition across several applications.

**Choose the import path by the value you need.** For example, `HIcon` from `@yukino.js/icon/react` is a React component. The same name from `@yukino.js/icon` gives you SVG data, and `@yukino.js/icon/static` gives you the original file as a string.

[Installation](#installation) · [Built-in icons](#built-in-icons) · [Framework examples](#framework-examples) · [Custom icons](#custom-icons) · [Styling](#styling) · [Accessibility](#accessibility) · [Dynamic loading](#dynamic-loading) · [Server rendering](#server-rendering) · [Development](#development)

## Installation

Install the package with your preferred package manager.

```sh
npm install @yukino.js/icon
```

```sh
pnpm add @yukino.js/icon
```

For a React app, import `HIcon` from `@yukino.js/icon/react` and render `<HIcon size={32} title="Yukino" />`. For plain JavaScript, import `HIcon` and `createElement` from `@yukino.js/icon` and append `createElement(HIcon, { size: 32, title: "Yukino" })` to a DOM node.

The framework dependencies are optional peers. Install only the runtime you use. The root, vanilla, and static entries work without a UI framework.

| Import path                                                           | What you get                                                            | Runtime                                       |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------- |
| [`@yukino.js/icon/react`](#react)                                     | Components with SVG refs, context, and a separate dynamic loader        | React 16.14, 17, 18, or 19                    |
| [`@yukino.js/icon/preact`](#preact)                                   | Preact components with SVG refs, context, and a separate dynamic loader | Preact 10.5 or later in the 10.x series       |
| [`@yukino.js/icon/vue`](#vue-3)                                       | Functional components with attribute forwarding and slots               | Vue 3.3 or later in the 3.x series            |
| [`@yukino.js/icon/lit`](#lit)                                         | Functions that return Lit template results                              | `@yukino.js/lit-jsx@^0.0.5` and a browser DOM |
| [`@yukino.js/icon`](#vanilla-javascript) or `@yukino.js/icon/vanilla` | Icon data, SVG parsing, DOM helpers, and serialization                  | A DOM only for DOM operations                 |
| [`@yukino.js/icon/static`](#original-svg-files)                       | Original SVG source strings                                             | Any JavaScript environment                    |

All runtime entries ship with ES modules, CommonJS, and TypeScript declarations. React projects using TypeScript also need `@types/react` matching their React version.

## Built-in icons

| Preview                                                      | Named export | Dynamic name | Source                           |
| ------------------------------------------------------------ | ------------ | ------------ | -------------------------------- |
| <img src="./icons/h-icon.svg" width="36" height="36" alt=""> | `HIcon`      | `h-icon`     | [h-icon.svg](./icons/h-icon.svg) |
| <img src="./icons/h-mark.svg" width="36" height="36" alt=""> | `HMark`      | `h-mark`     | [h-mark.svg](./icons/h-mark.svg) |
| <img src="./icons/r-icon.svg" width="36" height="36" alt=""> | `RIcon`      | `r-icon`     | [r-icon.svg](./icons/r-icon.svg) |
| <img src="./icons/r-mark.svg" width="36" height="36" alt=""> | `RMark`      | `r-mark`     | [r-mark.svg](./icons/r-mark.svg) |

Use a named import when you know the icon at build time. A tree-shaking bundler can then omit unrelated icons, other framework adapters, and the SVG parser. Each icon also has a direct module with a default export.

```ts
import { HIcon } from "@yukino.js/icon/react";
import RMark from "@yukino.js/icon/react/icons/r-mark";
import hData from "@yukino.js/icon/icons/h-icon";
import rSource from "@yukino.js/icon/static/icons/r-mark";

export { HIcon, RMark, hData, rSource };
```

Each main entry exports `icons`, `iconNames`, and the `IconName` type. The `icons` object uses export names such as `icons.HMark`. The `iconNames` array and `IconName` union use filenames without extensions, such as `"h-mark"`. Iterating over `icons` keeps the whole collection in your bundle.

## Framework examples

The browser examples that mount into `#app` assume a page containing `<div id="app"></div>`. Run the code after the container exists. Use a bundler or an import map to resolve package imports in browser modules.

### React

A named React component renders an inline `<svg>` and forwards its ref to that element. Put the accessible name on the link when the icon is its only visible content.

```tsx
import { useRef } from "react";
import { HIcon } from "@yukino.js/icon/react";

export function HomeLink() {
  const logo = useRef<SVGSVGElement>(null);

  return (
    <a href="/" aria-label="Yukino home">
      <HIcon ref={logo} size={32} className="site-logo" />
    </a>
  );
}
```

If your framework separates server and client components, keep hooks such as `useRef` in a client component. The package marks its React entry points with `"use client"`.

### Preact

Use Preact's JSX runtime. The file-level pragma below can be omitted when your project already sets `jsxImportSource` to `"preact"`.

```tsx
/** @jsxImportSource preact */
import { render } from "preact";
import { RIcon, RMark } from "@yukino.js/icon/preact";

function RicoLogo({ dark }: { dark: boolean }) {
  const Logo = dark ? RMark : RIcon;
  return <Logo size={40} class="site-logo" role="img" title="Rico" />;
}

render(<RicoLogo dark={true} />, document.getElementById("app")!);
```

### React and Preact defaults

Use `IconProvider` to share `size`, `color`, `strokeWidth`, `absoluteStrokeWidth`, `nonScalingStroke`, or `className`. Nested providers inherit omitted values. Local props override inherited values, while class names merge and duplicate tokens are removed.

```tsx
import { HIcon, RIcon, IconProvider } from "@yukino.js/icon/react";

export function Partners() {
  return (
    <IconProvider size={28} className="partner">
      <HIcon title="Yukino" />
      <IconProvider className="featured">
        <RIcon title="Rico" size={36} />
      </IconProvider>
    </IconProvider>
  );
}
```

Here `HIcon` renders at 28 pixels. `RIcon` renders at 36 pixels and receives both `partner` and `featured`. Import the same APIs from `@yukino.js/icon/preact` in Preact. Use `useIconContext()` inside a component to read the merged provider settings.

### Vue 3

Import components directly in `<script setup>`. Vue forwards classes, styles, listeners, and other SVG attributes to the root element. The default slot appends content after the icon geometry.

```vue
<script setup lang="ts">
import { ref } from "vue";
import { RIcon, RMark } from "@yukino.js/icon/vue";

const dark = ref(false);
</script>

<template>
  <button type="button" :aria-pressed="dark" @click="dark = !dark">
    <component :is="dark ? RMark : RIcon" :size="28" class="preview" />
    Dark background
  </button>
</template>
```

Use kebab-case options such as `:stroke-width="1.5"` and `non-scaling-stroke` in templates. For a standalone image, pass `title="Rico"` or provide a `<title>` in the default slot.

### Lit

Install the JSX runtime used internally by the Lit adapter, even if you write regular JavaScript.

```sh
pnpm add @yukino.js/icon @yukino.js/lit-jsx lit
```

**Plain Lit templates.** Call an icon function with props and interpolate the result directly into `html`.

```js
import { html, render } from "lit";
import { HMark } from "@yukino.js/icon/lit";

const host = document.getElementById("app");
const home = (size) => html`<a href="/">${HMark({ size })} Home</a>`;

render(home(24), host);
```

**Lit JSX.** Use the automatic JSX transform with `jsxImportSource` set to `"@yukino.js/lit-jsx"`, or set it for one TSX file with a pragma.

```tsx
/** @jsxImportSource @yukino.js/lit-jsx */
import { render } from "lit";
import { HMark } from "@yukino.js/icon/lit";

const host = document.getElementById("app")!;
render(<HMark size={32} role="img" title="Yukino" />, host);
```

The Lit JSX runtime reads browser globals during import. In an SSR application, load `@yukino.js/icon/lit` inside a browser-only entry or a client-side lifecycle callback.

### Vanilla JavaScript

Use `createElement` when you want an actual `SVGSVGElement`. Pass SVG attributes through `attributes` and attach listeners with the DOM API.

```js
import { HIcon, createElement } from "@yukino.js/icon";

const logo = createElement(HIcon, {
  size: 32,
  title: "Yukino",
  className: "site-logo",
  attributes: { role: "img", "data-brand": "yukino" },
});

document.getElementById("app").replaceChildren(logo);
```

An optional third argument to `createElement(icon, options, document)` selects the owner document, which is useful for iframes.

#### Replace HTML placeholders

Use `createIcons` for markup that already exists. Run the script after the target elements are in the DOM.

```html
<nav id="brands">
  <a href="/"><i data-yukino="h-icon" class="logo"></i> Yukino</a>
  <a href="/rico"><i data-yukino="r-mark"></i> Rico</a>
</nav>
```

```js
import { HIcon, RMark, createIcons } from "@yukino.js/icon/vanilla";

const elements = createIcons({
  root: document.getElementById("brands"),
  icons: { HIcon, RMark },
  size: 20,
  attributes: { class: "nav-icon" },
});

console.log(elements.length); // 2
```

- `root` defaults to `document`. The search covers descendants of the supplied root.
- `nameAttr` defaults to `"data-yukino"`. Matching is case-sensitive and accepts the map key, the icon's `name`, or an alias.
- The replacement keeps the placeholder's attributes except the lookup attribute. Local attributes take precedence, and classes merge. Attach listeners to the new SVG or delegate from a parent.
- The return value is an array of inserted SVG elements. Unknown names stay untouched. Call `createIcons` again after inserting more placeholders.

## Custom icons

### Create a component from SVG

Define the component once at module scope. The factory parses the string at definition time, so repeated renders reuse the geometry.

```tsx
import { createIcon } from "@yukino.js/icon/react";

const Check = createIcon(
  "Check",
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="m5 12 4 4L19 6" />
  </svg>`,
);

export function Saved() {
  return (
    <span>
      <Check size={16} color="#15803d" />
      Saved
    </span>
  );
}
```

The React, Preact, Vue, and Lit entries all support `createIcon(name, svg)` and `createIcon(data, displayName?)`. If your build tool supports raw file imports, you can pass the string from `import source from "./check.svg?raw"`. A file URL will fail to parse.

### Share one definition across adapters

The root entry exports `defineIcon` and its alias `createIcon`. Both return `IconData`. Use that data to create framework components, render a DOM node, or serialize the same artwork in Node.js.

```ts
import { defineIcon, toSvg } from "@yukino.js/icon";
import { createIcon as createReactIcon } from "@yukino.js/icon/react";
import { createIcon as createVueIcon } from "@yukino.js/icon/vue";

const dot = defineIcon(
  "StatusDot",
  '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="currentColor"/></svg>',
);

export const ReactDot = createReactIcon(dot, "StatusDot");
export const VueDot = createVueIcon(dot, "StatusDot");
export const dotSvg = toSvg(dot, { size: 16, attributes: { color: "#15803d" } });
```

In a multi-app repository, put the `defineIcon` call in a shared module and import only the relevant factory in each app. Names passed to the SVG factory must start with an ASCII letter and may contain letters, digits, underscores, and hyphens. `StatusDot` becomes the data name `status-dot`. Custom definitions stay local to your code and do not extend the built-in dynamic registry.

### Write icon data directly

An `IconNode` is a readonly tuple of `[tag, attributes, children?]`. The optional third item is an array of nested nodes. Use SVG attribute spellings such as `"stroke-linecap"` in shared data. The React adapter converts supported names to React props.

```tsx
import type { IconData } from "@yukino.js/icon";
import { Icon } from "@yukino.js/icon/react";

const add = {
  name: "add",
  aliases: ["plus"],
  size: 24,
  nodes: [
    [
      "g",
      { "stroke-linecap": "round" },
      [
        ["path", { d: "M5 12h14" }],
        ["path", { d: "M12 5v14" }],
      ],
    ],
  ],
} as const satisfies IconData;

export function AddButton() {
  return (
    <button type="button" aria-label="Add item">
      <Icon icon={add} size={20} strokeWidth={2} />
    </button>
  );
}
```

`Icon` accepts exactly one source. Use `icon={data}` to keep the name, aliases, dimensions, and root attributes. Use `iconNode={data.nodes}` or `iconNodes={data.nodes}` when you only need the shapes. Both node props take an **array** of tuples.

`IconData.size` supplies the default coordinate system. `IconData.width` and `IconData.height` override its axes independently. Use `attributes.viewBox` for a custom origin or an explicit view box. The component's `size` controls the displayed dimensions.

### SVG input requirements

The string parser supports a subset of SVG intended for icons. It throws on invalid or unsupported input. Catch errors when accepting uploads or pasted SVG.

| Feature           | Supported behavior                                                                                                                                            |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Document          | One `<svg>` root containing at least one shape. The UTF-8 input limit is 64 KiB, with up to 512 groups and shapes and 16 levels of nesting.                   |
| Geometry          | `g`, `path`, `circle`, `ellipse`, `rect`, `line`, `polyline`, and `polygon`. Nested groups, transforms, and element order are preserved.                      |
| Dimensions        | A `viewBox` with four finite numbers and positive width and height. Without one, the runtime uses numeric or `px` dimensions and defaults missing axes to 24. |
| Paint             | Solid colors, `none`, `currentColor`, opacity, fill rules, and common stroke attributes. Use presentation attributes directly on elements.                    |
| Metadata          | Source `title` and `desc` elements, IDs, classes, roles, and selected ARIA attributes are discarded. Supply accessible text when rendering.                   |
| Unsupported input | Scripts, event attributes, inline styles, `use`, images, gradients, URL paints, document types, entity declarations, and CDATA.                               |

**Trust boundary.** Handwritten `IconData`, node tuples, and caller-supplied attributes bypass the SVG string parser. Keep them under application control. `toSvg` escapes attribute values and title text, but it does not sanitize arbitrary element names, event attributes, or URLs.

### TypeScript reference

Import types with `import type` from the entry you use. For example, a wrapper around a React icon can accept `IconProps` from `@yukino.js/icon/react` to preserve React's SVG event and style types.

| Import from                      | Types                                                               | Use                                                                                           |
| -------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Root or vanilla                  | `IconData`, `IconNode`, `IconSource`                                | Share geometry and describe the source accepted by the generic `Icon` component.              |
| Root or vanilla                  | `IconOptions`, `BuildParams`, `RenderOptions`, `CreateIconsOptions` | Type shared options, node construction, DOM or string rendering, and placeholder replacement. |
| Each framework entry             | `IconProps`, `IconComponentProps`                                   | Type a named icon's props or the generic `Icon` props with a required source.                 |
| React and Preact                 | `IconType`, `IconProviderProps`                                     | Accept an icon component as an argument or configure a provider.                              |
| React and Preact dynamic entries | `IconName`, `DynamicIconProps`, `DynamicIconModule`                 | Type a built-in name, a dynamic component, or a loaded module.                                |

## Styling

### Size and stroke options

These options work on framework icons and in the options object passed to `createElement`, `createIcons`, or `toSvg`.

| Option                  | Default             | Effect                                                                                                                                       |
| ----------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `size`                  | `24`                | Sets both displayed dimensions. Accepts a number or a CSS length such as `"1em"`.                                                            |
| `width`, `height`       | `size`              | Override the respective dimension.                                                                                                           |
| `color`                 | Icon's stroke       | Sets the root `stroke`.                                                                                                                      |
| `strokeWidth`           | Icon's stroke width | Sets the root `stroke-width`.                                                                                                                |
| `absoluteStrokeWidth`   | `false`             | Compensates for a change in rendered width using the view box width.                                                                         |
| `nonScalingStroke`      | `false`             | Applies `vector-effect="non-scaling-stroke"` recursively unless a node specifies its own value. Takes precedence over `absoluteStrokeWidth`. |
| `className`             | Empty               | Adds space-separated CSS classes. Duplicate class names are removed.                                                                         |
| `includeDefaultClasses` | `true`              | Includes the brand class and classes derived from the icon name and aliases.                                                                 |
| `title`                 | Omitted             | Inserts a `<title>` as the first SVG child.                                                                                                  |

For a 24-unit view box, a width of 48, and `strokeWidth={2}`, `absoluteStrokeWidth` writes `stroke-width="1"`. The calculation accepts a positive numeric width or a `px` value. Relative widths such as `"1em"` and `"100%"` leave the stroke width unchanged. Choose `nonScalingStroke` when the browser determines the final size.

### Fill and color

**The `color` option sets the stroke.** To tint a shape with `fill="currentColor"`, set the CSS `color` property on the SVG or a parent. The built-in logos have explicit fill colors on their paths or groups, so changing an inherited color leaves those fills intact.

```tsx
import { createIcon } from "@yukino.js/icon/react";

const Dot = createIcon("Dot", '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/></svg>');

export function Online() {
  return (
    <span>
      <Dot size="1em" style={{ color: "#15803d" }} /> Online
    </span>
  );
}
```

Parsed SVGs default to `fill="currentColor"`, `stroke="none"`, and a stroke width of 1. Handwritten nodes without paint attributes use the outline defaults of `fill="none"`, `stroke="currentColor"`, a stroke width of 2, and round caps and joins. An explicit paint attribute on a child overrides the inherited value.

### CSS classes

By default, `<HIcon className="logo" />` produces `class="yukino yukino-h-icon logo"`. Use `includeDefaultClasses={false}` to keep only explicitly supplied classes. Vue also supports its native `class` syntax.

The root entry exposes `getBrandName()` and `setBrandName("acme")`. After that call, newly rendered icons use `acme` and `acme-h-icon`. This setting is shared by consumers of the same module instance. Configure it once at startup and avoid changing it per request on a shared server.

## Accessibility

- **Decorative icons** receive `aria-hidden="true"` by default. If a visible label already describes a button, keep the icon decorative.
- **Icon-only controls** need a name on the interactive element. For example, use `<button aria-label="Add item">` around the icon.
- **Standalone images** can use `role="img"` with `title` or `aria-label`. In vanilla JavaScript, use `{ attributes: { role: "img", "aria-label": "Yukino" } }`.
- A nonempty `title`, child content, a `role`, or a defined `aria-*` attribute suppresses automatic hiding. A role alone does not supply an accessible name. An explicit `aria-hidden` value is respected.

## Dynamic loading

### React and Preact

Use `DynamicIcon` for names supplied by configuration, a CMS, or user preferences. Validate an arbitrary string with `isIconName` before rendering. The type guard narrows it to `IconName`.

```tsx
import { DynamicIcon, isIconName } from "@yukino.js/icon/react/dynamic";

export function Brand({ name, label }: { name: string; label: string }) {
  if (!isIconName(name)) return <span>{label}</span>;

  return (
    <DynamicIcon
      name={name}
      size={32}
      role="img"
      title={label}
      fallback={<span>{label}</span>}
      onLoadError={(error) => console.error("Could not load icon", name, error)}
    />
  );
}
```

The Preact equivalent uses `@yukino.js/icon/preact/dynamic` and the Preact JSX runtime. Both adapters start loading in an effect. They show `fallback` while loading and after an error, and ignore stale results when the name changes or the component unmounts. The default fallback is `null`.

For direct control, `loadIcon(name)` resolves to the icon module. Its default export is the component. The generated `dynamicIconImports` map exposes one import function per built-in name.

```ts
import { isIconName, loadIcon } from "@yukino.js/icon/react/dynamic";
import dynamicIconImports from "@yukino.js/icon/react/dynamicIconImports";

export async function resolveBrand(name: string) {
  if (!isIconName(name)) return null;
  const module = await loadIcon(name);
  return module.default;
}

export const preloadMark = () => dynamicIconImports["h-mark"]();
```

### Vue, Lit, and vanilla JavaScript

Use standard `import()` with a per-icon module. Explicit paths let the bundler discover each chunk. This example loads a Vue component only when it is rendered.

```ts
import { defineAsyncComponent } from "vue";

export const AsyncMark = defineAsyncComponent(() => import("@yukino.js/icon/vue/icons/h-mark"));
```

For Lit, `await import("@yukino.js/icon/lit/icons/h-mark")` returns a module whose default export is a template function. For vanilla JavaScript, the default export from `@yukino.js/icon/icons/h-mark` is `IconData`.

## Server rendering

Use `toSvg` to generate SVG markup in Node.js without installing a DOM implementation. The same function works in a browser for downloads and data URLs.

```js
import { HIcon, toSvg } from "@yukino.js/icon";

const svg = toSvg(HIcon, {
  size: 64,
  title: "Yukino",
  attributes: { role: "img" },
});

const favicon = "data:image/svg+xml," + encodeURIComponent(svg);
console.log(favicon);
```

A CommonJS consumer can use `const { HIcon, toSvg } = require("@yukino.js/icon")`. If you need structured output for a custom renderer, `buildIconNode(HIcon, { size: 64 })` returns the root `["svg", attributes, children]` tuple.

Static React and Vue components can render through their framework's server renderer. `DynamicIcon` renders its fallback on the server because effects run on the client. When the SVG must appear in the initial HTML, import the icon directly or resolve its module before rendering. Keep Lit JSX imports and DOM helpers in browser code.

### Original SVG files

Use `/static` when you need the original source, including its whitespace and metadata. Use `toSvg` when you need a new size, title, or set of root attributes.

```js
import { RIcon } from "@yukino.js/icon/static";
import hMark from "@yukino.js/icon/static/icons/h-mark";

console.log(RIcon.includes("<title")); // true
console.log(hMark.startsWith("<svg")); // true
```

Asset-aware bundlers can also resolve `@yukino.js/icon/icons/h-mark.svg` or `@yukino.js/icon/static/icons/h-mark.svg`. The bundler determines whether an SVG file import produces a URL or another value. The extensionless `/static/icons/h-mark` module always exports a string.

## Development

The [playground](./example/) uses Lit and `@yukino.js/lit-jsx` for its interface. Its [preview modules](./example/renderers/) load each framework dynamically, so you can compare the same icon, size, and color without losing your selection. You can also register a custom SVG, inspect its data, copy usage examples, and download the rendered SVG.

Use the Node.js version in the repository's `.node-version` and the pnpm version specified in the root `package.json`. From the repository root, run the following commands.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

The mobile playground places the preview above the galleries. Use the framework buttons to compare output and the registration dialog to try an SVG. Imports stay in memory until reload.

From `packages/icon`, use these commands to check changes. Build the workspace Lit JSX package first when running directly from a fresh checkout.

| Command                | Purpose                                                                      |
| ---------------------- | ---------------------------------------------------------------------------- |
| `pnpm generate`        | Regenerate the icon data, component modules, names, and dynamic import maps. |
| `pnpm build`           | Generate icons and build ESM, CommonJS, and TypeScript declarations.         |
| `pnpm typecheck`       | Regenerate icons and check the library sources.                              |
| `pnpm test`            | Build the package, type-check the tests, and run Vitest.                     |
| `pnpm example:build`   | Build the library, type-check the playground, and produce the Vite site.     |
| `pnpm example:preview` | Serve the built playground locally.                                          |

To add a built-in icon, put a lowercase, hyphen-separated SVG file such as `icons/status-dot.svg` in the [icons directory](./icons/). Include an explicit `viewBox` and follow the [SVG input requirements](#svg-input-requirements). Run `pnpm build` and `pnpm test`. The generator adds the `StatusDot` export and the name `"status-dot"` to each main entry. Changes made directly to `generated/` are overwritten.

## License

[MIT](https://github.com/hangtiancheng/yukino.js/blob/main/LICENSE)
