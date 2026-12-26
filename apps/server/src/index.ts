import { buildServer } from "./app";
const server = buildServer(process.env.DB_FILE);
const address = await server.listen({
  port: Number(process.env.PORT ?? 3001),
  host: "127.0.0.1",
});
console.log("Сервер запущен на " + address);
for (const signal of ["SIGTERM", "SIGINT"] as const)
  process.once(signal, () => void server.close());
