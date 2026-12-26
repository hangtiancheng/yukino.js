import type { Config } from "prettier";

export default {
  tailwindStylesheet: "./packages/hooks/src/main.css",
  plugins: ["prettier-plugin-tailwindcss"],
} satisfies Config;
