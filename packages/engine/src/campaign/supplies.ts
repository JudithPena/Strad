import type { CharacterSheet as Hero } from "@chronicle/shared";
import { type Context, room, items, log } from "./state";
import { burden, grant, consume } from "../inventory/inventoryManager";

export function unpack(c: Context, h: Hero) {
  const { settings } = c.s;
  if (!settings.trackRationsAndWater && !settings.trackLightSourcesAndTorches)
    return;
  for (const pack of [...h.inventory]) {
    const entry = c.l.equipment.find((t) => t.id === pack.templateId);
    if (!entry?.nameRu.startsWith("Набор ")) continue;
    const desc = entry.descriptionRu;
    function supply(name: string, n: number) {
      if (!n) return;
      const template = c.l.equipment.find((t) => t.nameRu === name);
      if (template) grant(h, template).quantity = n;
    }
    if (settings.trackRationsAndWater) {
      supply(
        "Рационы (1 день)",
        Number(desc.match(/рацион[а-яё]* на (\d+)/iu)?.[1] ?? 0),
      );
      if (desc.includes("бурдюк")) supply("Бурдюк", 1);
    }
    if (settings.trackLightSourcesAndTorches)
      supply("Факел", Number(desc.match(/(\d+) факел/iu)?.[1] ?? 0));
  }
}
export function load(c: Context, h: Hero) {
  const catalog = items(c);
  const weight = h.inventory.reduce(
    (n, i) => {
      const t = catalog.find((t) => t.id === i.templateId);
      return (
        n +
        ((t?.weightLb ?? 0) * i.quantity) /
          (t?.category === "ammunition" ? 20 : 1)
      );
    },
    Object.values(h.currency).reduce((n, m) => n + m, 0) / 50,
  );
  const limits = burden(h.abilities.STR, weight);
  h.moduleExtensions = {
    ...h.moduleExtensions,
    carriedLb: Math.round(weight * 10) / 10,
    heavyLoad: c.s.settings.trackEncumbrance && limits.disadvantage,
    weightPenalty:
      c.s.settings.trackEncumbrance &&
      Number(h.moduleExtensions?.jumpMultiplier ?? 1) === 1
        ? limits.over
          ? h.speed.walk
          : limits.penalty
        : 0,
  };
  return limits;
}
export const lightRadius = (c: Context) =>
  !c.s.settings.trackLightSourcesAndTorches ||
  c.s.party.some(
    (h) =>
      Number(h.moduleExtensions?.lightUntil) > c.s.time ||
      h.inventory.some(
        (i) =>
          h.equipped.mainHand === i.instanceId &&
          c.m.itemTraits[i.templateId]?.includes("radiant_light"),
      ),
  )
    ? 40
    : 0;
export function light(c: Context) {
  if (room(c).lighting !== "darkness" || lightRadius(c)) return;
  const party = c.s.party.filter((t) => t.currentHp);
  if (party.every((h) => h.senses.darkvision)) return;
  for (const owner of party) {
    const oil = owner.inventory.find(
      (i) =>
        i.nameRu.startsWith("Масло") &&
        owner.inventory.some((t) => t.nameRu.startsWith("Фонарь")),
    );
    const source = oil ?? owner.inventory.find((i) => i.nameRu === "Факел");
    if (!source) continue;
    consume(owner, source);
    owner.moduleExtensions = {
      ...owner.moduleExtensions,
      lightUntil: c.s.time + (oil ? 360 : 60),
    };
    log(
      c,
      "LIGHT",
      owner.name +
        (oil ? " зажигает фонарь на шесть часов." : " зажигает факел на час."),
    );
    return;
  }
  log(c, "DARKNESS", "Темно. Без тёмного зрения нужен источник света.");
}
