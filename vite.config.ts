import { defineConfig, Plugin } from "vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";

function obrManifestBasePlugin(base: string): Plugin {
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  return {
    name: "obr-manifest-base",
    closeBundle() {
      const manifestPath = path.resolve("dist", "manifest.json");
      if (!fs.existsSync(manifestPath)) return;
      const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
      const prefix = (p?: string) => {
        if (!p || p.startsWith("http://") || p.startsWith("https://")) return p;
        const clean = p.replace(/^\/+/, "");
        return `${normalizedBase}${clean}`;
      };
      manifest.icon = prefix(manifest.icon);
      if (manifest.background_url) {
        manifest.background_url = prefix(manifest.background_url);
      }
      if (manifest.action) {
        manifest.action.icon = prefix(manifest.action.icon);
        manifest.action.popover = prefix(manifest.action.popover);
      }
      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf-8");
    },
  };
}

export default defineConfig(() => {
  const base = process.env.VITE_BASE || "/";
  return {
    base,
    plugins: [react(), obrManifestBasePlugin(base)],
    build: {
      assetsInlineLimit: 0,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes("/lucide-react/")) return "icons";
          },
        },
        input: {
          light: path.resolve(__dirname, "light.html"),
          main: path.resolve(__dirname, "index.html"),
          background: path.resolve(__dirname, "background.html"),
        },
      },
    },
    server: {
      cors: true,
      headers: {
        "Access-Control-Allow-Origin": "*",
      },
    },
    preview: {
      cors: true,
      headers: {
        "Access-Control-Allow-Origin": "*",
      },
    },
  };
});
