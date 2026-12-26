import fs from "node:fs";
import {
  Pack,
  Library,
  MonsterTemplateSchema,
  ItemTemplateSchema,
} from "@chronicle/shared";
import { ensure, type Plugin } from "@chronicle/engine";
import { plugins } from "../../../../modules/lmop/scripts";
const read = (f: string): unknown =>
  JSON.parse(fs.readFileSync(f + ".json", "utf8"));
export const library = Library.parse(
  Object.fromEntries(
    Object.keys(Library.shape).map((k) => [k, read("data/core/" + k)]),
  ),
);
export const compendium: Record<string, unknown> = {
  ...library,
  monsters_mm: MonsterTemplateSchema.array().parse(
    read("data/core/monsters_mm"),
  ),
  magic_items_dmg: ItemTemplateSchema.array().parse(
    read("data/core/magic_items_dmg"),
  ),
};
export const registry: Record<string, Plugin> = { ...plugins };
export class CampaignPackLoader {
  packs = fs
    .readdirSync("modules")
    .filter((k) => fs.existsSync("modules/" + k + "/manifest.json"))
    .map((k) => {
      const m = Pack.parse(read("modules/" + k + "/manifest"));
      ensure(k === m.id);
      for (const key of Object.values(m.scripts))
        ensure(registry[key], "Нет обработчика " + key);
      return m;
    });
  get(id: string) {
    const p = this.packs.find((m) => m.id === id);
    ensure(p, "Модуль не установлен");
    return p;
  }
  list() {
    return this.packs.map(
      ({
        id,
        titleRu,
        subtitleRu,
        version,
        theme,
        recommendedLevels,
        recommendedPartySize,
        art,
      }) => ({
        id,
        titleRu,
        subtitleRu,
        version,
        theme,
        recommendedLevels,
        recommendedPartySize,
        art,
      }),
    );
  }
}
export const loader = new CampaignPackLoader();
