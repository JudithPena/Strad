import { useEffect, useRef, useState } from "react";
import {
  type SpellTemplate,
  type CombatantState as Unit,
  conditions,
} from "@chronicle/shared";
import {
  type Point,
  type Grid,
  at,
  area,
  targetLimit,
  withZones,
  cubeOrigin,
  arena,
  current,
  key,
  units,
  path,
  step,
  gap,
  within,
  cover,
  directions,
  distance,
} from "@chronicle/engine";
import { useGame, asset, set } from "../../store/gameStore";
import { Camera } from "../maps/Camera";
import { type Mode, send } from "./CombatHud";

const cell = 52;
type Ctx = CanvasRenderingContext2D;
function disc(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  fill: string | CanvasGradient,
  stroke?: string,
) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }
}
function outdoor(ctx: Ctx, g: Grid, kind = "road") {
  const w = g.gridCols * cell,
    h = g.gridRows * cell;
  const ground = ctx.createLinearGradient(0, 0, w, h);
  ground.addColorStop(0, "#182e2c");
  ground.addColorStop(0.5, "#526243");
  ground.addColorStop(1, "#1e3835");
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, w, h);
  for (let i = 6; i >= 0; i--) {
    ctx.beginPath();
    ctx.moveTo(-80, h * 0.26);
    ctx.bezierCurveTo(w * 0.45, h * 0.55, w * 0.57, h * 0.36, w + 50, h * 0.7);
    ctx.lineWidth = 145 + i * 15;
    ctx.strokeStyle = i ? "#97815b27" : "#93734e";
    ctx.stroke();
  }
  for (const offset of [-33, 33]) {
    ctx.beginPath();
    ctx.moveTo(-80, h * 0.26 + offset);
    ctx.bezierCurveTo(
      w * 0.45,
      h * 0.55 + offset,
      w * 0.57,
      h * 0.36 + offset,
      w + 50,
      h * 0.7 + offset,
    );
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#50331e47";
    ctx.stroke();
  }
  for (let i = 1; i < 12500; i++) {
    const x = Math.abs(Math.sin(55 * i) * 7543) % w,
      y = Math.abs(Math.cos(137 * i) * 2751) % h;
    ctx.fillStyle = i % 2 ? "#ffe4a017" : "#170f1025";
    ctx.fillRect(x, y, 2 + (i % 7), 1 + (i % 3));
  }
  for (let i = 0; i < 125; i++) {
    const x = (i * 293) % w,
      y = i % 2 ? h - ((i * 107) % 137) : (i * 113) % 142;
    for (let j = 0; j < 9; j++)
      disc(
        ctx,
        x + Math.cos(j) * 32,
        y + Math.sin(j) * 32,
        30 - j * 1.6,
        ["#142725bf", "#2c4637b8", "#455c3c85"][j % 3]!,
      );
  }
  if (kind === "street" || kind === "cave") {
    ctx.fillStyle = kind === "street" ? "#807465" : "#423c36";
    ctx.fillRect(0, 0, w, h);
    for (let n = 0; n < 700; n++) {
      const x = (n * 29) % w,
        y = Math.floor((n * 29) / w) * 31;
      ctx.fillStyle = n % 2 ? "#f5ce8a13" : "#1e180e25";
      ctx.fillRect(x, y, 27, 29);
    }
  } else if (kind === "tower") {
    disc(ctx, 4.5 * cell, 4.5 * cell, 2.6 * cell, "#776955", "#a5a293");
    ctx.fillStyle = "#964d33";
    ctx.fillRect(13 * cell, 0, 4 * cell, 4 * cell);
  } else {
    for (const y of [4.2, 10.5]) {
      ctx.fillStyle = "#34251b";
      ctx.beginPath();
      ctx.ellipse(10 * cell, y * cell, 40, 16, 0.22, 0, Math.PI * 2);
      ctx.fill();
      disc(ctx, 10 * cell + 38, y * cell + 13, 11, "#38251c");
    }
  }
  for (const [k, flags] of Object.entries(g.terrainCells)) {
    const [a, b] = k.split(",").map(Number) as [number, number],
      x = a * cell,
      y = b * cell;
    if (flags.includes("wall")) {
      ctx.fillStyle = "#35231a";
      ctx.fillRect(x, y, cell, cell);
      for (let j = 0; j < 6; j++) {
        ctx.fillStyle = j % 2 ? "#815437" : "#b78954";
        ctx.fillRect(x + 4, y + 2 + 8 * j, 44, 6);
      }
    } else if (flags.includes("half_cover")) {
      disc(ctx, x + 28, y + 29, 21, "#282621");
      disc(ctx, x + 22, y + 22, 19, "#777568", "#aaa38c");
    } else
      for (let j = 0; j < 6; j++)
        disc(
          ctx,
          x + 22 + Math.cos(j) * 14,
          y + 24 + Math.sin(j) * 14,
          12,
          "#3f5732",
          "#677843",
        );
  }
}
// Explore the movement budget once per actor turn. Hovered paths use the engine's A*.
function reachable(
  g: Grid,
  u: Unit,
  all: Unit[],
  nimble: boolean,
  multiplier: number,
) {
  const q = [{ p: at(u), cost: 0 }],
    best = new Map<string, number>([[key(at(u)), 0]]);
  for (const { p, cost } of q) {
    for (const d of directions) {
      const t = { x: p.x + d.x, y: p.y + d.y },
        k = key(t);
      const n = cost + step(p, t, g, u, all, false, nimble) * multiplier;
      if (
        n > u.remainingMovementFt + (u.hasUsedAction ? 0 : u.speedFt) ||
        n >= (best.get(k) ?? Infinity)
      )
        continue;
      best.set(k, n);
      q.push({ p: t, cost: n });
    }
  }
  return best;
}
const center = (p: Point) => ({ x: p.x + 0.5, y: p.y + 0.5 });
function token(
  ctx: Ctx,
  t: Unit,
  active: boolean,
  marked: boolean,
  portrait?: HTMLImageElement,
) {
  const n = t.footprintCells,
    x = (t.gridX + n / 2) * cell,
    y = (t.gridY + n / 2) * cell,
    r = cell * n * 0.415;
  const team =
    t.faction === "party"
      ? "#7fdab5"
      : t.faction === "enemy"
        ? "#fa8976"
        : "#82b4ff";
  ctx.save();
  if (!t.currentHp) ctx.globalAlpha = 0.48;
  ctx.shadowColor = "#06080d";
  ctx.shadowBlur = 9;
  if (active || marked) disc(ctx, x, y, r + 4, marked ? "white" : "#ffcf72");
  const bg = ctx.createRadialGradient(x - 6, y - 6, 0, x, y, r);
  bg.addColorStop(0, t.faction === "party" ? "#467366" : "#803e3a");
  bg.addColorStop(1, "#12161e");
  disc(ctx, x, y, r, bg, team);
  ctx.shadowBlur = 0;
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff2d6";
  ctx.font = "bold " + Math.round(r * 0.94) + "px Alegreya,serif";
  if (t.currentHp && portrait) {
    const w = portrait.naturalWidth,
      h = portrait.naturalHeight,
      d = Math.min(w, h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r - 1.5, 0, 2 * Math.PI);
    ctx.clip();
    ctx.drawImage(
      portrait,
      (w - d) / 2,
      (h - d) / 3,
      d,
      d,
      x - r,
      y - r,
      r * 2,
      r * 2,
    );
    ctx.restore();
  } else ctx.fillText(t.currentHp ? t.nameRu.slice(0, 2) : "×", x, y + 6);
  ctx.fillStyle = "#110e10";
  ctx.fillRect(x - r, y + r - 4, r * 2, 7);
  ctx.fillStyle = team;
  ctx.fillRect(x - r + 1, y + r - 3, ((r * 2 - 2) * t.currentHp) / t.maxHp, 5);
  if (t.conditions.length) {
    disc(ctx, x + r * 0.7, y - r * 0.7, 9, "#473362", "#eeccfa");
    ctx.fillStyle = "#fff";
    ctx.font = "13px Manrope";
    ctx.fillText(String(t.conditions.length), x + r * 0.7, y - r * 0.7 + 4);
  }
  ctx.restore();
}
type Props = {
  mode: Mode;
  spell?: SpellTemplate;
  slot?: number;
  item?: string;
  sourceId?: string;
  grid: number;
  nonLethal: boolean;
  power: boolean;
  marked: string;
};
export function TacticalCanvasViewport({
  mode,
  spell,
  slot,
  item,
  sourceId,
  grid,
  nonLethal,
  power,
  marked,
}: Props) {
  const v = useGame((s) => s.view)!,
    b = v.combat!,
    u = current(b),
    all = units(b),
    m = v.map?.id === b.battlemapId ? v.map : undefined,
    g = withZones(m ?? arena(v.arenaStyle), b.activeZones);
  const [portraits, paint] = useState<Record<string, HTMLImageElement>>({});
  const files = [...new Set(Object.values(v.tokenArt))].sort().join(",");
  useEffect(() => {
    if (!files) return;
    let cancelled = false;
    for (const file of files.split(",")) {
      if (portraits[file]) continue;
      const image = new Image();
      image.onload = () => {
        if (!cancelled) paint((old) => ({ ...old, [file]: image }));
      };
      image.src = asset(v.moduleId, file);
    }
    return () => {
      cancelled = true;
    };
  }, [files, v.moduleId]);
  const [selected, targets] = useState<string[]>([]);
  const max = spell && !spell.aoe ? targetLimit(spell, slot ?? spell.level) : 1;
  useEffect(() => targets([]), [b, spell, slot, mode]);
  const [hover, point] = useState<Point>(),
    [img, load] = useState<HTMLImageElement>(),
    board = useRef<HTMLCanvasElement>(null),
    ground = useRef<HTMLCanvasElement>(null);
  const nimble =
      v.party.find((h) => h.id === u.sourceId)?.raceId === "halfling",
    multiplier = u.conditions.some((c) => c.id === "prone") ? 2 : 1;
  const w = g.gridCols * cell,
    h = g.gridRows * cell;
  const visible = new Set(b.visibleCells),
    explored = new Set(b.exploredCells);
  const target = (p: Point) =>
    all.find(
      (t) =>
        p.x >= t.gridX &&
        p.x < t.gridX + t.footprintCells &&
        p.y >= t.gridY &&
        p.y < t.gridY + t.footprintCells,
    );
  const hovered = hover && target(hover);
  const route = (p: Point) =>
    path(
      g,
      u,
      p,
      all,
      nimble,
      Math.min(140, u.remainingMovementFt + u.speedFt) / multiplier,
    );
  const trail = hover && mode === "move" && !hovered ? route(hover) : undefined;
  const origin = (p: Point) =>
    spell?.rangeFeet === "self"
      ? spell.aoe?.shape === "cube"
        ? cubeOrigin(at(u), angle(p), spell.aoe.sizeFeet)
        : at(u)
      : p;
  const angle = (p: Point) =>
    (Math.atan2(p.y - u.gridY, p.x - u.gridX) * 180) / Math.PI;
  const previous = useRef<Unit[]>([]);
  const [flashes, flash] = useState<{ x: number; y: number; text: string }[]>(
    [],
  );
  const src = m
    ? asset(v.moduleId, m.imageAsset, v.id) + "&revision=" + m.revision
    : "";
  useEffect(() => {
    if (!src) return;
    const image = new Image();
    image.onload = () => load(image);
    image.src = src;
    return () => {
      image.onload = null;
    };
  }, [src]);
  useEffect(() => {
    const diff = all.flatMap((t) => {
      const before = previous.current.find(
        (o) => o.combatantId === t.combatantId,
      );
      if (!before || before.currentHp === t.currentHp) return [];
      const n = t.currentHp - before.currentHp;
      return [{ ...at(t), text: (n > 0 ? "+" : "") + n }];
    });
    previous.current = all;
    flash(diff);
    const id = setTimeout(() => flash([]), 1000);
    return () => clearTimeout(id);
  }, [b]);
  useEffect(() => {
    const ctx = ground.current!.getContext("2d")!;
    ctx.clearRect(0, 0, w, h);
    if (!m) outdoor(ctx, g, v.arenaStyle);
    else if (img)
      ctx.drawImage(
        img,
        m.originX,
        m.originY,
        g.gridCols * m.cellSizePx,
        g.gridRows * m.cellSizePx,
        0,
        0,
        w,
        h,
      );
    const reach =
      mode === "move" ? reachable(g, u, all, nimble, multiplier) : undefined;
    for (let y = 0; y < g.gridRows; y++)
      for (let x = 0; x < g.gridCols; x++) {
        const k = key({ x, y }),
          px = x * cell,
          py = y * cell;
        if (!visible.has(k)) {
          ctx.fillStyle = explored.has(k) ? "#343a43a3" : "#080b10f5";
          ctx.fillRect(px, py, cell, cell);
          continue;
        }
        const surface = g.terrainCells[k];
        if (m && surface?.length) {
          ctx.fillStyle = surface.includes("pit")
            ? "#0c0c0cb0"
            : surface.some((t) => t.startsWith("water"))
              ? "#2e82ad45"
              : surface.includes("hazard")
                ? "#d4414045"
                : "#c47f2a3b";
          ctx.fillRect(px, py, cell, cell);
        }
        const n = reach?.get(k);
        if (n !== undefined && n && !target({ x, y })) {
          ctx.fillStyle =
            n <= u.remainingMovementFt ? "#68b3fa44" : "#f2c95624";
          ctx.fillRect(px, py, cell, cell);
        }
        if (v.scene.lighting === "darkness") {
          ctx.fillStyle =
            distance(at(u), { x, y }) > 20 ? "#3040695c" : "#ffe38e22";
          ctx.fillRect(px, py, cell, cell);
        }
        ctx.strokeStyle = "rgba(255,246,220," + grid + ")";
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
      }
    for (const z of b.activeZones) {
      ctx.fillStyle = "#bb80ff62";
      for (const p of area(
        { x: z.originX, y: z.originY },
        z.shape,
        z.radiusFt,
        z.directionDeg,
      ))
        if (visible.has(key(p)))
          ctx.fillRect(p.x * cell, p.y * cell, cell, cell);
    }
  }, [b, mode, grid, img]);
  useEffect(() => {
    const ctx = board.current!.getContext("2d")!;
    ctx.clearRect(0, 0, w, h);
    const inside = new Set<string>();
    if (spell?.aoe && hover) {
      ctx.fillStyle = "#ffd47d77";
      const a = spell.aoe;
      for (const p of area(
        origin(hover),
        a.shape,
        a.sizeFeet,
        angle(hover),
        a.widthFeet,
      )) {
        if (!within(p, g)) continue;
        inside.add(key(p));
        ctx.fillRect(p.x * cell, p.y * cell, cell, cell);
      }
    }
    if (trail) {
      let prev = at(u);
      for (const p of trail.path) {
        ctx.beginPath();
        ctx.moveTo(center(prev).x * cell, center(prev).y * cell);
        ctx.lineTo(center(p).x * cell, center(p).y * cell);
        ctx.lineWidth = 5;
        ctx.strokeStyle =
          trail.cost * multiplier > u.remainingMovementFt
            ? "#ffd35f"
            : "#8edaff";
        ctx.stroke();
        const near = (t: Unit, q: Point) =>
          gap(t, { ...u, gridX: q.x, gridY: q.y }) <= 5;
        if (
          !u.isDisengaging &&
          all.some(
            (t) =>
              t.currentHp &&
              !t.hasUsedReaction &&
              !t.isSurprised &&
              t.faction !== u.faction &&
              near(t, prev) &&
              cover(at(t), prev, g) !== Infinity &&
              !near(t, p),
          )
        ) {
          ctx.fillStyle = "#ff4839";
          ctx.font = "bold 36px serif";
          ctx.fillText("⚔", prev.x * cell + 6, prev.y * cell + 19);
        }
        prev = p;
      }
    }
    if (hover) {
      ctx.strokeStyle = "#ffe4a4";
      ctx.lineWidth = 3;
      ctx.strokeRect(
        hover.x * cell + 1,
        hover.y * cell + 1,
        cell - 2,
        cell - 2,
      );
    }
    for (const t of all)
      token(
        ctx,
        t,
        u === t,
        selected.includes(t.combatantId) ||
          t === hovered ||
          marked === t.combatantId ||
          inside.has(key(at(t))),
        portraits[v.tokenArt[t.combatantId] ?? ""],
      );
  }, [b, hover, mode, marked, spell, selected, portraits]);
  function choose(p: Point, multi: boolean) {
    if (!within(p, g) || b.pendingReaction || v.pendingRoll) return;
    const t = target(p);
    if (mode === "move") {
      const a = route(p);
      if (!a?.path.length || a.cost * multiplier > u.remainingMovementFt)
        return set({
          error: t
            ? "Для атаки выберите «Атака»"
            : "Путь недоступен. Проверьте запас движения.",
        });
      return send({ type: "move", path: a.path });
    }
    if (mode === "cast_spell" && spell) {
      if (slot === undefined) return set({ error: "Нет подходящей ячейки" });
      if (max > 1 && multi && t) {
        const id = t.combatantId;
        targets(
          selected.includes(id)
            ? selected.filter((v) => v !== id)
            : [...selected.slice(0, max - 1), id],
        );
        return;
      }
      const teleport = spell.nameRu === "Туманный шаг";
      if (!spell.aoe && !teleport && !t && spell.rangeFeet !== "self")
        return set({ error: "Выберите цель" });
      return send({
        type: "cast_spell",
        sourceId,
        spellId: spell.id,
        slotLevel: slot,
        targetPoint: teleport ? p : spell.aoe ? origin(p) : undefined,
        directionDeg: angle(p),
        targetIds: t
          ? [...new Set([...selected, t.combatantId])].slice(-max)
          : [],
      });
    }
    if (!t) return set({ error: "Выберите цель" });
    const targetCombatantId = t.combatantId;
    if (mode === "attack")
      return send({
        type: "attack",
        targetCombatantId,
        weaponOrActionId: power ? "power" : "main",
        nonLethal,
      });
    if (mode === "push" || mode === "shove")
      return send({
        type: "shove",
        mode: mode === "push" ? "push" : "prone",
        targetCombatantId,
      });
    if (mode === "use_item" && item)
      return send({ type: mode, itemInstanceId: item, targetCombatantId });
    if (mode === "help" || mode === "grapple")
      return send({ type: mode, targetCombatantId });
  }
  const position = (
    e:
      | React.PointerEvent<HTMLCanvasElement>
      | React.MouseEvent<HTMLCanvasElement>,
  ) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.floor(((e.clientX - r.x) * g.gridCols) / r.width),
      y: Math.floor(((e.clientY - r.y) * g.gridRows) / r.height),
    };
  };
  const bonus = hover ? cover(at(u), hover, g, all) : 0;
  const mid = (list: number[]) =>
    0.5 * (Math.min(...list) + Math.max(...list) + 1) * cell;
  const visibleUnits = all.filter((t) => t.currentHp > 0);
  const span = Math.max(13, ...visibleUnits.map((t) => gap(t, u) / 5 + 5));
  return (
    <>
      <Camera
        width={w}
        height={h}
        focus={{
          x: mid(visibleUnits.map((t) => t.gridX)),
          y: mid(visibleUnits.map((t) => t.gridY)),
        }}
        span={span * cell}
      >
        {() => (
          <>
            <canvas
              ref={ground}
              width={w}
              height={h}
              data-ready={!!img || !src}
              data-grid={m?.subGridMultiplier ?? 1}
            />
            <canvas
              ref={board}
              width={w}
              height={h}
              aria-label="Поле боя"
              data-area={spell?.aoe && hover ? spell.aoe.shape : undefined}
              onPointerMove={(e) => point(position(e))}
              onPointerLeave={() => point(undefined)}
              onClick={(e) => choose(position(e), e.shiftKey)}
            />
            {flashes.map((p, i) => (
              <b
                key={i}
                className="float"
                style={{
                  left: ((p.x + 0.5) * 100) / g.gridCols + "%",
                  top: (p.y * 100) / g.gridRows + "%",
                }}
              >
                {p.text}
              </b>
            ))}
          </>
        )}
      </Camera>
      <div className="readout">
        {max > 1 && (
          <span>
            Shift + щелчок · цели {selected.length}/{max} ·{" "}
          </span>
        )}
        {hovered
          ? hovered.nameRu +
            " · КД " +
            hovered.ac +
            " · " +
            hovered.currentHp +
            "/" +
            hovered.maxHp +
            " " +
            hovered.conditions.map((t) => conditions[t.id]).join(", ")
          : (spell?.nameRu ??
            (mode === "move"
              ? "Выберите клетку · синий путь, жёлтый с рывком"
              : "Укажите цель"))}
        {hover
          ? " · " +
            (trail ? trail.cost * multiplier : distance(at(u), hover)) +
            " фт."
          : ""}
        {bonus
          ? bonus === Infinity
            ? " · нет обзора"
            : " · укрытие +" + bonus
          : ""}
      </div>
    </>
  );
}
