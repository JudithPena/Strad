import { ensure, SeededRng } from "./seededRng";
import type {
  DiceRollRecord,
  RollMode,
  CharacterSheet,
} from "@chronicle/shared";
export function roll(
  r: SeededRng,
  input: string,
  mode: RollMode = "normal",
  actor?: Pick<CharacterSheet, "id" | "name">,
  reason = "Бросок",
  lucky = false,
): DiceRollRecord {
  const formula = input
    .toLowerCase()
    .replaceAll("к", "d")
    .replace(/[−–]/g, "-")
    .replace(/\s/g, "");
  ensure(
    formula.length <= 100 &&
      /^[+-]?(?:\d{0,3}d\d{1,4}(?:k[hl]\d{1,3})?|\d{1,6})(?:[+-](?:\d{0,3}d\d{1,4}(?:k[hl]\d{1,3})?|\d{1,6}))*$/.test(
        formula,
      ),
    "Проверьте запись костей",
  );
  const rawRolls: number[] = [],
    keptRolls: number[] = [],
    modifiers: DiceRollRecord["modifiers"] = [],
    rollIndex = r.counter;
  let total = 0;
  for (const part of formula.match(/[+-]?[^+-]+/g)!) {
    const sign = part.startsWith("-") ? -1 : 1;
    const m = part.match(/(\d*)d(\d+)(?:k([hl])(\d+))?/);
    if (!m) {
      modifiers.push({ label: "Модификатор", value: +part });
      total += +part;
      continue;
    }
    const count = Number(m[1] || 1),
      sides = +m[2]!,
      alt = count === 1 && sides === 20 && mode !== "normal",
      keep = Number(m[4] ?? count);
    ensure(count <= 100 && sides >= 2 && keep > 0 && keep <= count);
    let rerolled = false;
    const values = Array.from({ length: alt ? 2 : count }, () => {
      let v = r.nextInt(1, sides);
      rawRolls.push(v);
      if (lucky && sides === 20 && v === 1 && !rerolled) {
        v = r.nextInt(1, 20);
        rawRolls.push(v);
        rerolled = true;
      }
      return v;
    });
    if (alt || m[3])
      values.sort((a, b) =>
        m[3] === "l" || mode === "disadvantage" ? a - b : b - a,
      );
    for (const v of values.slice(0, keep)) {
      keptRolls.push(v);
      total += sign * v;
    }
  }
  return {
    formula,
    mode,
    rollIndex,
    id: "roll_" + rollIndex,
    seed: r.seed,
    rawRolls,
    keptRolls,
    modifiers,
    total,
    reason,
    timestamp: new Date(rollIndex).toISOString(),
    actorId: actor?.id ?? "world",
    actorName: actor?.name ?? "Мастер",
  };
}
export const d = (r: SeededRng, s: string) => roll(r, s).total;
export const criticalDice = (s: string) =>
  s.replace(/(\d+)d/g, (_, n: string) => 2 * Number(n) + "d");
