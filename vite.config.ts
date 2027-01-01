import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import solid from "vite-plugin-solid";

export default defineConfig({
  plugins: [solid({ ssr: true }), tailwindcss()],
  build: {
    ssr: "src/server.ts",
    ssrEmitAssets: true,
    // The lab's font-src policy permits same-origin font files.
    assetsInlineLimit: (filePath) => filePath.endsWith(".woff2") ? false : undefined,
    rollupOptions: {
      output: { assetFileNames: "assets/[name][extname]" },
    },
  },
  ssr: { noExternal: ["lucide-solid"] },
});
