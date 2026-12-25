import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { defineConfig, runnerImport, type Plugin } from "vite";
import { FILM } from "./src/shared/film";

const file = (name: string) => resolve(import.meta.dirname, name);

// The first screen's words are written into the HTML, so they are there before
// any code is. They are drawn once, before the build itself starts.
async function drawn(): Promise<Plugin> {
  // Styles are not needed to write the words, and cannot be read this early.
  const noStyles: Plugin = { name: "no-styles", enforce: "pre", resolveId: (id) => (id.endsWith(".css") ? "\0no-styles" : null), load: (id) => (id === "\0no-styles" ? "" : null) };
  const { module } = await runnerImport<typeof import("./src/landing/drawn")>(file("src/landing/drawn.tsx"), { configFile: false, plugins: [noStyles] });
  const fonts = module.fonts.map((href) => `<link rel="stylesheet" href="${href.replaceAll("&", "&amp;")}" media="print" onload="this.media='all'">`);
  return {
    name: "drawn",
    transformIndexHtml: { order: "post", handler: (html) => html.replace("<!--fonts-->", fonts.join("\n")).replace("<!--start-->", () => module.page()).replaceAll("%FILM%", FILM) },
  };
}

// Four pages: the landing page, the app, the other person's phone and groups.
export default defineConfig(async () => ({
  plugins: [react(), await drawn()],
  build: {
    rollupOptions: { input: ["index.html", "app.html", "phone.html", "group.html"].map(file) },
  },
}));
