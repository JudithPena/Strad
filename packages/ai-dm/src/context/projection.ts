import {
  conditions,
  AiDmContextPacketSchema,
  type AiDmContextPacket,
  type LoreRagChunk,
  type DiceRollRecord,
  type SafeRoomContext,
  type Pack,
} from "@chronicle/shared";
import {
  type Context,
  type Game,
  room,
  items,
  exits,
  locked,
  allowed,
  choices,
  encounter,
  allowedLevel,
  theme,
  rank,
  price,
  key,
  at,
} from "@chronicle/engine";
const tokens = (text: string): string[] =>
  text
    .toLowerCase()
    .replaceAll("ё", "е")
    .match(/[а-яa-z0-9]+/gu) ?? [];
export class BM25 {
  private rows;
  constructor(chunks: LoreRagChunk[]) {
    this.rows = chunks
      .filter((t) => !t.isDmSecret)
      .map((t) => ({ t, words: tokens(t.tags.join(" ") + " " + t.contentRu) }));
  }
  search(query: string, s: Game, location: string) {
    const rows = this.rows.filter(
      ({ t }) =>
        (!t.roomId || t.roomId === s.room) &&
        (!t.locationId || t.locationId === location) &&
        allowed(s, t.spoilerGateFlags),
    );
    const mean =
      rows.reduce((n, r) => n + r.words.length, 0) / (rows.length || 1) || 1;
    const terms = [...new Set(tokens(query))].map((word) => {
      const n = rows.filter((r) => r.words.includes(word)).length;
      return { word, idf: Math.log(1 + (rows.length - n + 0.5) / (n + 0.5)) };
    });
    return rows
      .map((r) => ({
        text: r.t.contentRu,
        score: terms.reduce((a, { word, idf }) => {
          const f = r.words.filter((w) => w === word).length;
          return (
            a +
            (idf * f * 2.2) /
              (f + 1.2 * (0.25 + (0.75 * r.words.length) / mean))
          );
        }, 0),
      }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((r) => r.text);
  }
}
const cache = new WeakMap<Pack, BM25>();
const questList = ({ m, s }: Context) =>
  m.quests
    .filter((q) => s.quests[q.id])
    .map((q) => ({
      id: q.id,
      titleRu: q.titleRu,
      status: s.quests[q.id]!,
      descriptionRu: q.descriptionRu,
    }));
const place = (c: Context): SafeRoomContext => {
  const { m, s } = c,
    r = room(c);
  return {
    roomId: s.room,
    roomNameRu: r.nameRu,
    locationId: r.locationId,
    locationNameRu: m.regionalMap.pins.find(
      (t) => t.locationId === r.locationId,
    )!.nameRu,
    lighting: r.lighting,
    alreadyVisited: !!s.flags["visited_" + s.room],
    boxedTextRu: r.boxedTextRu,
    visibleExits: exits(c).map((d, i) => ({
      doorId: d.id,
      labelRu: s.flags["visited_" + d.toRoomId]
        ? m.rooms.find((r) => r.id === d.toRoomId)!.nameRu
        : (d.kind === "secret_door"
            ? "Тайная дверь"
            : locked(s, d)
              ? "Запертая дверь"
              : "Проход") +
          " " +
          (i + 1),
      state: locked(s, d) ? "locked" : "open",
    })),
    visibleFeaturesRu: r.traps
      .filter((t) => s.flags[t.id + "_found"])
      .map((t) => t.nameRu),
    visiblePois: choices(c).map((t) => ({
      poiId: t.id,
      nameRu: t.nameRu,
      kind: "interactable",
    })),
    presentNpcs: m.npcs
      .filter(
        (n) =>
          n.homeRoomId === s.room &&
          (!encounter(c) || n.initialDisposition === "neutral"),
      )
      .map((n) => ({
        npcId: n.id,
        nameRu: n.nameRu,
        roleRu: n.titleOrRoleRu,
        disposition:
          (["hostile", "unfriendly", "neutral", "friendly", "allied"] as const)[
            Math.min(
              4,
              Math.max(
                0,
                [
                  "hostile",
                  "unfriendly",
                  "neutral",
                  "friendly",
                  "allied",
                ].indexOf(n.initialDisposition) +
                  Number(s.flags["attitude_" + n.id] ?? 0),
              ),
            )
          ] ?? n.initialDisposition,
        personalitySummaryRu: n.personalitySummaryRu,
        speechStyleRu: n.speechStyleRu,
        knownSafeTopicsRu: n.dialogueTopics
          .filter((t) => allowed(s, t.requiredFlags, t.forbiddenFlags))
          .map((t) => t.infoRu),
      })),
    latentCheckHints: [],
  };
};
export function time(s: Game) {
  return (
    "День " +
    (1 + Math.floor(s.time / 1440)) +
    " · " +
    String(Math.floor(s.time / 60) % 24).padStart(2, "0") +
    ":" +
    String(s.time % 60).padStart(2, "0")
  );
}
export function ContextAssembler(
  c: Context,
  actorCharacterId: string,
  textRu: string,
  resolvedDiceRolls?: DiceRollRecord[],
): AiDmContextPacket {
  const { m, s, l } = c,
    currentScene = place(c);
  if (!cache.has(m)) cache.set(m, new BM25(m.loreChunks));
  const mode = s.combat
    ? "combat_stunt"
    : currentScene.presentNpcs.length
      ? "dialogue"
      : "exploration";
  return AiDmContextPacketSchema.parse({
    mode,
    campaignId: s.id,
    toneGuidelinesRu: [
      m.aiDmSystemPersonaRu,
      m.ruleModifiers?.customRestRulesRu,
      ...(m.antagonistDirector?.escalationThresholds
        .filter((t) => s.flags[t.eventId])
        .map((t) => t.dmDirectiveRu) ?? []),
    ]
      .filter(Boolean)
      .join("\n"),
    worldClockDisplayRu: time(s),
    weatherRu: m.startingWorldDate.weatherRu,
    partySummary: s.party.map((h) => ({
      characterId: h.id,
      name: h.name,
      raceAndClassRu: [
        l.races.find((v) => v.id === h.raceId)?.nameRu,
        ...h.classes.map(
          (k) => l.classes.find((t) => t.id === k.classId)?.nameRu,
        ),
      ].join(" · "),
      level: h.totalLevel,
      hpText: h.currentHp + "/" + h.maxHp,
      conditionsRu: h.conditions.map((t) => conditions[t.id]),
      passivePerception: h.senses.passivePerception,
      keyTraitsRu: h.personality.traits.join(", "),
      isCompanionAiVoiced: h.controlMode === "player_combat_ai_rp",
    })),
    currentScene,
    memory: {
      campaignSummaryRu: s.summary,
      recentSessionSummaryRu: s.memory,
      activeQuestSummaries: questList(c)
        .filter((q) => q.status === "active")
        .map((q) => ({
          questId: q.id,
          titleRu: q.titleRu,
          currentStageRu: q.descriptionRu,
        })),
      recentTurns: s.log
        .filter((l) =>
          ["PLAYER", "DM", "INTERACTION", "ABILITY_CHECK_RESOLVED"].includes(
            l.kind,
          ),
        )
        .slice(-10)
        .map((l) => ({
          turnNumber: l.turn,
          speaker:
            l.kind === "PLAYER" ? "player" : l.roll ? "system_roll" : "dm",
          textRu: l.text.slice(0, 450),
        })),
      ragLoreChunksRu: cache.get(m)!.search(textRu, s, currentScene.locationId),
    },
    resolvedDiceRolls,
    playerInput: { actorCharacterId, textRu },
  });
}
export function PlayerViewProjection(c: Context) {
  const { s, m } = c,
    r = room(c),
    scene = place(c),
    map = m.battlemaps.find((t) => t.locationId === r.locationId),
    town =
      m.regionalMap.pins.find((p) => p.locationId === r.locationId)
        ?.iconType === "town";
  const combat = structuredClone(s.combat);
  if (combat) {
    for (const [id, u] of Object.entries(combat.combatants))
      if (
        u.faction === "enemy" &&
        (u.isHidden || !combat.visibleCells.includes(key(at(u))))
      )
        delete combat.combatants[id];
    const active = combat.turnOrder[combat.turnIndex]!;
    combat.turnOrder = combat.turnOrder.filter((id) => combat.combatants[id]);
    combat.turnIndex = Math.max(0, combat.turnOrder.indexOf(active));
  }
  const pins = m.regionalMap.pins.filter(
      (p) => s.flags["known_" + p.locationId],
    ),
    routes = pins.find((p) => p.locationId === scene.locationId)?.travelRoutes;
  const pending = s.pending;
  const shop = scene.presentNpcs
    .map((n) => m.npcs.find((t) => t.id === n.npcId)?.shopInventoryId)
    .find(Boolean);
  const { imageAsset, widthPx, heightPx } = m.regionalMap;
  return {
    id: s.id,
    moduleId: m.id,
    name: s.name,
    title: m.titleRu,
    theme: theme(m),
    time: time(s),
    turn: s.turn,
    room: s.room,
    scene,
    party: s.party,
    levels: s.party.map((h) => allowedLevel(s, h)),
    settings: s.settings,
    tokenArt: Object.fromEntries(
      Object.values(combat?.combatants ?? {}).flatMap((t) => {
        const file =
          t.faction === "party"
            ? s.party.find((p) => p.id === t.sourceId)?.tokenAsset
            : m.moduleMonsters.find((p) => p.id === t.sourceId)?.tokenAsset;
        return file ? [[t.combatantId, file] as const] : [];
      }),
    ),
    arenaStyle: combat ? m.arenas[combat.battlemapId] : undefined,
    combat,
    log: s.log.slice(-120),
    speech: s.speech,
    defeated: !!s.flags.defeated,
    shop: shop ? m.shops[shop] : undefined,
    wares: shop
      ? items(c)
          .filter((t) => m.shops[shop]?.includes(t.id))
          .map((t) => ({
            id: t.id,
            nameRu: t.nameRu,
            costGp: price(c, t.costGp),
          }))
      : [],
    carried: items(c).filter((t) =>
      s.party.some((h) =>
        h.inventory.some((i) => i.templateId === t.id && i.isIdentified),
      ),
    ),
    exits: exits(c).map((d, i) => ({
      id: d.toRoomId,
      label: scene.visibleExits[i]!.labelRu,
    })),
    traps: r.traps
      .filter((t) => s.flags[t.id + "_found"] && !s.flags[t.id + "_safe"])
      .map((t) => ({ id: t.id, name: t.nameRu })),
    journal: questList(c),
    factions: m.factions.map((t) => ({
      name: t.nameRu,
      rep: s.reputation[t.id] ?? t.initialReputation,
      rank: rank(c, t.id),
      min: t.reputationMin,
      max: t.reputationMax,
    })),
    people: m.npcs
      .filter((n) => n.homeRoomId && s.flags["visited_" + n.homeRoomId])
      .map((n) => ({ name: n.nameRu, role: n.titleOrRoleRu })),
    hasEncounter: !!encounter(c),
    pendingRoll: pending
      ? {
          reason: "reasonRu" in pending ? pending.reasonRu : "Боевой трюк",
          dc: "dc" in pending ? pending.dc : undefined,
          characterId:
            "characterId" in pending ? pending.characterId : s.party[0]!.id,
        }
      : undefined,
    region: {
      imageAsset,
      widthPx,
      heightPx,
      pins: pins.map(({ locationId, nameRu, xNorm, yNorm }) => ({
        locationId,
        nameRu,
        xNorm,
        yNorm,
        distance: routes?.find((t) => t.targetLocationId === locationId)
          ?.distanceMiles,
      })),
    },
    map: map
      ? {
          ...map,
          spoilerOverlays: undefined,
          revision: map.spoilerOverlays.filter(
            (o) => s.flags[o.revealConditionFlag],
          ).length,
          visionWalls: map.visionWalls.filter((w) => !w.doorId),
          town,
          rooms: m.rooms
            .filter(
              (t) =>
                t.locationId === r.locationId &&
                (town || s.flags["visited_" + t.id]),
            )
            .map((t) => ({
              id: t.id,
              x: t.pinXNorm,
              y: t.pinYNorm,
              name: t.nameRu,
              shop:
                town &&
                m.npcs.some((n) => n.homeRoomId === t.id && n.shopInventoryId),
              polygon: t.fogRevealPolygon,
            })),
        }
      : undefined,
    epilogue: s.flags.epilogue
      ? Object.entries(m.epilogue)
          .filter(([flag]) => s.flags[flag])
          .map(([, v]) => v)
      : undefined,
  };
}
export type View = ReturnType<typeof PlayerViewProjection>;
