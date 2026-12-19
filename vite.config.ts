import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Otherwise the dev server also scans the HTML prototypes in design/
  optimizeDeps: { entries: ["index.html"] },
});
