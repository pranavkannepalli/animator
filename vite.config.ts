import { execFile, execFileSync } from "node:child_process";
import react from "@vitejs/plugin-react";
import { type Plugin } from "vite";
import { defineConfig } from "vitest/config";

// The interpreter in src/ is Gleam, which app/interpreter.ts imports from the
// compiled build/ directory. This plugin keeps that directory up to date: it
// compiles once as the server or a production build starts, and again whenever
// a file in src/ changes. Vite then notices the new build/ files and reloads the
// page. A compile error appears in the terminal, and the page keeps running the
// last version that compiled.
function gleam(): Plugin {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    name: "gleam",
    buildStart() {
      if (!process.env.VITEST) {
        execFileSync("gleam", ["build"], { stdio: "inherit" });
      }
    },
    configureServer(server) {
      server.watcher.on("change", (file) => {
        if (!/[/\\]src[/\\].*\.(gleam|mjs)$/.test(file)) return;
        clearTimeout(timer);
        timer = setTimeout(() => {
          execFile("gleam", ["build"], (error, stdout, stderr) => {
            if (error) console.error(stdout + stderr);
          });
        }, 100);
      });
    },
  };
}

export default defineConfig({
  plugins: [gleam(), react()],
  // A published copy can live at any address, and it's three files that
  // upload one at a time: index.html, app.js, and animator.css.
  base: "./",
  build: {
    assetsDir: "",
    // The whole app is one file on purpose, so its size isn't worth a warning.
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        entryFileNames: "app.js",
        assetFileNames: "animator[extname]",
      },
    },
  },
  server: { port: 8000 },
  test: {
    environment: "node",
    include: ["test/app/**/*.test.{ts,tsx}", "app/**/*.test.{ts,tsx}"],
  },
});
