import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { defineConfig } from "vite";

// Four pages: the landing page, the send screen, the other person's phone and groups.
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: ["index.html", "try.html", "phone.html", "group.html"].map((page) => resolve(import.meta.dirname, page)),
    },
  },
});
