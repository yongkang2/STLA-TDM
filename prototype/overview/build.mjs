import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
const repository = fileURLToPath(new URL("../../", import.meta.url));
for (const args of [
  [
    path.join(repository, "web/node_modules/vite/bin/vite.js"),
    "build",
    "--mode",
    "prototype",
    "--config",
    "prototype/overview/vite.config.mjs",
  ],
  [
    path.join(repository, "prototype/overview/export.mjs"),
    ...process.argv.slice(2),
  ],
]) {
  const result = spawnSync(process.execPath, args, {
    cwd: repository,
    stdio: "inherit",
  });
  if (result.status !== 0) process.exit(result.status || 1);
}
