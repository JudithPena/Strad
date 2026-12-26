import { test, expect } from "vitest";
import { hero, pack, lib } from "../../engine/tests/fixtures";
import { MutationValidator, context, init } from "@chronicle/engine";
import {
  MockLlmAdapter,
  ContextAssembler,
  BM25,
  PlayerViewProjection,
  narrate,
  confirm,
  repairJsonRetry,
} from "../src";
const fixture = () => {
  const s = init("test", "Тест", pack, lib, [hero(3)], 42);
  s.room = "rb_1";
  s.flags = {};
  return context(s, pack, lib);
};
const reply = (...proposedToolCalls: unknown[]) =>
  JSON.stringify({
    narrationRu: "Впереди темно.",
    dialogueLines: [],
    proposedToolCalls,
    suggestedActions: [],
  });
test("Закрытая комната и секреты за пределами проекции", () => {
  const c = fixture();
  const inspect = () => [
    ContextAssembler(c, "milo", "ищу следы").currentScene,
    PlayerViewProjection(c).scene,
  ];
  for (const scene of inspect())
    expect(scene.visibleExits.some((t) => t.doorId.includes("secret"))).toBe(
      false,
    );
  expect(
    JSON.stringify([
      ContextAssembler(c, "milo", "ищу следы"),
      PlayerViewProjection(c),
    ]),
  ).not.toMatch(
    /Ярно|Альбрек|Неззнар|Чёрный Паук|dmNotesRu|secret_door_rb_1_2|trap_rb_3|rb_2"/i,
  );
  c.s.flags.secret_door_rb_1_2_found = true;
  for (const scene of inspect())
    expect(
      scene.visibleExits.some((t) => t.doorId === "secret_door_rb_1_2"),
    ).toBe(true);
});
test("BM25 проверяет все флаги и исключает закрытые фрагменты", () => {
  const s = fixture().s;
  const doc = {
    ...pack.loreChunks[0]!,
    locationId: "test",
    roomId: "rb_1",
    contentRu: "Серебряный гребень",
    spoilerGateFlags: ["a", "b"],
  };
  const db = new BM25([doc, { ...doc, isDmSecret: true }]);
  s.flags.a = true;
  expect(db.search("гребень", s, "test")).toEqual([]);
  s.flags.b = true;
  expect(db.search("гребень", s, "test")).toEqual([doc.contentRu]);
  expect(db.search("гребень", s, "else")).toEqual([]);
});
test("Запрещены выдуманный лут, повтор, невозможная проверка и проход", () => {
  const c = fixture();
  const loot = {
    tool: "grant_loot_or_item",
    recipientCharacterId: "milo",
    sourcePoiId: "cargo",
    itemTemplateId: "healing",
  } as const;
  expect(
    MutationValidator(c, { tool: "move_party_to_room", targetRoomId: "rb_2" })
      .accepted,
  ).toBe(false);
  c.s.room = "rb_4";
  c.s.flags.clear_rb_4 = true;
  expect(
    MutationValidator(c, { tool: "move_party_to_room", targetRoomId: "rb_6" })
      .accepted,
  ).toBe(false);
  c.s.room = "ch_8";
  c.s.flags.clear_ch_8 = true;
  expect(
    MutationValidator(c, { ...loot, itemTemplateId: "vorpal_sword_plus_99" })
      .accepted,
  ).toBe(false);
  expect(MutationValidator(c, loot).accepted).toBe(true);
  c.s.flags.cargo = true;
  expect(MutationValidator(c, loot).accepted).toBe(false);
  expect(
    MutationValidator(c, {
      tool: "request_ability_check",
      characterId: "milo",
      dc: 999,
      reasonRu: "Тест",
      ability: "STR",
    }).accepted,
  ).toBe(false);
});
test("Фаза броска не применяет попутные предложения", async () => {
  const c = fixture(),
    h = c.s.party[0]!,
    gift = {
      tool: "grant_inspiration",
      characterId: "milo",
      reasonRu: "Смелость",
    };
  const mock = new MockLlmAdapter([
    reply(gift, {
      tool: "request_ability_check",
      characterId: "milo",
      dc: 12,
      reasonRu: "Следы",
      ability: "WIS",
      skill: "perception",
    }),
    reply(gift),
  ]);
  await narrate(c, h, "Проверяю стену", mock);
  expect(c.s.pending).toBeDefined();
  expect(h.inspiration).toBe(false);
  expect(c.r.counter).toBe(0);
  await confirm(c, false, mock);
  expect(mock.prompts[1]).toContain("resolvedDiceRolls");
  expect(h.inspiration).toBe(true);
  expect(c.s.pending).toBeUndefined();
});
test("Ограда, запятая, один повтор и автономный режим", async () => {
  const a = new MockLlmAdapter([
    "не JSON",
    "\x60\x60\x60json\n" + reply().replace("]}", "],}") + "\n\x60\x60\x60",
  ]);
  expect((await repairJsonRetry(a, "", "")).narrationRu).toBe("Впереди темно.");
  expect(a.prompts).toHaveLength(2);
  const c = fixture(),
    mock = new MockLlmAdapter(["?", "?", "?"]);
  await narrate(c, c.s.party[0]!, "Жду", mock);
  expect(mock.prompts).toHaveLength(2);
  expect(c.s.speech?.narrationRu).toBe(
    pack.rooms.find((r) => r.id === "rb_1")!.boxedTextRu,
  );
});

test("Неизвестный собеседник из ответа модели не попадает в журнал и проекцию", async () => {
  const c = fixture();
  const adapter = new MockLlmAdapter([
    JSON.stringify({
      narrationRu: "Ветер гонит пыль.",
      dialogueLines: [
        {
          speakerKind: "npc",
          speakerId: "player",
          speakerNameRu: "Выдуманный",
          textRu: "Скрытая реплика",
        },
      ],
      proposedToolCalls: [],
      suggestedActions: [],
    }),
  ]);
  await narrate(c, c.s.party[0]!, "Кто рядом?", adapter);
  expect(c.s.log.at(-1)?.text).toBe("Ветер гонит пыль.");
  expect(JSON.stringify(PlayerViewProjection(c))).not.toMatch(
    /Выдуманный|Скрытая реплика/,
  );
});
test("Базовый рассказчик применяет предложенный осмотр и не просит ключ", async () => {
  const c = fixture(),
    h = c.s.party[0]!;
  await narrate(c, h, "Жду");
  await narrate(c, h, c.s.speech!.suggestedActions[0]!.intentTextRu);
  expect(c.s.log.some((t) => t.kind === "ABILITY_CHECK_RESOLVED")).toBe(true);
  expect(c.s.time).toBe(481);
});

import { applyChoice, clock, price } from "@chronicle/engine";
test("Указания антагониста доступны только после события, шкала угрозы ограничена модулем", () => {
  const c = fixture();
  c.m = {
    ...pack,
    antagonistDirector: {
      antagonistNpcId: "watcher",
      threatMeterFlag: "alert",
      maxThreat: 5,
      escalationThresholds: [
        {
          eventId: "watched",
          threshold: 3,
          descriptionRu: "За вами наблюдают.",
          dmDirectiveRu: "Раздаётся шорох в кустах.",
        },
      ],
    },
    ruleModifiers: { customRestRulesRu: "Не засыпайте в тумане." },
  };
  const tone = () => ContextAssembler(c, "milo", "слушаю").toneGuidelinesRu;
  clock(c, 1);
  expect(tone()).toContain("тумане");
  expect(tone()).not.toContain("шорох");
  c.s.flags.alert = 9;
  clock(c, 1);
  expect(c.s.flags.alert).toBe(5);
  expect(tone()).toContain("шорох");
  expect(JSON.stringify(PlayerViewProjection(c))).not.toContain("шорох");
});
test("Задание фракции меняет звание и цену, выдача награды однократна", () => {
  const c = fixture();
  c.s.room = "town_4";
  Object.assign(c.s.flags, { offer: true, found_black_spider_letter: true });
  const choice = pack.choices.find((t) => t.id === "letters")!;
  expect(price(c, 50)).toBe(50);
  applyChoice(c, choice, c.s.party[0]!);
  expect(
    PlayerViewProjection(c).factions.find((t) => t.name === "Жентарим")?.rank
      ?.titleRu,
  ).toBe("Союзник");
  expect(price(c, 50)).toBe(45);
  expect(() => applyChoice(c, choice, c.s.party[0]!)).toThrow();
});

test.each(["Неззнар ждёт в руднике.", "На кости 20, вы наносите 999 урона."])(
  "Рассказчик отклоняет неподтверждённые сведения · %s",
  async (narrationRu) => {
    const c = fixture();
    const adapter = new MockLlmAdapter([
      JSON.stringify({
        narrationRu,
        dialogueLines: [],
        suggestedActions: [],
        proposedToolCalls: [
          {
            tool: "grant_inspiration",
            characterId: "milo",
            reasonRu: "Подлог",
          },
        ],
      }),
    ]);
    await narrate(c, c.s.party[0]!, "Что я вижу?", adapter);
    expect(c.s.log.some((t) => t.kind === "FALLBACK")).toBe(true);
    expect(c.s.party[0]!.inspiration).toBe(false);
    expect(JSON.stringify(PlayerViewProjection(c))).not.toContain(narrationRu);
  },
);
