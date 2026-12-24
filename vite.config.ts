import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { defineConfig } from "vite";

// Five pages: the landing page, the app, the first send screen, the other person's phone and groups.
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: ["index.html", "app.html", "try.html", "phone.html", "group.html"].map((page) => resolve(import.meta.dirname, page)),
    },
  },
});
