import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
const [command = "dev", ...extra] = process.argv.slice(2);
if (!["dev", "build", "generate"].includes(command))
  throw new Error("Unsupported command");
const args = [
  fileURLToPath(new URL("../node_modules/nuxt/bin/nuxt.mjs", import.meta.url)),
  command,
];

args.push(...extra);
const child = spawn(process.execPath, args, {
  cwd: resolve(fileURLToPath(new URL("..", import.meta.url))),
  stdio: "inherit",
  env: process.env,
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
child.on("error", (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
child.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
