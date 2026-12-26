import { test, expect } from "vitest";
import { library } from "../src/services/loader";
import { buildServer } from "../src/app";
import { MockLlmAdapter, type View } from "@chronicle/ai-dm";
const api = "/api/v1",
  base = api + "/campaigns",
  data = {
    moduleId: "lmop",
    name: "По следам обоза",
    seed: 42,
    party: ["thorgrim", "roland", "milo", "aelarion"],
  };
test("Настройки, проверка двухфазного хода в SQLite, поток и защита ключей", async () => {
  const ask = {
    tool: "request_ability_check",
    characterId: "milo",
    ability: "DEX",
    skill: "stealth",
    reasonRu: "Скрыться",
    dc: 10,
  };
  const answer = (ask: unknown[]) =>
    JSON.stringify({
      narrationRu: "Под сводами тихо.",
      suggestedActions: [],
      dialogueLines: [],
      proposedToolCalls: ask,
    });
  const mock = new MockLlmAdapter([answer([ask]), answer([]), answer([])]);
  const app = buildServer(":memory:", mock);
  try {
    const secret = "sk-test-secret-123",
      url = api + "/settings/llm";
    expect(
      (
        await app.inject({
          method: "PUT",
          url,
          payload: { provider: "openai", model: "test", apiKey: secret },
        })
      ).statusCode,
    ).toBe(200);
    const v = (
        await app.inject({ method: "POST", url: base, payload: data })
      ).json<View>(),
      u = base + "/" + v.id;
    const post = (path: string, payload: object) =>
      app.inject({ method: "POST", url: u + path, payload });
    expect(
      (await post("/turn", { text: "Крадусь", actorId: "milo" })).json<View>()
        .pendingRoll?.dc,
    ).toBe(10);
    expect((await app.inject(u)).json<View>().pendingRoll).toBeDefined();
    expect((await post("/roll", {})).statusCode).toBe(200);
    expect(mock.prompts[1]).toContain("resolvedDiceRolls");
    expect((await app.inject(u)).json<View>().pendingRoll).toBeUndefined();
    expect(
      (
        await app.inject({
          url: u + "/turn",
          method: "POST",
          headers: { accept: "text/event-stream" },
          payload: { text: "Жду" },
        })
      ).body,
    ).toContain("event: state");
    for (const path of [url, u + "/export", u])
      expect((await app.inject(path)).body).not.toContain(secret);
    expect((await app.inject(u)).body).not.toMatch(
      /dmNotesRu|secret_door|Ярно|Альбрек|Неззнар|Чёрный Паук/,
    );
  } finally {
    await app.close();
  }
});
test("Тракт → Убежище → Фандалин → Замок → Рудник → эпилог", async () => {
  const app = buildServer(":memory:");
  try {
    const first = await app.inject({
      method: "POST",
      url: base,
      payload: data,
    });
    expect(first.statusCode).toBe(200);
    let v = first.json<View>();
    const u = base + "/" + v.id;
    async function act(path: string, payload: object = {}) {
      const res = await app.inject({ url: u + path, method: "POST", payload });
      if (res.statusCode !== 200 || res.json<View>().defeated)
        throw Error(
          [
            v.room,
            path,
            res.statusCode,
            res.body.slice(0, 100),
            JSON.stringify(
              v.party.map((h) => [h.name, h.currentHp, h.deathSaves.failures]),
            ),
            v.turn,
          ].join(" "),
        );
      v = res.json<View>();
    }
    const spellId = (name: string) =>
      library.spells.find((t) => t.nameRu === name)!.id;
    async function fight() {
      let sleepCast = false;
      if (v.hasEncounter && !v.combat) await act("/combat/start");
      for (let n = 0; v.combat && n < 120; n++) {
        if (v.combat.pendingReaction)
          await act("/combat/reaction", { accept: true });
        else if (
          !sleepCast &&
          v.room === "ch_8" &&
          v.combat.turnOrder[v.combat.turnIndex] === "aelarion" &&
          !v.combat.combatants.aelarion?.hasUsedAction &&
          v.party[3]?.spellcasting.slots[0]?.current
        ) {
          const sleep = library.spells.find((t) => t.nameRu === "Усыпление")!;
          await act("/combat/intent", {
            type: "cast_spell",
            spellId: sleep.id,
            slotLevel: 1,
            targetPoint: { x: 27, y: 11 },
          });
          sleepCast = true;
        } else if (
          v.room === "we_19" &&
          v.combat.turnOrder[v.combat.turnIndex] === "aelarion" &&
          !v.combat.combatants.aelarion?.hasUsedAction &&
          v.party[3]?.spellcasting.slots[1]?.current
        ) {
          const scroll = v.party[3].inventory.find(
            (i) => i.customNotes === spellId("Огненный шар"),
          );
          if (scroll)
            await act("/combat/intent", {
              type: "cast_spell",
              spellId: spellId("Огненный шар"),
              slotLevel: 3,
              sourceId: scroll.instanceId,
              targetPoint: { x: 12, y: 14 },
            });
          else
            await act("/combat/intent", {
              type: "cast_spell",
              spellId: spellId("Дребезги"),
              slotLevel: 2,
              targetPoint: { x: 11, y: 14 },
            });
        } else await act("/combat/auto", { nonLethal: true });
      }
      expect(v.combat).toBeUndefined();
      expect(
        v.party.filter((h) => h.deathSaves.failures === 3).map((h) => h.name),
        v.room,
      ).toEqual([]);
    }
    async function rest() {
      if (v.party.some((h) => h.currentHp < h.maxHp)) {
        await act("/wait", { minutes: 1440 });
        await act("/rest", { restType: "long" });
      }
    }
    async function poi(id: string) {
      for (let n = 0; n < 25; n++) {
        await act("/poi/" + id + "/interact", { actorId: "milo" });
        if (!v.pendingRoll) return;
        await act("/roll");
        if (!v.scene.visiblePois.some((t) => t.poiId === id)) return;
      }
      throw Error(id);
    }
    const travel = async (locationId: string) => {
      await act("/travel", { locationId });
      if (v.combat) await fight();
    };
    async function enter(room: string) {
      for (let n = 0; n < 15 && v.room !== room; n++)
        await act("/room/" + room + "/enter");
      expect(v.room).toBe(room);
    }
    async function level(n: number) {
      for (const h of v.party) {
        const cls = h.classes[0]!.classId;
        const sub = (
          {
            fighter: "fighter_path_3",
            wizard: "wizard_path_1",
            rogue: "rogue_path_1",
          } as Record<string, string>
        )[cls];
        await act("/characters/" + h.id + "/level-up", {
          classId: cls,
          subclassId: sub,
          spells: n === 3 && cls === "wizard" ? [spellId("Дребезги")] : [],
          asi: n === 4 ? ["CON", "CON"] : undefined,
        });
      }
      expect(
        v.party.every((t) => t.totalLevel === n && t.deathSaves.failures < 3),
      ).toBe(true);
    }
    async function search(exit: string) {
      for (let n = 0; n < 25 && !v.exits.some((d) => d.id === exit); n++)
        await act("/search", { actorId: "thorgrim" });
      expect(v.exits.some((d) => d.id === exit)).toBe(true);
    }
    await fight();
    expect(
      v.log.filter((t) => t.kind === "CAPTURE").map((t) => t.actor),
    ).toContain("enemy_7");
    await poi("interrogate");
    await rest();
    await travel("cragmaw_hideout");
    await enter("ch_2");
    await fight();
    await rest();
    await enter("ch_1");
    await enter("ch_3");
    await poi("calm");
    await enter("ch_1");
    await enter("ch_4");
    await enter("ch_5");
    await fight();
    await rest();
    await enter("ch_7");
    await fight();
    await poi("dam");
    await act("/search", { actorId: "milo" });
    if (v.room === "ch_1") {
      await enter("ch_4");
      await enter("ch_5");
      await enter("ch_7");
    }
    await rest();
    await enter("ch_8");
    await fight();
    expect(
      v.log.some(
        (t) => t.kind === "SPELL_CAST" && t.text.includes("Усыпление"),
      ),
    ).toBe(true);
    await poi("cargo");
    await rest();
    await enter("ch_7");
    await enter("ch_5");
    await enter("ch_6");
    await poi("bargain");
    await poi("rescue");
    await level(2);
    await travel("phandalin");
    await enter("town_2");
    const before = v.party.map((t) => t.currency.gp);
    await poi("wagon");
    expect(v.party.map((t) => t.currency.gp)).toEqual(
      before.map((t) => t + 10),
    );
    expect(v.party.reduce((n, t, i) => n + t.currency.gp - before[i]!, 0)).toBe(
      40,
    );
    await act("/characters/milo/inventory", {
      action: "buy",
      itemId: "healing",
    });
    await enter("town_1");
    await poi("inn");
    await travel("redbrand_hideout");
    expect((await app.inject(u)).body).not.toMatch(
      /dmNotesRu|secret_door_rb_1_2|Ярно|Альбрек|Неззнар/,
    );
    await search("rb_2");
    await enter("rb_3");
    for (let n = 0; n < 25 && !v.traps.length; n++) await act("/search");
    expect(v.traps).toHaveLength(1);
    for (let n = 0; n < 25 && v.traps.length; n++) await poi("trap_rb_3");
    await enter("rb_4");
    await fight();
    await search("rb_7");
    await enter("rb_7");
    await search("rb_12");
    await rest();
    await enter("rb_12");
    await fight();
    await search("rb_8");
    await poi("letter");
    await level(3);
    await travel("thundertree");
    await fight();
    await enter("tt_3");
    await fight();
    await enter("tt_7");
    await poi("deceive");
    await poi("hoard");
    await travel("cragmaw_castle");
    await search("cc_11");
    await enter("cc_11");
    await rest();
    await enter("cc_14");
    await fight();
    await poi("map");
    await level(4);
    await travel("wave_echo_cave");
    expect(v.map?.subGridMultiplier).toBe(2);
    const save = (await app.inject(u + "/export")).json<{
      version: number;
      state: object;
    }>();
    await app.inject({ method: "DELETE", url: u });
    expect((await app.inject(u)).statusCode).toBe(400);
    const imported = await app.inject({
      method: "POST",
      url: base + "/import",
      payload: save,
    });
    expect(imported.json<View>()).toEqual(v);
    expect((await app.inject(u + "/export")).json<unknown>()).toEqual(save);
    await rest();
    await enter("we_2");
    await fight();
    await rest();
    await enter("we_10");
    await enter("we_18");
    await fight();
    await poi("gloves");
    await rest();
    const fire = v.party[2]!.inventory.find(
      (i) => i.customNotes === spellId("Огненный шар"),
    )!;
    await act("/characters/milo/inventory", {
      action: "transfer",
      targetId: "aelarion",
      itemId: fire.instanceId,
    });
    const mage = v.party[3]!;
    await act("/characters/aelarion/prepare", {
      spells: [...mage.spellcasting.preparedSpellIds, spellId("Доспехи мага")],
    });
    await act("/characters/aelarion/cast", {
      spellId: spellId("Доспехи мага"),
      level: 1,
    });
    await enter("we_19");
    await fight();
    expect(v.log.some((t) => t.kind === "SCROLL")).toBe(true);
    expect(
      v.party[3]!.inventory.some(
        (t) => t.customNotes === spellId("Огненный шар"),
      ),
    ).toBe(false);
    await poi("treasury");
    await enter("we_20");
    await poi("brother");
    await travel("phandalin");
    await poi("finale");
    await level(5);
    expect(v.epilogue?.length).toBeGreaterThan(0);
    expect(
      (await app.inject(u + "/snapshots")).json<unknown[]>().length,
    ).toBeGreaterThan(10);
    console.log("Ходов", v.turn);
  } finally {
    await app.close();
  }
}, 60000);

test("Офлайн-режим отключает сохранённый провайдер, сброс возвращает настройки окружения", async () => {
  const app = buildServer(":memory:");
  const url = api + "/settings/llm";
  try {
    const before = (await app.inject(url)).json<unknown>();
    const data = {
      provider: "openai",
      model: "test",
      apiKey: "sk-test-secret-123",
      disabled: true,
    };
    const response = await app.inject({ method: "PUT", url, payload: data });
    expect(response.statusCode).toBe(200);
    expect(response.body).not.toContain(data.apiKey);
    expect(response.json<unknown>()).toMatchObject({
      active: false,
      hasApiKey: true,
    });
    expect(
      (await app.inject({ method: "POST", url: url + "/test" })).statusCode,
    ).toBe(400);
    expect(
      (await app.inject({ method: "DELETE", url })).json<unknown>(),
    ).toEqual(before);
  } finally {
    await app.close();
  }
});
