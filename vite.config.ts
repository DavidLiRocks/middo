import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { defineConfig } from "vitest/config";
export default defineConfig({
  plugins: [react(), tailwind()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "highlight", test: /highlight.js|lowlight/ },
            { name: "markdown", test: /micromark|remark-|mdast-/ },
          ],
        },
      },
    },
  },
  server: { port: 1420, strictPort: true },
  test: { environment: "jsdom", execArgv: ["--no-experimental-webstorage"] },
});
