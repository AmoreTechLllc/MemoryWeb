import { defineConfig } from "@lingui/cli";
import { formatter } from "@lingui/format-po";

export default defineConfig({
  sourceLocale: "en",
  locales: ["en", "es", "fr", "pt", "ja"],
  fallbackLocales: { default: "en" },
  catalogs: [{ path: "<rootDir>/src/locales/{locale}", include: ["src"], exclude: ["**/*.d.ts", "src/lib/e2ee/wasm/**", "**/*.test.*", "**/node_modules/**"] }],
  // Line numbers would change the catalogues with every edit of the code.
  format: formatter({ lineNumbers: false }),
  orderBy: "message",
});
