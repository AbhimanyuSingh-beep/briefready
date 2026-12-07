import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" lets the built site work on any static host or sub-path
export default defineConfig({
  base: "./",
  plugins: [react()],
  test: { environment: "node" },
});
