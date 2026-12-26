import { createRoot } from "react-dom/client";
import { useGame, boot, set } from "./store/gameStore";
import { Launcher, Saves, Wizard } from "./features/Launcher";
import { Workspace, Dice } from "./features/Workspace";
import { Level, Sheet, Camp, Journal, Checkpoints } from "./features/Panels";
import { Settings } from "./features/settings";
import { Books } from "./features/Library";
import { MapStage } from "./features/maps/MapStage";
import { Mark } from "./ui";
import "./styles/themes.css";
const panels: Record<string, () => React.JSX.Element> = {
  saves: Saves,
  new: Wizard,
  books: Books,
  dice: Dice,
  camp: Camp,
  journal: Journal,
  sheet: () => <Sheet />,
  shop: () => <Sheet shop />,
  inventory: () => <Sheet inventory />,
  checkpoints: Checkpoints,
  level: Level,
  settings: Settings,
};
function App() {
  const { loading, view, theme, modal, busy, error } = useGame();
  const Panel = panels[modal];
  return (
    <div
      data-theme={theme || view?.theme.presetId || "sword_coast_classic"}
      aria-busy={busy}
    >
      {loading ? (
        <div className="loading">
          <Mark />
          {busy ? (
            "Открываем летопись…"
          ) : (
            <button onClick={boot}>Повторить подключение</button>
          )}
        </div>
      ) : view ? (
        <Workspace>
          <MapStage />
        </Workspace>
      ) : (
        <Launcher />
      )}
      {Panel && <Panel />}
      {error && (
        <button className="error" onClick={() => set({ error: "" })}>
          {error} ×
        </button>
      )}
      {busy && <div className="loadingBar" />}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
void boot();
