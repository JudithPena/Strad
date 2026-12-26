import { useEffect, useState } from "react";
import {
  Footprints,
  Map as Atlas,
  MapPin,
  DoorOpen,
  Store,
  Compass,
} from "lucide-react";
import { useGame, asset, act, modal, set, get } from "../../store/gameStore";
import { Actions } from "../Workspace";
import { Camera } from "./Camera";
import { CombatHud } from "../combat/CombatHud";
import "./maps.css";

function RegionalMapView({ close }: { close: () => void }) {
  const v = useGame((s) => s.view)!,
    r = v.region,
    [target, choose] = useState(""),
    [pace, change] = useState(3),
    [moving, walk] = useState(false);
  const src = r.pins.find((t) => t.locationId === v.scene.locationId),
    dest = r.pins.find((t) => t.locationId === target);
  const pos = (pin: typeof src) => ({
    left: 100 * (pin?.xNorm ?? 0) + "%",
    top: 100 * (pin?.yNorm ?? 0) + "%",
  });
  async function go() {
    walk(true);
    await new Promise((resolve) => setTimeout(resolve, 620));
    await act("/travel", { locationId: target, pace });
    walk(false);
    if (!get().error) close();
  }
  return (
    <>
      <Camera width={r.widthPx} height={r.heightPx}>
        {() => (
          <>
            <img
              draggable={false}
              alt="Карта региона"
              src={
                asset(v.moduleId, r.imageAsset, v.id) +
                "&revision=" +
                r.pins.length
              }
            />
            {dest && src && (
              <svg className="road" width="100%" height="100%">
                <line
                  x1={pos(src).left}
                  y1={pos(src).top}
                  x2={pos(dest).left}
                  y2={pos(dest).top}
                  stroke="#653e28"
                  strokeWidth="3"
                  strokeDasharray="7,4"
                />
              </svg>
            )}
            {r.pins.map((t) => (
              <button
                className={"pin " + (dest === t ? "chosen" : "")}
                style={pos(t)}
                key={t.locationId}
                title={
                  t.nameRu + (t.distance ? " · " + t.distance + " миль" : "")
                }
                aria-label={t.nameRu}
                onClick={() => choose(t.locationId)}
              >
                <MapPin />
              </button>
            ))}
            {src && (
              <span className="traveller" style={pos(moving ? dest : src)}>
                <Footprints />
              </span>
            )}
          </>
        )}
      </Camera>
      {dest && (
        <div className="route row wrap">
          <strong>{dest.nameRu}</strong>
          {dest.distance ? (
            <>
              <span>
                {dest.distance} миль ·{" "}
                {Math.round((10 * dest.distance) / pace) / 10} ч.
              </span>
              <select
                aria-label="Темп"
                value={pace}
                onChange={(e) => change(Number(e.target.value))}
              >
                <option value={2}>Осторожный · скрытность</option>
                <option value={3}>Обычный · 3 мили/ч</option>
                <option value={4}>Быстрый · −5 Внимательность</option>
              </select>
              <button
                className="primary"
                disabled={moving || v.hasEncounter}
                onClick={go}
              >
                {v.hasEncounter ? "Сначала завершите встречу" : "В путь"}
              </button>
            </>
          ) : (
            <p>Вы здесь</p>
          )}
        </div>
      )}
    </>
  );
}
function LocationExplorationView() {
  const v = useGame((s) => s.view)!,
    m = v.map!,
    w = m.imageWidthPx,
    h = m.imageHeightPx,
    here = m.rooms.find((t) => t.id === v.room);
  const fog = m.rooms.map((t) =>
    t.polygon
      .map((p) =>
        [m.originX + p.x * m.cellSizePx, m.originY + p.y * m.cellSizePx].join(
          ",",
        ),
      )
      .join(" "),
  );
  const url = asset(v.moduleId, m.imageAsset, v.id) + "&revision=" + m.revision;
  return (
    <Camera
      width={w}
      height={h}
      focus={here && !m.town ? { x: here.x * w, y: here.y * h } : undefined}
      span={13 * m.cellSizePx}
    >
      {() => (
        <>
          <svg
            className="cartography"
            width="100%"
            height="100%"
            viewBox={"0 0 " + w + " " + h}
            aria-label={m.nameRu}
            data-grid={m.subGridMultiplier}
          >
            <defs>
              <clipPath id="mist">
                {fog.map((s, i) => (
                  <polygon points={s} key={i} />
                ))}
              </clipPath>
            </defs>
            <image
              href={url}
              width={w}
              height={h}
              clipPath={m.town ? undefined : "url(#mist)"}
            />
          </svg>
          {m.rooms.map((r, i) => (
            <button
              key={r.id}
              title={r.name}
              aria-label={r.name}
              style={{ left: r.x * 100 + "%", top: r.y * 100 + "%" }}
              className={"pin " + (here === r ? "chosen" : "")}
              disabled={
                v.hasEncounter ||
                here === r ||
                (!m.town && !v.exits.some((t) => t.id === r.id))
              }
              onClick={() => act("/room/" + r.id + "/enter")}
            >
              {here === r ? <Compass /> : r.shop ? <Store /> : i + 1}
            </button>
          ))}
          {here &&
            !m.town &&
            v.exits.map((d, i) => {
              const theta = (i * 2 * Math.PI) / v.exits.length;
              return (
                <button
                  key={d.id}
                  title={d.label}
                  className="pin passage"
                  aria-label={d.label}
                  disabled={v.hasEncounter}
                  style={{
                    left:
                      "calc(" +
                      here.x * 100 +
                      "% + " +
                      Math.sin(theta) * 52 +
                      "px)",
                    top:
                      "calc(" +
                      here.y * 100 +
                      "% - " +
                      Math.cos(theta) * 52 +
                      "px)",
                  }}
                  onClick={() => act("/room/" + d.id + "/enter")}
                >
                  <DoorOpen />
                  {i + 1}
                </button>
              );
            })}
        </>
      )}
    </Camera>
  );
}
export function MapStage() {
  const { view, modules } = useGame(),
    v = view!,
    [region, show] = useState(false);
  useEffect(() => {
    function press(e: KeyboardEvent) {
      const s = get();
      if (
        s.modal ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target as Element).closest("input,textarea,select")
      )
        return;
      if (e.code === "KeyM" && !v.combat) show((r) => !r);
      if (e.code === "KeyJ") modal("journal");
      if (e.code === "KeyC") modal("sheet");
      if (e.code === "KeyI") modal("inventory");
      if (e.code === "Escape") show(false);
      if (e.code === "Space" && v.pendingRoll) {
        e.preventDefault();
        document.querySelector<HTMLButtonElement>(".pending button")?.click();
      }
      if (e.code === "Tab" && !e.shiftKey) {
        e.preventDefault();
        set({ selected: (s.selected + 1) % v.party.length });
      }
    }
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [v]);
  if (v.combat) return <CombatHud key={v.combat.combatId} />;
  const m = modules.find((t) => t.id === v.moduleId)!;
  return (
    <>
      <div className="placebar row">
        <strong>{region ? "Карта региона" : v.scene.roomNameRu}</strong>
        <button className="ml-auto" onClick={() => show(!region)}>
          <Atlas />
          {region ? "Вернуться" : "Регион"}
        </button>
      </div>
      {region ? (
        <RegionalMapView close={() => show(false)} />
      ) : v.map ? (
        <LocationExplorationView key={v.map.id} />
      ) : (
        <div
          className="sceneArt"
          style={{ backgroundImage: "url(" + asset(v.moduleId, m.art) + ")" }}
        >
          <h1>{v.scene.locationNameRu}</h1>
        </div>
      )}
      {!region && <Actions />}
    </>
  );
}
