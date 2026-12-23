import { defineConfig } from "vite";
import solid from "vite-plugin-solid";

// Bundle the Pages Function into the static preview directory. Run after the preview export.
export default defineConfig({
  plugins: [solid({ ssr: true })],
  build: {
    ssr: "src/worker.ts",
    outDir: "dist/preview",
    emptyOutDir: false,
    minify: true,
    rollupOptions: {
      external: [/^node:/],
      output: { entryFileNames: "_worker.js", inlineDynamicImports: true },
    },
  },
  ssr: {
    target: "webworker",
    noExternal: true,
    // Use Solid's server renderer instead of its browser build.
    resolve: { conditions: ["workerd", "worker", "node", "module", "production"] },
  },
});
