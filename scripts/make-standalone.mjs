// Package the existing production build as a browser-openable local HTML file.
// No local server, terminal launcher, service worker, or sign-in is required.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
let html = await readFile(path.join(dist, "index.html"), "utf8");
const scripts = [
  ...html.matchAll(/<script\b[^>]*src="([^"]+)"[^>]*><\/script>/g),
];
for (const [tag, url] of scripts) {
  if (url === "/registerSW.js") {
    html = html.replace(tag, "");
    continue;
  }
  if (!url.startsWith("/assets/")) throw new Error(`Unexpected script: ${url}`);
  const code = await readFile(path.join(dist, url.slice(1)), "utf8");
  if (/\bimport\s*\(|\bimport\.meta|\bexport\s*\{/.test(code)) {
    throw new Error(
      "Standalone packaging requires a self-contained JavaScript bundle.",
    );
  }
  // A classic inline script works on file:// origins without module CORS requests.
  // Defer execution until the document body exists.
  html = html.replace(tag, "");
  html = html.replace(
    "</body>",
    () =>
      `<script>document.addEventListener('DOMContentLoaded',function(){${code.replace(/<\/script/gi, "<\\/script")}\n});</script></body>`,
  );
}
for (const [tag, url] of [
  ...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g),
]) {
  if (!url.startsWith("/assets/"))
    throw new Error(`Unexpected stylesheet: ${url}`);
  const css = await readFile(path.join(dist, url.slice(1)), "utf8");
  html = html.replace(
    tag,
    () => `<style>${css.replace(/<\/style/gi, "<\\/style")}</style>`,
  );
}
html = html.replace(/<link\b[^>]*rel="manifest"[^>]*>/g, "");
html = html.replace(/<link\b[^>]*rel="(?:icon|apple-touch-icon)"[^>]*>/g, "");
const icon = await readFile(path.join(root, "public/icon-192.png"));
html = html.replace(
  "</head>",
  `<link rel="icon" href="data:image/png;base64,${icon.toString("base64")}"></head>`,
);
await mkdir(path.join(root, "standalone"), { recursive: true });
await writeFile(path.join(root, "standalone/GomiCal.html"), html, "utf8");
await writeFile(path.join(root, "GomiCal.html"), html, "utf8");
console.log(
  "Created GomiCal.html in the project folder — open directly with any modern browser.",
);
