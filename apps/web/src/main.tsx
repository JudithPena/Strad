import { createRoot } from "react-dom/client";
const status = await fetch("/api/v1/health")
  .then((r) => r.ok)
  .catch(() => false);
createRoot(document.getElementById("root")!).render(
  <main>
    <h1>Chronicle5e</h1>
    {status ? "Сервер доступен" : "Нет связи с сервером"}
  </main>,
);
