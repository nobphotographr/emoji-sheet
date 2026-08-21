import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "/emoji-sheet/",
  build: {
    outDir: "out",
    emptyOutDir: true,
  },
});
