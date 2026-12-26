import fastify from "fastify";
const server = fastify();
server.get("/api/v1/health", () => ({ version: "1.0.0", ok: true }));
await server.listen({
  port: Number(process.env.PORT ?? 3001),
  host: "127.0.0.1",
});
