import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { lingui } from "@lingui/vite-plugin";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/**
 * The app waits for its language (src/main.tsx) and so is a file of its own. Naming it in the page lets the browser
 * fetch it at once, together with the first script, instead of after it.
 */
function preloadApp(): Plugin {
  return {
    name: "paper-preload-app",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler: (_html, { bundle }) => Object.values(bundle ?? {})
        .filter((file) => file.type === "chunk" && file.isDynamicEntry && file.facadeModuleId?.endsWith("/src/App.tsx"))
        .map((file) => ({ tag: "link", attrs: { rel: "modulepreload", crossorigin: true, href: `/${file.fileName}` }, injectTo: "head" as const })),
    },
  };
}

export default defineConfig({
  plugins: [react(), lingui({ macroTransform: true }), tailwindcss(), preloadApp()],
  // Otherwise the dev server also scans the HTML prototypes in design/
  optimizeDeps: { entries: ["index.html"] },
  test: { setupFiles: ["./src/lib/i18n/testSetup.ts"] },
});
