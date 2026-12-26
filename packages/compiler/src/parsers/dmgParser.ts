import { parts, source, title } from "./common";
import type { ItemTemplate } from "@chronicle/shared";
const dmg = source("Dungeon");
export const madness = parts(dmg.slice(12916, 13039).join("\n"), /^#### /gm)
  .filter((p) => p.nameRu.endsWith("БЕЗУМИЕ"))
  .map((p, i) => ({
    tier: ["short", "long", "indefinite"][i]!,
    rows: [
      ...p.descriptionRu.matchAll(
        /^(\d+)–(\d+) ([\s\S]*?)(?=^\d+–|^\x60|(?![\s\S]))/gm,
      ),
    ].map((m) => ({
      from: +m[1]!,
      to: +m[2]!,
      descriptionRu: m[3]!.replaceAll("\n", " "),
    })),
  }));
export const magicItems = parts(dmg.slice(4988, 10774).join("\n"), /^#### /gm)
  .filter((s) =>
    /^\*[^*\n]+(?:обычн|редк|легендарн|артефакт|варьир)/i.test(s.descriptionRu),
  )
  .map(({ nameRu, descriptionRu }, i): ItemTemplate => {
    const t = descriptionRu.split("\n")[0]!.toLowerCase();
    return {
      nameRu: title(nameRu),
      descriptionRu,
      id: "magic_" + (i + 1),
      sourceBook: "DMG",
      category: t.includes("зелье")
        ? "potion"
        : t.includes("кольцо")
          ? "ring"
          : t.includes("оружие")
            ? "weapon"
            : t.includes("доспех")
              ? "armor"
              : t.includes("посох")
                ? "staff"
                : t.includes("палочка")
                  ? "wand"
                  : t.includes("свиток")
                    ? "scroll"
                    : "wondrous",
      rarity: t.includes("артефакт")
        ? "artifact"
        : t.includes("легендарн")
          ? "legendary"
          : t.includes("очень ред")
            ? "very_rare"
            : t.includes("редк")
              ? "rare"
              : t.includes("необыч")
                ? "uncommon"
                : "common",
      costGp: 0,
      weightLb: 0,
      isMagical: true,
      requiresAttunement: t.includes("настройк"),
    };
  });
