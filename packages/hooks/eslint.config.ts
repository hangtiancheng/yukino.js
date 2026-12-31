import js from "@eslint/js";
import ts from "typescript-eslint";
import hooks from "eslint-plugin-react-hooks";
import { defineConfig } from "eslint/config";
export default defineConfig(
  {
    ignores: ["dist/**", "dist-vite/**", "storybook-static/**", "coverage/**"],
  },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [js.configs.recommended, ts.configs.recommended],
    plugins: hooks.configs.flat.recommended.plugins,
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
  },
  { files: ["*.js"], extends: [js.configs.recommended] },
);
