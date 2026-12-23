import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { defineConfig } from "vite";

// Three pages: the landing page, the send screen and the other person's phone.
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: ["index.html", "try.html", "phone.html"].map((page) => resolve(import.meta.dirname, page)),
    },
  },
});
