import type { Config } from "prettier";
export default {
  plugins: ["prettier-plugin-tailwindcss"],
  tailwindStylesheet: "./src/main.css",
} satisfies Config & { tailwindStylesheet: string };
