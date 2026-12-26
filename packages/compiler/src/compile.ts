import fs from "node:fs";
import { z } from "zod";
import { strict as assert } from "node:assert";
import {
  Library,
  ItemTemplateSchema,
  MonsterTemplateSchema,
} from "@chronicle/shared";
import {
  races,
  classes,
  subclasses,
  backgrounds,
  feats,
  spells,
  effects,
  equipment,
} from "./parsers/phbParser";
import { magicItems, madness } from "./parsers/dmgParser";
import { monsters } from "./parsers/mmParser";
import { buildPack, assets } from "./parsers/lmopPackBuilder";
import { validateAll } from "./validateAll";
function write(dir: string, files: Record<string, unknown>) {
  fs.mkdirSync(dir, { recursive: true });
  for (const [key, value] of Object.entries(files))
    fs.writeFileSync(
      dir + "/" + key + ".json",
      JSON.stringify(value, null, 2) + "\n",
    );
}
export async function compile() {
  const core = Library.parse({
    races,
    classes,
    subclasses,
    backgrounds,
    feats,
    spells,
    conditions: effects,
    equipment,
    madness_tables: madness,
  });
  const data = {
    ...core,
    monsters_mm: MonsterTemplateSchema.array().min(300).parse(monsters),
    magic_items_dmg: ItemTemplateSchema.array().parse(magicItems),
  };
  const assetsManifest = z.record(z.string()).parse(await assets()),
    m = buildPack(),
    links = validateAll(m, core);
  assert.deepEqual(
    [
      races.length,
      classes.length,
      effects.length,
      madness.length,
      m.battlemaps.length,
      m.quests.length,
      m.moduleMonsters.length,
      m.moduleItems.length,
      m.pregeneratedCharacters.length,
      m.factions.length,
      Object.keys(assetsManifest).length,
    ],
    [9, 12, 15, 3, 6, 11, 27, 13, 5, 5, 30],
  );
  assert(spells.length >= 350);
  write("data/core", data);
  const { rooms, doors, npcs, factions, quests, encounters, battlemaps } = m;
  write("modules/lmop", {
    manifest: m,
    assets_manifest: assetsManifest,
    pregenerated_party: m.pregeneratedCharacters,
    regional_map: m.regionalMap,
    battlemaps,
    rooms_and_doors: { rooms, doors },
    npcs_and_factions: { npcs, factions },
    quests,
    encounters,
    monsters_lmop: m.moduleMonsters,
    items_lmop: m.moduleItems,
    lore_chunks: m.loreChunks,
  });
  console.log(
    JSON.stringify({
      ...Object.fromEntries(
        Object.entries(data).map(([k, v]) => [k, v.length]),
      ),
      activeSpells: spells.filter((s) => s.active).length,
      assets: Object.keys(assetsManifest).length,
      maps: battlemaps.length + 1,
      art: 23,
      pregens: m.pregeneratedCharacters.length,
      monsters: m.moduleMonsters.length,
      items: m.moduleItems.length,
      variants: m.variants.length,
      quests: quests.length,
      factions: factions.length,
      rooms: rooms.length,
      doors: doors.length,
      npcs: npcs.length,
      encounters: encounters.length,
      chunks: m.loreChunks.length,
      ...links,
    }),
  );
}
