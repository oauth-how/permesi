import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import solid from "vite-plugin-solid";

export default defineConfig({
  plugins: [solid({ ssr: true }), tailwindcss()],
  build: {
    ssr: "src/server.ts",
    ssrEmitAssets: true,
    rollupOptions: {
      output: { assetFileNames: "assets/[name][extname]" },
    },
  },
  ssr: { noExternal: ["lucide-solid"] },
});
