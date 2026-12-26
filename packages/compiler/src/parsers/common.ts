import fs from "node:fs";
import type { DamageType, AbilityScores, AbilityKey } from "@chronicle/shared";
export const moduleRoot = "sources/module_lmop/";
export const source = (prefix: string) =>
  fs
    .readFileSync(
      "sources/" + fs.readdirSync("sources").find((f) => f.startsWith(prefix)),
      "utf8",
    )
    .replace(/\r/g, "")
    .split("\n");
export const book = (file: string) =>
  fs
    .readFileSync(
      moduleRoot +
        fs.readdirSync(moduleRoot).find((f) => f.endsWith("-" + file + ".md")),
      "utf8",
    )
    .replace(/\r/g, "");
export const key = (s: string) =>
  s.trim().toLowerCase().replaceAll("ё", "е").replace(/\s+/g, " ");
export const title = (s: string) =>
  s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
export const dice = (s: string) =>
  s.replace(/\s/g, "").replace(/к/gi, "d").replace(/[−–]/g, "-");
export const scores = (a: number[]): AbilityScores => ({
  STR: a[0]!,
  DEX: a[1]!,
  CON: a[2]!,
  INT: a[3]!,
  WIS: a[4]!,
  CHA: a[5]!,
});
export const types: Record<string, DamageType> = {
  кислот: "acid",
  дробящ: "bludgeoning",
  холод: "cold",
  огн: "fire",
  силов: "force",
  электр: "lightning",
  некрот: "necrotic",
  колющ: "piercing",
  яд: "poison",
  психич: "psychic",
  излуч: "radiant",
  рубящ: "slashing",
  звук: "thunder",
};
export const damage = (s: string) =>
  Object.entries(types).find(([k]) => key(s).includes(k))?.[1];
export function save(s: string) {
  const m = s.match(
    /спасброс[а-яё]+ (Силы|Ловкости|Телосложения|Интеллекта|Мудрости|Харизмы)/iu,
  );
  return m
    ? (["STR", "DEX", "CON", "INT", "WIS", "CHA"] as AbilityKey[])[
        "силы ловкости телосложения интеллекта мудрости харизмы"
          .split(" ")
          .indexOf(key(m[1]!))
      ]
    : undefined;
}
export const parts = (s: string, sep: RegExp) =>
  s
    .split(sep)
    .slice(1)
    .map((t) => ({
      nameRu: t.split("\n")[0]!.trim(),
      descriptionRu: t.slice(t.indexOf("\n")).trim(),
    }));
export function requireEntry<T>(v: T | null | undefined, name: string) {
  if (v == null) throw Error("Не найдено: " + name);
  return v;
}
