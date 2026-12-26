import type {
  CombatantState as Unit,
  MonsterTemplate as Monster,
} from "@chronicle/shared";
import {
  at,
  cover,
  gap,
  distance,
  path,
  directions,
  type Grid,
  type Point,
} from "../spatial/gridGeometry";
export function adjacent(attacker: Unit, target: Unit, units: Unit[]) {
  return units.some(
    (u) =>
      u !== attacker &&
      u.currentHp > 0 &&
      u.faction === attacker.faction &&
      gap(u, target) <= 5,
  );
}
export function choose(
  u: Unit,
  units: Unit[],
  grid: Grid,
  monster?: Monster,
  concentrating: string[] = [],
) {
  const role = monster?.tacticalArchetype ?? "soldier";
  const rank = (t: Unit) => {
    const near = gap(u, t),
      visible = cover(at(u), at(t), grid) !== Infinity;
    const tactic = {
      soldier: adjacent(u, t, units) ? 10 : 0,
      skirmisher: adjacent(u, t, units) ? 12 : 0,
      ambusher: t.currentHp < t.maxHp ? 10 : 0,
      brute: -near,
      caster: near >= 25 && near <= 45 ? 12 : 0,
      boss_dragon: near <= 30 ? 10 : 0,
      undead_controller: -near,
    }[role];
    return (
      (visible ? 40 : 0) -
      near * 2 +
      tactic +
      ((monster?.abilities.INT ?? 10) > 4
        ? (concentrating.includes(t.combatantId) ? 10 : 0) +
          10 * (1 - t.currentHp / t.maxHp) -
          t.ac / 3
        : 0)
    );
  };
  return units
    .filter((t) => t.currentHp > 0 && t.faction !== u.faction)
    .sort((a, b) => rank(b) - rank(a))[0];
}
export function approach(u: Unit, t: Unit, units: Unit[], grid: Grid) {
  const goals: Point[] = [];
  for (let x = t.gridX - u.footprintCells; x <= t.gridX + t.footprintCells; x++)
    for (
      let y = t.gridY - u.footprintCells;
      y <= t.gridY + t.footprintCells;
      y++
    )
      if (
        gap({ ...u, gridX: x, gridY: y }, t) === 5 &&
        cover({ x, y }, at(t), grid) !== Infinity &&
        !units.some(
          (v) =>
            v !== u &&
            v.currentHp > 0 &&
            gap({ ...u, gridX: x, gridY: y }, v) === 0,
        )
      )
        goals.push({ x, y });
  for (const goal of goals.sort(
    (a, b) => distance(at(u), a) - distance(at(u), b),
  )) {
    if (grid.terrainCells[goal.x + "," + goal.y]?.includes("wall")) continue;
    const route = path(grid, u, goal, units, false, 100);
    if (route) return route.path;
  }
  return [];
}
