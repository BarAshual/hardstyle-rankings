import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    outDir: "/private/tmp/hardstyle-reveal-preview-build",
    emptyOutDir: true,
    assetsInlineLimit: 1_000_000,
    cssMinify: false,
    lib: {
      entry: "reveal-preview.tsx",
      name: "HardstyleRevealPreview",
      formats: ["iife"],
      fileName: "preview",
      cssFileName: "preview",
    },
  },
});
