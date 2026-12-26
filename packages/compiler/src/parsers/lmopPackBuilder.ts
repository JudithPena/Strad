import { terrain } from "../../../../modules/lmop/overrides/terrain";
import fs from "node:fs";
import sharp from "sharp";
import {
  Pack,
  type BattlemapCalibration,
  type DoorConnection,
  type RoomNode,
  type LoreRagChunk,
  type EncounterDefinition,
  type RegionPin,
} from "@chronicle/shared";
import {
  areas,
  names,
  pins,
  codes,
  lines,
  paths,
  masks,
  battles,
} from "../../../../modules/lmop/overrides/atlas";
import {
  items,
  heroes,
  portraits,
  variants,
} from "../../../../modules/lmop/overrides/catalog";
import {
  quests,
  npcs,
  factions,
  choices,
} from "../../../../modules/lmop/overrides/story";
import { book, moduleRoot } from "./common";
import { appendix } from "./mmParser";
import { equipment } from "./phbParser";
import { defragmentSmallCaps } from "./lmopNormalizer";
const maps = [
  "cragmaw_hideout",
  "phandalin",
  "redbrand_hideout",
  "thundertree",
  "cragmaw_castle",
  "wave_echo_cave",
  "region",
];
const sizes = [
  [1690, 1135],
  [1400, 865],
  [1400, 895],
  [1400, 875],
  [1400, 895],
  [1400, 2005],
  [1489, 2105],
];
export async function assets() {
  const dir = "modules/lmop/assets/";
  fs.mkdirSync(dir, { recursive: true });
  let idx = 0;
  const manifest: Record<string, string> = {};
  for (const file of fs
    .readdirSync(moduleRoot)
    .filter((t) => t.endsWith(".jpg"))
    .sort()) {
    const map = file.includes("-karta-"),
      name = map
        ? "map_" + maps[idx] + ".jpg"
        : "art_" + file.split("fandelvera-")[1]!.replaceAll("-", "_");
    const { width, height } = await sharp(moduleRoot + file).metadata();
    if (map && sizes[idx++]?.join() != [width, height].join())
      throw Error(file);
    fs.copyFileSync(moduleRoot + file, dir + name);
    manifest[name] = file;
  }
  return manifest;
}
const chapter = [1, 1, 2, 2, 3, 3, 4, 3, 3, 3],
  chapters = ["vvedenie", "glava-1", "glava-2", "glava-3", "glava-4"].map((f) =>
    book(f).split("\n"),
  );
const roomId = (a: number, n: number) => codes[a] + "_" + n;
const moduleMonsters = appendix().map((t) => ({
  ...t,
  tokenAsset: portraits[t.id],
}));
const scripts = {
  flood: "cragmaw_flood_wave",
  retreat: "venomfang_retreat_check",
  ambient: "wave_echo_rolling_thunder",
  empower: "spell_forge_empower",
};
const clean = (s: string) => s.replace(/-\n/g, "").replace(/\s+/g, " ").trim();
function getText(a: number, n: number) {
  if (a === 0)
    return n === 0
      ? clean(
          chapters[1]!
            .join("\n")
            .match(/Вы продвигались[\s\S]+?густыми зарослями\./)![0],
        )
      : "Среди кустов вьётся вытоптанная тропа. На сырой земле видны следы волочения.";
  if (a === 2)
    return [
      "В общем зале пахнет хлебом и яблочным сидром. За стойкой вас замечает хозяин.",
      "Полки до потолка заставлены мешками муки и шахтёрскими припасами.",
      "Над входом на щите красуется синий лев.",
      "Старатели взвешивают на маленьких весах самородки.",
      "Ветви яблонь нависают над низкой оградой.",
      "В выложенной из серого камня часовне мерцают свечи.",
      "У дверей ратуши прибито объявление о награде.",
      "За изгородью мальчишка размахивает деревянным мечом.",
      "Возле грязной таверны переговариваются люди в красных плащах.",
      "На склоне видны руины поместья.",
      "Слышен перезвон молота и наковальни.",
      "Путники отдыхают у колодца.",
      "Крыльцо покрыто тонким слоем стружки.",
      "Двери закрыты. Из трубы вьётся дым.",
      "У входа в дом дежурит стражник.",
    ][n]!;
  if (a >= 7)
    return [
      "За сплетением ветвей виднеется жилище. С каждым шагом становится холоднее.",
      "Рядом с обвалившейся башней разбит яркий шатёр.",
      "Из тёмного провала между скал тянет дымом.",
    ][a - 7]!;
  const start = lines[a]![n]! - 1;
  return clean(chapters[chapter[a]!]!.slice(start, start + 4).join("\n")).split(
    /(?<=[.!?]) /,
  )[0]!;
}
export function buildPack(): Pack {
  const rooms: RoomNode[] = [],
    doors: DoorConnection[] = [],
    battlemaps: BattlemapCalibration[] = [],
    encounters: EncounterDefinition[] = [],
    loreChunks: LoreRagChunk[] = [];
  const entry: Record<string, string> = {};
  const regionPins: RegionPin[] = areas.map(
    ([locationId, nameRu, x, y], i) => ({
      locationId,
      nameRu,
      xNorm: x / 700,
      yNorm: y / 990,
      iconType: i === 2 ? "town" : i === 0 ? "camp" : "dungeon",
      initiallyDiscovered: i === 0 || i === 2,
      spoilerCoverPatch: [0, 2, 3].includes(i)
        ? undefined
        : {
            xNorm: [0, 292, 0, 0, 276, 313, 391, 438, 550, 520][i]! / 700,
            yNorm: [0, 643, 0, 0, 450, 550, 696, 501, 552, 625][i]! / 990,
            widthNorm: (i === 1 ? 88 : 122) / 700,
            heightNorm: (i === 7 ? 32 : 58) / 990,
          },
      travelRoutes: areas.flatMap(([targetLocationId, , tx, ty], j) => {
        if (i === j) return [];
        const distanceMiles =
          (i === 2 && j === 3) || (i === 3 && j === 2)
            ? 1
            : Math.max(1, Math.round(Math.hypot(x - tx, y - ty) / 30) * 5);
        return [
          {
            targetLocationId,
            distanceMiles,
            terrain: "trail" as const,
            baseTravelHours: distanceMiles / 3,
            encounterRisk:
              distanceMiles < 20 ? ("none" as const) : ("medium" as const),
          },
        ];
      }),
    }),
  );
  areas.forEach(([locationId, label], a) => {
    entry[locationId] = roomId(a, 1);
    const scale = [3, 5].includes(a) ? 1000 : 700,
      [w, h] = sizes[a - 1] ?? [800, 640],
      ratio = w! / scale;
    const cell = [40, 22.55, 20, 31.85, 22.4, 30.4, 9.62][a] ?? 40,
      subGridMultiplier = a === 6 ? 2 : 1;
    const ox = [0, 10, 0, 22, 13, 11, 3][a] ?? 0,
      oy = [0, 8, 0, 17, 7, 25, 4][a] ?? 0;
    const map: BattlemapCalibration = {
      id: a === 2 ? "town_phandalin" : "bm_" + locationId,
      locationId,
      nameRu: label,
      imageAsset: "map_" + locationId + ".jpg",
      imageWidthPx: w!,
      imageHeightPx: h!,
      printedFeetPerSquare: a === 6 ? 10 : 5,
      tacticalFeetPerCell: 5,
      subGridMultiplier,
      originX: ox * ratio,
      originY: oy * ratio,
      cellSizePx: cell * ratio,
      gridCols: Math.floor((scale - ox) / cell),
      gridRows: Math.floor((h! / ratio - oy) / cell),
      ...terrain(locationId),
      spoilerOverlays: (masks[a] ?? []).map(([flag, x, y, r], i) => ({
        id: "patch_" + i,
        revealConditionFlag: flag,
        xPx: Math.floor((x - r) * ratio),
        yPx: Math.floor((y - r) * ratio),
        wPx: Math.ceil(2 * r * ratio),
        hPx: Math.ceil(2 * r * ratio),
        fillStyle: "stone_blur",
      })),
    };
    if (a > 0 && a <= 6) battlemaps.push(map);
    const coords = pins[a]?.split(" ").map(Number);
    const sections = names[a]!.split("|");
    sections.forEach((nameRu, j) => {
      const id = roomId(a, j + 1),
        x = coords?.[2 * j] ?? 350,
        y = coords?.[2 * j + 1] ?? 250,
        n = chapter[a]!,
        start = lines[a]?.[j];
      const boxedTextRu = getText(a, j);
      const cx = Math.floor((x - ox) / cell),
        cy = Math.floor((y - oy) / cell);
      const room: RoomNode = {
        id,
        nameRu,
        locationId,
        mapCode: String(j + 1),
        lighting: [1, 3, 5, 6].includes(a) ? "darkness" : "bright",
        boxedTextRu,
        dmNotesRu: start
          ? defragmentSmallCaps(
              chapters[n]!.slice(
                start - 1,
                lines[a]?.[j + 1] ?? start + 35,
              ).join("\n"),
            )
          : boxedTextRu,
        pinXNorm: x / scale,
        pinYNorm: (y * ratio) / h!,
        fogRevealPolygon: [
          { x: cx - 3, y: cy - 3 },
          { x: cx + 4, y: cy - 3 },
          { x: cx + 4, y: cy + 4 },
          { x: cx - 3, y: cy + 4 },
        ],
        pois: choices
          .filter((c) => c.room === id)
          .map((c) => ({
            id: c.id,
            nameRu: c.nameRu,
            descriptionRu: c.textRu,
            kind: c.npc ? "npc" : c.items ? "loot_container" : "interactable",
            discovered: true,
            linkedNpcId: c.npc,
          })),
        traps: [],
        encounterIds: [],
        ambientAudioTrack: a === 6 ? scripts.ambient : undefined,
      };
      if (["road_2", "rb_3", "cc_2", "we_8"].includes(id)) {
        const trapId = "trap_" + id;
        room.traps.push({
          id: trapId,
          nameRu:
            id === "cc_2" ? "Обвал" : id === "we_8" ? "Ядовитые споры" : "Яма",
          roomId: id,
          state: "armed",
          detectDc: 15,
          disarmDc: 15,
          saveAbility: a === 6 ? "CON" : "DEX",
          saveDc: a === 6 ? 11 : a === 0 ? 10 : 15,
          damageDice: a === 0 ? "1d6" : a === 5 ? "3d6" : "2d6",
          damageType: a === 6 ? "poison" : "bludgeoning",
          triggerDescriptionRu: "Опасный участок пути",
        });
        if (a === 0)
          room.traps.push({
            ...room.traps[0]!,
            id: "snare",
            nameRu: "Силок",
            detectDc: 12,
            damageDice: "0",
            effectCondition: "restrained",
          });
      }
      rooms.push(room);
      const encounter = battles[id];
      if (encounter) {
        const procedural = a === 0 || a === 2 || a > 6,
          mx = procedural ? 10 : Math.max(4, Math.min(map.gridCols - 6, cx)),
          my = procedural ? 7 : Math.max(3, Math.min(map.gridRows - 6, cy));
        const enemySpawns: EncounterDefinition["enemySpawns"] = [];
        let xpRewardTotal = 0;
        for (const str of encounter.split(" ")) {
          const [monsterTemplateId, count = "1", custom, hp] = str.split(":");
          for (let k = 0; k < +count; k++) {
            const i = enemySpawns.length;
            enemySpawns.push({
              monsterTemplateId: monsterTemplateId!,
              customNameRu: custom?.replaceAll("_", " "),
              hpOverride: hp ? +hp : undefined,
              gridX: mx + 1 + 2 * (i % 3),
              gridY: my - 2 + 2 * Math.floor(i / 3),
            });
            xpRewardTotal += moduleMonsters.find(
              (m) => m.id === monsterTemplateId,
            )!.xp;
          }
        }
        const hook =
          id === "ch_7"
            ? scripts.flood
            : id === "tt_7"
              ? scripts.retreat
              : id === "we_15"
                ? scripts.empower
                : a === 6
                  ? scripts.ambient
                  : undefined;
        const eid = "enc_" + id;
        room.encounterIds.push(eid);
        const parleyPossible = choices.some((c) => c.room === id && c.parley);
        encounters.push({
          id: eid,
          nameRu,
          roomId: id,
          locationId,
          battlemapId: procedural
            ? "bm_" +
              (a === 0
                ? "goblin_ambush"
                : a === 2
                  ? "phandalin_street"
                  : locationId)
            : map.id,
          triggerConditionRu: "Вход в область",
          isOptionalOrAvoidable: parleyPossible,
          parleyPossible,
          partyEntryCells: [0, 1, 2, 3].map((i) => ({
            x: mx - 3 + (i % 2),
            y: my - 1 + Math.floor(i / 2),
          })),
          enemySpawns,
          xpRewardTotal,
          victoryFlagsToSet: ["clear_" + id],
          defeatFallbackHook: a === 0 ? "robbed" : undefined,
          environmentalRules: hook
            ? [
                {
                  ruleId: hook,
                  nameRu,
                  descriptionRu: boxedTextRu,
                  scriptedTriggerKey: hook,
                },
              ]
            : [],
        });
      }
      loreChunks.push({
        chunkId: "scene_" + id,
        sourceFile: "glava-" + n + ".md",
        chapterNumber: n,
        roomId: id,
        locationId,
        tags: [nameRu],
        spoilerGateFlags: ["visited_" + id],
        isDmSecret: false,
        contentRu: boxedTextRu,
      });
    });
    for (const path of (paths[a] ?? "").split(" ").filter(Boolean)) {
      const [u, v] = path.match(/\d+/g)!.map(Number),
        secret = path.endsWith("s"),
        lock = path.endsWith("l"),
        climb = path.endsWith("c");
      doors.push({
        id: (secret ? "secret_" : "") + "door_" + codes[a] + "_" + u + "_" + v,
        fromRoomId: roomId(a, u!),
        toRoomId: roomId(a, v!),
        kind: secret
          ? "secret_door"
          : lock
            ? "locked_door"
            : climb
              ? "chimney_climb"
              : "open_passage",
        state: secret ? "hidden" : lock ? "locked" : "open",
        detectDc: secret ? (a === 5 ? 10 : 15) : undefined,
        pickLockDc: lock ? 15 : undefined,
        forceOpenDc: climb ? 10 : lock ? 15 : undefined,
      });
    }
  });
  chapters.forEach((lines, chapterNumber) => {
    const words = defragmentSmallCaps(lines.join("\n")).split(/\s+/);
    for (let i = 0; i < words.length; i += 380) {
      const contentRu = words.slice(i, i + 420).join(" "),
        chunkId = "book_" + chapterNumber + "_" + i;
      const tags = npcs
        .filter((n) => contentRu.includes(n.nameRu.split(" ")[0]!))
        .map((n) => n.id);
      const gates = ["chapter_" + chapterNumber];
      if (/Ярно|Альбрек/i.test(contentRu))
        gates.push("found_black_spider_letter");
      if (/Неззнар|Ч[ёе]рн[а-я]+ Паук/iu.test(contentRu))
        gates.push("boss_defeated");
      if (/ловуш|тайн|секрет/i.test(contentRu)) gates.push("secret_" + chunkId);
      loreChunks.push({
        chunkId,
        sourceFile: chapterNumber
          ? "glava-" + chapterNumber + ".md"
          : "vvedenie.md",
        chapterNumber,
        tags,
        spoilerGateFlags: gates,
        isDmSecret: true,
        contentRu,
      });
    }
  });
  return Pack.parse({
    id: "lmop",
    version: "1.0.0",
    titleRu: "Затерянные рудники Фанделвера",
    subtitleRu: "Побережье Меча",
    recommendedLevels: { min: 1, max: 5 },
    recommendedPartySize: { min: 1, max: 4 },
    theme: {
      presetId: "sword_coast_classic",
      primaryAccentHex: "#d6af68",
      panelBgHex: "#182021",
      surfaceBgHex: "#101616",
      parchmentTintHex: "#eddbb7",
      fogStyle: "parchment_ink",
      ambientPalette: ["Лес", "Пещера"],
    },
    aiDmSystemPersonaRu:
      "Веди приключение на Побережье Меча. Дай голос жителям и оставь выбор героям.",
    startingLocationId: "road",
    startingRoomId: "road_1",
    startingWorldDate: {
      calendarNameRu: "Календарь Харптоса",
      day: 1,
      hour: 8,
      weatherRu: "Ясно",
    },
    pregeneratedCharacters: heroes,
    regionalMap: {
      id: "region_sword_coast",
      nameRu: "Побережье Меча",
      imageAsset: "map_region.jpg",
      widthPx: 1489,
      heightPx: 2105,
      scaleTextRu: "1 гекс = 5 миль",
      milesPerHex: 5,
      pins: regionPins,
    },
    rooms,
    doors,
    npcs,
    factions,
    quests,
    encounters,
    moduleMonsters,
    moduleItems: items,
    battlemaps,
    loreChunks,
    choices,
    entry,
    scripts,
    itemTraits: {
      dragonguard: ["dragon_breath_advantage"],
      lightbringer: ["radiant_light"],
    },
    arenas: {
      bm_goblin_ambush: "road",
      bm_phandalin_street: "street",
      bm_old_owl_well: "tower",
      bm_wyvern_tor: "cave",
    },
    variants,
    shops: {
      barthen: [
        ...equipment
          .filter((t) => t.costGp <= 25 && t.category === "gear")
          .map((t) => t.id),
        "healing",
      ],
      linene: equipment
        .filter((t) => t.weaponData || t.armorData)
        .map((t) => t.id),
    },
    protectedTerms: {
      found_black_spider_letter: [
        "ярно",
        "альбрек",
        "черный паук",
        "черного паука",
      ],
      visited_we_19: ["неззнар"],
    },
    art: "art_glava_1_illustratsiya.jpg",
    roaming: [
      "stirge",
      "ghoul",
      "ogre",
      "goblin",
      "hobgoblin",
      "orc",
      "owlbear",
    ],
    epilogue: {
      sildar_rescued: "Сильдар восстанавливает порядок.",
      gundren_rescued: "Гандрен открывает рудник.",
      nundro_rescued: "Нудро снова работает вместе с братом.",
      venomfang_defeated: "Над башней вновь летают птицы.",
      captured_rb_12: "Ярно предстанет перед судом.",
    },
    enemyFeatures: {
      goblin: ["nimble", "ambush"],
      wolf: ["pack", "trip"],
      bugbear: ["surprise"],
      hobgoblin: ["martial"],
      zombie: ["fortitude"],
      ochre_jelly: ["split"],
      nothic: ["gaze"],
      ghoul: ["paralysis"],
      green_dragon: ["breath"],
      spectator: ["rays", "reflect"],
      flameskull: ["fireball", "reform"],
      wraith: ["drain", "phase"],
      stirge: ["attach"],
      redbrand: ["multi"],
      owlbear: ["multi"],
      evil_mage: ["missiles"],
      spider_mage: ["missiles"],
    },
    worldClockEvents: [
      {
        id: "reminder",
        triggerDay: 4,
        titleRu: "Долгая дорога",
        effectDescriptionRu: "Пора узнать, что случилось с Гандреном.",
        cancelledByFlags: ["gundren_rescued"],
        flagsToSet: { reminder: true },
      },
    ],
    antagonistDirector: {
      antagonistNpcId: "spider",
      threatMeterFlag: "threat",
      maxThreat: 3,
      escalationThresholds: [
        {
          threshold: 1,
          eventId: "noticed",
          descriptionRu: "За вами следят.",
          dmDirectiveRu: "Покажи ощущение слежки без имён.",
        },
      ],
    },
  });
}
