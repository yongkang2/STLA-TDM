import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = path.join(root, "dist");
const output = process.argv[2] || path.join(dist, "preview.html");
let html = await fs.readFile(path.join(dist, "index.html"), "utf8");
const script = html.match(/<script[^>]*src="([^"]+)"[^>]*><\/script>/);
const stylesheet = html.match(/<link[^>]*href="([^"]+\.css)"[^>]*>/);
if (!script || !stylesheet)
  throw new Error("Expected one bundled script and stylesheet.");
const javascript = await fs.readFile(path.join(dist, script[1]), "utf8");
const css = await fs.readFile(path.join(dist, stylesheet[1]), "utf8");
html = html.replace(
  script[0],
  () =>
    `<script type="module">${javascript.replaceAll("</script", "<\\/script")}</script>`,
);
html = html.replace(stylesheet[0], () => `<style>${css}</style>`);
await fs.mkdir(path.dirname(output), { recursive: true });
await fs.writeFile(output, html, "utf8");
console.log(`Standalone preview saved to ${output}`);
