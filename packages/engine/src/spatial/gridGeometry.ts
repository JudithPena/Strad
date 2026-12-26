import type {
  AoEShape,
  BattlemapCalibration as MapData,
  CombatantState as Unit,
} from "@chronicle/shared";
export type Point = { x: number; y: number };
export type Grid = Pick<
  MapData,
  "gridCols" | "gridRows" | "terrainCells" | "visionWalls"
>;
export const at = (u: Unit): Point => ({ x: u.gridX, y: u.gridY });
export const key = (p: Point) => p.x + "," + p.y;
export const cells = (p: Point, n = 1) =>
  Array.from({ length: n * n }, (_, i) => ({
    x: p.x + (i % n),
    y: p.y + Math.floor(i / n),
  }));
export const distance = (p: Point, q: Point) =>
  Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) * 5;
export const gap = (a: Unit, b: Unit) =>
  5 *
  Math.max(
    0,
    a.gridX - b.gridX - b.footprintCells + 1,
    b.gridX - a.gridX - a.footprintCells + 1,
    a.gridY - b.gridY - b.footprintCells + 1,
    b.gridY - a.gridY - a.footprintCells + 1,
  );
export const within = (p: Point, g: Grid) =>
  Number.isInteger(p.x) &&
  Number.isInteger(p.y) &&
  p.x >= 0 &&
  p.y >= 0 &&
  p.x < g.gridCols &&
  p.y < g.gridRows;
export function inside(
  p: Point,
  origin: Point,
  shape: AoEShape,
  length: number,
  deg = 0,
  width = 5,
) {
  const angle = (deg * Math.PI) / 180,
    x = (p.x - origin.x) * 5,
    y = (p.y - origin.y) * 5;
  const forward = x * Math.cos(angle) + y * Math.sin(angle),
    side = Math.abs(y * Math.cos(angle) - x * Math.sin(angle));
  if (shape === "cube") return x >= 0 && x < length && y >= 0 && y < length;
  if (shape === "line" || shape === "cone")
    return (
      forward > 0 &&
      forward <= length + 1e-6 &&
      side <= (shape === "line" ? width : forward) / 2 + 1e-6
    );
  return x * x + y * y <= length * length;
}
export function area(
  origin: Point,
  shape: AoEShape,
  length: number,
  deg = 0,
  width = 5,
) {
  const r = Math.ceil(length / 5);
  return cells({ x: origin.x - r, y: origin.y - r }, 2 * r + 1).filter((p) =>
    inside(p, origin, shape, length, deg, width),
  );
}
const cross = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
export function blocked(a: Point, b: Point, g: Grid, move = false) {
  return g.visionWalls.some((w) => {
    if (!(move ? w.blocksMovement : w.blocksLight)) return false;
    if (
      Math.max(a.x, b.x) < Math.min(w.x1, w.x2) ||
      Math.min(a.x, b.x) > Math.max(w.x1, w.x2) ||
      Math.max(a.y, b.y) < Math.min(w.y1, w.y2) ||
      Math.min(a.y, b.y) > Math.max(w.y1, w.y2)
    )
      return false;
    const c = { x: w.x1, y: w.y1 },
      d = { x: w.x2, y: w.y2 };
    return (
      cross(a, b, c) * cross(a, b, d) <= 0 &&
      cross(c, d, a) * cross(c, d, b) < 0
    );
  });
}
const center = (p: Point) => ({ x: p.x + 0.5, y: p.y + 0.5 });
export function cover(a: Point, b: Point, g: Grid, units: Unit[] = []) {
  const flags = g.terrainCells[key(b)] ?? [];
  if (flags.includes("wall")) return Infinity;
  let bonus = flags.includes("three_quarters_cover")
    ? 5
    : flags.includes("half_cover")
      ? 2
      : 0;
  const from = center(a);
  const obscured = cells({ x: 0, y: 0 }, 2).filter((c) => {
    const to = { x: b.x + 0.01 + 0.98 * c.x, y: b.y + 0.01 + 0.98 * c.y };
    if (blocked(from, to, g)) return true;
    const n = Math.max(1, (distance(a, b) / 5) * 3);
    for (let i = 1; i < n; i++) {
      const p = {
        x: Math.floor(from.x + ((to.x - from.x) * i) / n),
        y: Math.floor(from.y + ((to.y - from.y) * i) / n),
      };
      if (g.terrainCells[key(p)]?.includes("wall")) return true;
      if (
        distance(a, p) &&
        distance(b, p) &&
        units.some((u) => u.currentHp > 0 && !distance(at(u), p))
      )
        bonus = Math.max(bonus, 2);
    }
    return false;
  }).length;
  return obscured === 4
    ? Infinity
    : Math.max(bonus, obscured === 3 ? 5 : obscured === 2 ? 2 : 0);
}
export function sight(from: Point, g: Grid, light: number, darkvision = 0) {
  const radius = Math.min(
    Math.max(light, darkvision),
    Math.max(g.gridCols, g.gridRows) * 5,
  );
  const visible: string[] = [];
  for (
    let x = Math.max(0, from.x - radius / 5);
    x <= Math.min(from.x + radius / 5, g.gridCols - 1);
    x++
  )
    for (
      let y = Math.max(0, from.y - radius / 5);
      y <= Math.min(from.y + radius / 5, g.gridRows - 1);
      y++
    )
      if (cover(from, { x, y }, g) !== Infinity) visible.push(key({ x, y }));
  return visible;
}
export const directions = cells({ x: -1, y: -1 }, 3).filter((t) => t.x || t.y);
export function step(
  a: Point,
  b: Point,
  g: Grid,
  u: Unit,
  others: Unit[],
  end: boolean,
  nimble = false,
) {
  if (distance(a, b) !== 5 || blocked(center(a), center(b), g, true))
    return Infinity;
  let cost = 5;
  for (const p of cells(b, u.footprintCells)) {
    const terrain = g.terrainCells[key(p)] ?? [];
    if (!within(p, g) || terrain.includes("wall") || terrain.includes("pit"))
      return Infinity;
    if (
      !u.monsterCooldowns?.turn_mobile &&
      terrain.some((f) =>
        ["difficult", "water_shallow", "water_deep"].includes(f),
      )
    )
      cost = 10;
    for (const v of others)
      if (
        v !== u &&
        v.currentHp > 0 &&
        p.x >= v.gridX &&
        p.x < v.gridX + v.footprintCells &&
        p.y >= v.gridY &&
        p.y < v.gridY + v.footprintCells
      ) {
        if (
          end ||
          (v.faction !== u.faction &&
            !(nimble && v.size !== "small" && v.size !== "tiny") &&
            Math.abs(v.footprintCells - u.footprintCells) < 2)
        )
          return Infinity;
        cost = 10;
      }
  }
  return cost;
}
export function path(
  g: Grid,
  u: Unit,
  to: Point,
  others: Unit[],
  nimble = false,
  limit = Infinity,
) {
  const start = at(u),
    open = [
      { p: start, cost: 0, score: distance(start, to), path: [] as Point[] },
    ],
    best = new Map([[key(start), 0]]);
  if (!within(to, g)) return;
  while (open.length) {
    open.sort((a, b) => b.score - a.score || a.cost - b.cost);
    const curr = open.pop()!;
    if (!distance(curr.p, to)) return curr;
    if (curr.cost > best.get(key(curr.p))!) continue;
    for (const dir of directions) {
      const p = { x: curr.p.x + dir.x, y: curr.p.y + dir.y },
        k = key(p);
      if ((best.get(k) ?? Infinity) <= curr.cost + 5) continue;
      const cost =
        curr.cost + step(curr.p, p, g, u, others, !distance(p, to), nimble);
      if (cost > limit || cost >= (best.get(k) ?? Infinity)) continue;
      best.set(k, cost);
      open.push({
        p,
        cost,
        score: cost + distance(p, to),
        path: [...curr.path, p],
      });
    }
  }
}
export type ArenaStyle = "road" | "street" | "tower" | "cave";
export function arena(style: ArenaStyle = "road"): Grid {
  if (style !== "road") {
    const terrainCells: Grid["terrainCells"] = {};
    for (let x = 0; x < 20; x++)
      for (let y = 0; y < 16; y++) {
        const k = key({ x, y });
        if (style === "street") {
          if ((y < 4 || y > 12) && x % 7 < 6) terrainCells[k] = ["wall"];
          else if ((y === 4 || y === 12) && x % 3 === 0)
            terrainCells[k] = ["half_cover"];
        } else if (style === "tower") {
          const d = Math.hypot(x - 4, y - 4);
          if (d <= 3.4 && d >= 2.5 && !(x > 4 && y > 3))
            terrainCells[k] = ["wall"];
          if (d < 2) terrainCells[k] = ["difficult"];
          if (x >= 13 && x <= 16 && y <= 3) terrainCells[k] = ["half_cover"];
        } else {
          if (y <= 2 + Math.sin(x * 0.85) || y >= 13 + Math.sin(x * 0.7))
            terrainCells[k] = ["wall"];
          if (x === 9 && (y < 6 || y > 9))
            terrainCells[k] = ["three_quarters_cover"];
          if (y === 10 && x % 2 === 0) terrainCells[k] = ["difficult"];
        }
      }
    return { gridCols: 20, gridRows: 16, terrainCells, visionWalls: [] };
  }

  return {
    gridCols: 20,
    gridRows: 16,
    terrainCells: {
      "5,3": ["half_cover"],
      "5,10": ["half_cover"],
      "6,11": ["difficult"],
      "11,5": ["half_cover"],
      "13,5": ["half_cover"],
      "4,5": ["wall"],
      "4,6": ["wall"],
      "16,9": ["difficult"],
    },
    visionWalls: [],
  };
}

export function cubeOrigin(p: Point, degrees: number, sizeFeet: number) {
  const cells = Math.ceil(sizeFeet / 5);
  const side = Math.floor(cells / 2);
  const quadrant = ((Math.round(degrees / 90) % 4) + 4) % 4;
  return {
    x: p.x + (quadrant === 0 ? 1 : quadrant === 2 ? -cells : -side),
    y: p.y + (quadrant === 1 ? 1 : quadrant === 3 ? -cells : -side),
  };
}
export function withZones(
  g: Grid,
  zones: import("@chronicle/shared").ActiveBattleZone[],
): Grid {
  const obstacles = zones.filter((z) => z.isDifficultTerrain);
  if (!obstacles.length) return g;
  const terrainCells = { ...g.terrainCells };
  for (const z of obstacles)
    for (const p of area(
      { x: z.originX, y: z.originY },
      z.shape,
      z.radiusFt,
      z.directionDeg,
    )) {
      if (within(p, g))
        terrainCells[key(p)] = [...(g.terrainCells[key(p)] ?? []), "difficult"];
    }
  return { ...g, terrainCells };
}
