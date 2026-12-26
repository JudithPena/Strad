import { existsSync } from "node:fs";
import { strict as check } from "node:assert";
import type { Library, Pack } from "@chronicle/shared";
export function validateAll(m: Pack, l: Library) {
  let links = 0;
  function index(data: { id: string }[]) {
    const ids = new Set(data.map((x) => x.id));
    check.equal(data.length, ids.size, "Повтор ID");
    return (id?: string) => {
      if (id !== undefined) {
        check(ids.has(id), "Битая ссылка " + id);
        links++;
      }
    };
  }
  const rooms = index(m.rooms),
    enc = index(m.encounters),
    monster = index(m.moduleMonsters),
    quest = index(m.quests),
    npc = index(m.npcs),
    item = index([...l.equipment, ...m.moduleItems, ...m.variants]),
    faction = index(m.factions),
    spell = index(l.spells),
    pin = index(m.regionalMap.pins.map((p) => ({ id: p.locationId }))),
    race = index(l.races),
    cls = index(l.classes),
    bg = index(l.backgrounds),
    sub = index(l.subclasses);
  const asset = (f?: string) => {
    if (f) {
      check(existsSync("modules/" + m.id + "/assets/" + f), f);
      links++;
    }
  };
  index(m.doors);
  index(m.battlemaps);
  index(m.choices);
  index(m.pregeneratedCharacters);
  rooms(m.startingRoomId);
  pin(m.startingLocationId);
  asset(m.art);
  for (const t of m.moduleMonsters) asset(t.tokenAsset);
  asset(m.regionalMap.imageAsset);
  for (const p of m.regionalMap.pins) {
    rooms(m.entry[p.locationId]);
    p.travelRoutes.forEach((r) => pin(r.targetLocationId));
  }
  for (const map of m.battlemaps) {
    asset(map.imageAsset);
    pin(map.locationId);
    check.equal(map.printedFeetPerSquare, 5 * map.subGridMultiplier);
    for (const k of Object.keys(map.terrainCells)) {
      const [x, y] = k.split(",").map(Number) as [number, number];
      check(
        x >= 0 && y >= 0 && x < map.gridCols && y < map.gridRows,
        "Клетка вне карты " + map.id + " " + k,
      );
    }
    check(map.cellSizePx > 0 && map.gridRows > 0 && map.gridCols > 0);
  }
  for (const d of m.doors) {
    rooms(d.fromRoomId);
    rooms(d.toRoomId);
    item(d.keyItemId);
  }
  for (const r of m.rooms) {
    pin(r.locationId);
    r.encounterIds.forEach(enc);
    r.traps.forEach((t) => rooms(t.roomId));
    r.pois.forEach((p) => npc(p.linkedNpcId));
    check(r.boxedTextRu);
  }
  for (const e of m.encounters) {
    rooms(e.roomId);
    pin(e.locationId);
    check(
      m.battlemaps.some((b) => b.id === e.battlemapId) ||
        Object.hasOwn(m.arenas, e.battlemapId),
    );
    for (const t of e.enemySpawns) {
      monster(t.monsterTemplateId);
      t.specialLootItemIds?.forEach(item);
    }
  }
  for (const x of m.npcs) {
    pin(x.homeLocationId);
    rooms(x.homeRoomId);
    faction(x.factionId);
    asset(x.portraitAsset);
    monster(x.monsterTemplateId);
    if (x.shopInventoryId) check(m.shops[x.shopInventoryId]);
    for (const t of x.dialogueTopics) {
      quest(t.unlocksQuestId);
      pin(t.revealsRegionPinId);
    }
  }
  for (const x of m.quests) {
    npc(x.giverNpcId);
    x.rewards.itemTemplateIds?.forEach(item);
    Object.keys(x.rewards.factionRepDelta ?? {}).forEach(faction);
  }
  for (const x of m.factions) x.representativeNpcIds.forEach(npc);
  Object.keys(m.itemTraits).forEach(item);
  for (const x of m.choices) {
    Object.keys(x.reputation ?? {}).forEach(faction);
    x.scrolls?.forEach(spell);
    rooms(x.room);
    npc(x.npc);
    quest(x.quest);
    quest(x.complete);
    x.items?.forEach(item);
    x.unlock?.forEach(pin);
    if (x.script) check(Object.values(m.scripts).includes(x.script));
  }
  for (const x of m.moduleItems) {
    asset(x.imageAsset);
    x.charges?.spellsGranted.forEach((s) => spell(s.spellId));
  }
  for (const x of m.loreChunks) {
    rooms(x.roomId);
    pin(x.locationId);
    check(x.spoilerGateFlags.length);
  }
  for (const s of l.spells) s.classes.forEach(cls);
  for (const t of l.subclasses) cls(t.classId);
  m.roaming.forEach(monster);
  Object.values(m.shops).flat().forEach(item);
  Object.keys(m.enemyFeatures).forEach(monster);
  for (const h of m.pregeneratedCharacters) {
    race(h.raceId);
    bg(h.backgroundId);
    h.classes.forEach((c) => {
      cls(c.classId);
      sub(c.subclassId);
    });
    h.inventory.forEach((i) => item(i.templateId));
    Object.values(h.equipped).forEach(
      index(h.inventory.map((v) => ({ id: v.instanceId }))),
    );
    const b = h.spellcasting;
    [
      ...b.knownCantripIds,
      ...b.knownSpellIds,
      ...b.preparedSpellIds,
      ...b.alwaysPreparedSpellIds,
    ].forEach(spell);
    check(
      h.totalLevel === 1 &&
        h.maxHp === h.currentHp &&
        h.proficiencyBonus === 2 &&
        h.calculatedAc >= 10 &&
        h.savingThrowProficiencies.length === 2,
    );
  }
  return { links, dangling: 0 };
}
