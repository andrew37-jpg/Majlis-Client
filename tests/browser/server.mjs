import { createServer } from "vite";
import vue from "@vitejs/plugin-vue";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL(".", import.meta.url));
const app = fileURLToPath(new URL("../../app", import.meta.url));
const server = await createServer({
  configFile: false,
  root,
  publicDir: fileURLToPath(new URL("../../public", import.meta.url)),
  plugins: [vue()],
  resolve: { alias: { "~": app, "#imports": root + "imports.js" } },
  server: {
    host: "127.0.0.1",
    port: Number(process.env.TEST_PORT || 3101),
    strictPort: true,
    watch: { usePolling: true, interval: 300 },
    fs: { allow: [fileURLToPath(new URL("../..", import.meta.url))] },
  },
});
await server.listen();
server.printUrls();
