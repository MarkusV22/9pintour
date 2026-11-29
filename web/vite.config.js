import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { proxy: { "/api": "http://localhost:8787" } },
  build: {
    // zweite Seite: Zeichen-Seite für den Social-Media-Agenten (Cloudflare-Browser)
    rollupOptions: { input: { main: fileURLToPath(new URL("./index.html", import.meta.url)), render: fileURLToPath(new URL("./social-render.html", import.meta.url)) } },
  },
});
