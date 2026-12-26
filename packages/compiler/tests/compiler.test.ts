import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import { Pack } from "@chronicle/shared";
import { defragmentSmallCaps } from "../src/parsers/lmopNormalizer";
import { monsters } from "../src/parsers/mmParser";
import { madness } from "../src/parsers/dmgParser";
import { races, classes, effects, spells } from "../src/parsers/phbParser";
import { buildPack } from "../src/parsers/lmopPackBuilder";
test("Листы и полные списки заклинаний", () => {
  expect(races).toHaveLength(9);
  expect(classes).toHaveLength(12);
  expect(classes.every((c) => c.progression.length === 20)).toBe(true);
  expect(spells.length).toBeGreaterThanOrEqual(350);
  expect(
    spells.every(
      (s) =>
        s.classes.length &&
        s.school &&
        s.level >= 0 &&
        s.castingTime &&
        s.rangeFeet,
    ),
  ).toBe(true);
  expect(effects).toHaveLength(15);
  expect(effects.find((c) => c.id === "exhaustion")?.stages).toHaveLength(6);
});
test("Бестиарий и полное покрытие к100", () => {
  expect(monsters.length).toBeGreaterThanOrEqual(300);
  expect(
    monsters.every(
      (m) =>
        m.actions.length &&
        m.ac > 0 &&
        m.maxHp > 0 &&
        m.challengeRating >= 0 &&
        Object.values(m.abilities).every((s) => s >= 1 && s <= 30),
    ),
  ).toBe(true);
  expect(madness).toHaveLength(3);
  for (const t of madness)
    expect(
      t.rows.flatMap((r) =>
        Array.from({ length: r.to - r.from + 1 }, (_, i) => r.from + i),
      ),
    ).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
});
test.each([
  ["в\nолк", "Волк"],
  ["п\nосох\nпаука", "Посох паука"],
  ["к\nласс\nдоспеха", "Класс Доспеха"],
  ["в\nетв\nИ\nстая\nзараза", "Ветвистая зараза"],
  [
    "создание напоминает м\nрт\nсоздание напоминает м\nртвый кустарник",
    "создание напоминает мёртвый кустарник",
  ],
])("Капитель %s", (a, b) => expect(defragmentSmallCaps(a)).toBe(b));
test("Модуль собирается воспроизводимо", () => {
  const m = Pack.parse(
    JSON.parse(readFileSync("modules/lmop/manifest.json", "utf8")),
  );
  expect(m).toEqual(JSON.parse(JSON.stringify(buildPack())));
  expect(m.battlemaps.map((b) => b.spoilerOverlays.length)).toEqual([
    0, 0, 5, 0, 2, 0,
  ]);
  expect(m.rooms).toHaveLength(87);
  expect(
    m.pregeneratedCharacters.map((h) => [h.maxHp, h.calculatedAc]),
  ).toEqual([
    [11, 18],
    [12, 14],
    [12, 17],
    [9, 14],
    [8, 12],
  ]);
});
import {subclasses} from '../src/parsers/phbParser'
test('Покровители колдуна',()=>{expect(subclasses).toHaveLength(40);expect(subclasses.filter(t=>t.classId==='warlock').map(t=>t.nameRu)).toEqual(['Архифея','Исчадие','Великий древний'])})
