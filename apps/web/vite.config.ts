import { defineConfig, loadEnv } from "vite";
import tailwind from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../", import.meta.url));
export default defineConfig(({ mode }) => {
  const port = Number(
    process.env.PORT ?? loadEnv(mode, root, "PORT").PORT ?? 3001,
  );
  return {
    build: { target: "es2022" },
    plugins: [tailwind()],
    server: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
      fs: {
        deny: [
          "**/.env*",
          "**/*.{crt,pem,key,db,db-shm,db-wal}",
          "**/.git/**",
          "**/storage/**",
          "**/sources/**",
          "**/modules/**",
          "**/spec/**",
          "**/apps/server/**",
          "**/packages/compiler/**",
        ],
      },
      proxy: { "/api": "http://127.0.0.1:" + port },
    },
  };
});
