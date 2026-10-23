import { createServer } from "vite";
import vue from "@vitejs/plugin-vue";
import { fileURLToPath } from "node:url";
const server = await createServer({
  configFile: false,
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [vue()],
  server: { host: "127.0.0.1", port: 3102, strictPort: true },
});
await server.listen();
server.printUrls();
