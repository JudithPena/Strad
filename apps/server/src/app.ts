import fastify from "fastify";
import serve from "@fastify/static";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  AbilityKeySchema,
  CombatActionIntentSchema,
  Draft,
  RealismSettingsSchema,
} from "@chronicle/shared";
import * as e from "@chronicle/engine";
import {
  PlayerViewProjection,
  narrate,
  confirm,
  remember,
  repairJsonRetry,
  prompts,
  type LlmAdapter,
} from "@chronicle/ai-dm";
import { library as l, loader, compendium, registry } from "./services/loader";
import { asset } from "./services/assets";
import { Repository } from "./db/repository";
import { SettingsStore } from "./config/settingsStore";
const create = z
  .object({
    moduleId: z.string(),
    name: z.string().trim().min(1).max(80),
    seed: z.number().int().min(0).max(4294967295),
    party: z.union([z.string(), Draft]).array().min(1).max(4),
    settings: RealismSettingsSchema.partial().optional(),
  })
  .strict();
const idBody = z.object({ actorId: z.string().optional() });
const level = z.object({
  classId: z.string(),
  subclassId: z.string().optional(),
  featId: z.string().optional(),
  featAbility: AbilityKeySchema.optional(),
  featClassId: z.string().optional(),
  featSelections: z.string().array().max(4).optional(),
  rollHp: z.boolean().optional(),
  asi: AbilityKeySchema.array().optional(),
  spells: z.string().array().max(3).optional(),
});
const rest = idBody.extend({
  restType: z.enum(["short", "long"]),
  dice: z.number().int().min(0).max(10).default(0),
  identify: z.string().optional(),
  attune: z.string().optional(),
});
const trade = z.object({
  action: z.enum([
    "equip",
    "unequip",
    "buy",
    "sell",
    "transfer",
    "use",
    "unattune",
  ]),
  itemId: z.string(),
  targetId: z.string().optional(),
  slot: z
    .enum([
      "mainHand",
      "offHand",
      "armor",
      "shield",
      "ring1",
      "ring2",
      "gloves",
      "cloak",
      "boots",
      "amulet",
    ])
    .optional(),
});
function inventory(c: e.Context, id: string, body: unknown) {
  const { s } = c,
    data = trade.parse(body),
    h = s.party.find((h) => h.id === id);
  e.ensure(h);
  const all = e.items(c),
    it = h.inventory.find((t) => t.instanceId === data.itemId),
    template = all.find((t) => t.id === (it?.templateId ?? data.itemId)),
    target = s.party.find((h) => h.id === data.targetId);
  e.ensure(template);
  const price = template.costGp;
  if (data.action === "buy" || data.action === "sell") {
    const stock = PlayerViewProjection(c).shop;
    e.ensure(stock?.includes(template.id) && price > 0, "Нет в продаже");
    if (data.action === "buy") {
      e.pay(h, e.price(c, price));
      e.grant(h, template);
      return;
    }
  }
  e.ensure(it);
  const slot =
    data.slot ??
    (template.category === "armor"
      ? "armor"
      : template.category === "shield"
        ? "shield"
        : template.category === "ring"
          ? "ring1"
          : "mainHand");
  switch (data.action) {
    case "equip":
      e.equip(h, it, slot, all);
      break;
    case "unequip":
      delete h.equipped[slot];
      break;
    case "use":
      e.potion(c.r, h, target ?? h, it, template);
      break;
    case "unattune":
      it.isAttuned = false;
      h.attunedItemInstanceIds = h.attunedItemInstanceIds.filter(
        (k) => k !== it.instanceId,
      );
      break;
    case "sell":
    case "transfer":
      e.ensure(
        !Object.values(h.equipped).includes(it.instanceId) && !it.isAttuned,
        "Сначала снимите предмет",
      );
      if (data.action === "transfer") {
        e.ensure(target && target !== h);
        const copy = e.grant(target, template);
        Object.assign(copy, { ...it, instanceId: copy.instanceId });
      } else e.pay(h, (-price * it.quantity) / 2);
      h.inventory = h.inventory.filter((t) => t !== it);
      break;
  }
  e.recalculate(h, all);
}
const getContext = (s: e.Game) =>
  e.context(s, loader.get(s.moduleId), l, registry);
export function buildServer(
  file = "storage/chronicle5e.db",
  override?: LlmAdapter,
) {
  if (file !== ":memory:")
    fs.mkdirSync("storage", { recursive: true, mode: 0o700 });
  const db = new Repository(file),
    config = new SettingsStore(db, file === ":memory:"),
    app = fastify({ logger: false, bodyLimit: 16 * 1024 * 1024 });
  const adapter = () => override ?? config.adapter();
  app.addHook("onClose", async () => db.db.close());
  app.addHook("onRequest", async (req, res) => {
    if (
      req.headers.origin &&
      new URL(req.headers.origin).host !== req.headers.host
    )
      return res.code(403).send({ error: "Недопустимый источник" });
    if (req.url.startsWith("/api/")) res.header("Cache-Control", "no-store");
  });
  app.setErrorHandler((err, req, reply) => {
    const message =
      err instanceof Error && /^[А-ЯЁ]/.test(err.message)
        ? err.message
        : "Проверьте параметры действия";
    reply.status(400).send({ error: message });
  });
  const api = "/api/v1",
    campaigns = api + "/campaigns",
    base = campaigns + "/:id";
  app.get(api + "/health", () => ({
    ok: true,
    version: "1.0.0",
    modules: loader.packs.length,
    spells: l.spells.length,
  }));
  const audioDir = path.resolve("assets", "audio");
  const localTracks = fs.existsSync(audioDir)
    ? fs
        .readdirSync(audioDir, { withFileTypes: true })
        .filter(
          (t) =>
            t.isFile() &&
            /^(?:peaceful|tavern|road|cave_tension|dungeon_dread|combat_skirmish|combat_boss|victory)\.(?:ogg|mp3)$/.test(
              t.name,
            ),
        )
        .map((t) => t.name)
    : [];
  app.get(api + "/audio", () => localTracks);
  app.get<{ Params: { filename: string } }>(
    api + "/audio/:filename",
    (req, res) => {
      const { filename } = req.params;
      e.ensure(localTracks.includes(filename));
      const file = path.join(audioDir, filename);
      e.ensure(fs.lstatSync(file).isFile());
      return res
        .type(filename.endsWith(".ogg") ? "audio/ogg" : "audio/mpeg")
        .send(fs.createReadStream(file));
    },
  );
  app.get(api + "/modules", () => loader.list());
  app.get<{ Params: { moduleId: string } }>(
    api + "/modules/:moduleId/pregens",
    (req) => loader.get(req.params.moduleId).pregeneratedCharacters,
  );
  app.get<{ Params: { category: string } }>(
    api + "/compendium/:category",
    (req) => {
      const k = req.params.category;
      e.ensure(Object.hasOwn(compendium, k));
      return compendium[k];
    },
  );
  app.get<{
    Params: { moduleId: string; filename: string };
    Querystring: { campaign?: string };
  }>(api + "/assets/:moduleId/:filename", async (req, res) => {
    const m = loader.get(req.params.moduleId),
      s = req.query.campaign ? db.get(req.query.campaign) : undefined;
    e.ensure(!s || s.moduleId === m.id);
    return res.type("image/jpeg").send(await asset(m, req.params.filename, s));
  });
  app.get(api + "/settings/llm", () => config.get());
  app.delete(api + "/settings/llm", () => config.reset());
  app.put(api + "/settings/llm", (req) => config.set(req.body));
  app.post(api + "/settings/llm/test", async () => {
    const a = adapter();
    e.ensure(a, "Нет подключения");
    await repairJsonRetry(
      a,
      prompts.narrator,
      "Опиши тихий лес без игровых действий.",
    );
    return { ok: true };
  });
  app.get(campaigns, () => db.list());
  app.post(campaigns, (req) => {
    const data = create.parse(req.body),
      m = loader.get(data.moduleId);
    const party = data.party.map((p, i) => {
      if (typeof p !== "string")
        return e.builder(l, p, data.seed + (p.rollIndex ?? i), "hero_" + i);
      const h = m.pregeneratedCharacters.find((h) => h.id === p);
      e.ensure(h);
      return h;
    });
    const s = e.init(
      randomUUID(),
      data.name,
      m,
      l,
      party,
      data.seed,
      data.settings,
    );
    db.save(s);
    return PlayerViewProjection(getContext(s));
  });
  app.post(campaigns + "/import", (req) => {
    const { state, snapshots } = z
      .object({
        version: z.literal(1),
        state: e.Game,
        snapshots: z
          .object({
            id: z.string().uuid(),
            label: z.string(),
            auto: z.number(),
            created: z.string(),
            prefix: z.number().int().nonnegative(),
            snapshot: e.Game,
          })
          .array()
          .default([]),
      })
      .strict()
      .parse(req.body);
    const c = getContext(state);
    e.ensure(
      e.room(c) &&
        new Set(state.party.map((h) => h.id)).size === state.party.length,
    );
    if (state.combat) e.ensure(e.current(state.combat));
    const result = PlayerViewProjection(c);
    db.importArchive(state, snapshots);
    return result;
  });
  type Params = {
    id: string;
    roomId: string;
    poiId: string;
    charId: string;
    snapId: string;
  };
  app.get<{ Params: Params }>(base, (req) =>
    PlayerViewProjection(getContext(db.get(req.params.id))),
  );
  app.delete<{ Params: Params }>(base, (req) => {
    db.remove(req.params.id);
    return { ok: true };
  });
  app.get<{ Params: Params }>(base + "/export", async (req, res) =>
    res
      .header("Content-Disposition", 'attachment; filename="chronicle.json"')
      .send(db.archive(req.params.id)),
  );
  app.get<{ Params: Params }>(base + "/snapshots", (req) =>
    db.snapshots(req.params.id),
  );
  app.post<{ Params: Params }>(base + "/snapshots", (req) => ({
    id: db.snapshot(
      db.get(req.params.id),
      z
        .object({ label: z.string().max(80).default("Ручное сохранение") })
        .parse(req.body ?? {}).label,
    ),
  }));
  app.post<{ Params: Params }>(base + "/snapshots/:snapId/restore", (req) =>
    PlayerViewProjection(
      getContext(db.restore(db.get(req.params.id), req.params.snapId)),
    ),
  );
  function route(
    endpoint: string,
    fn: (c: e.Context, body: unknown, p: Params) => void | Promise<void>,
  ) {
    app.post<{ Params: Params }>(base + endpoint, async (req, reply) => {
      const prior = db.get(req.params.id),
        c = getContext(structuredClone(prior)),
        s = c.s;
      e.ensure(!s.flags.defeated, "Загрузите контрольную точку");
      if (s.pending) e.ensure(endpoint === "/roll", "Сначала разрешите бросок");
      if (s.combat?.pendingReaction)
        e.ensure(endpoint === "/combat/reaction", "Подтвердите реакцию");
      if (s.combat)
        e.ensure(
          endpoint.startsWith("/combat/") || endpoint === "/roll",
          "Сначала завершите бой",
        );
      await fn(c, req.body ?? {}, req.params);
      e.runEnemies(c);
      remember(c);
      for (const member of c.s.party) e.load(c, member);
      e.finish(c);
      const view = PlayerViewProjection(c);
      db.save(s, prior);
      if (req.headers.accept === "text/event-stream") {
        reply.hijack();
        reply.raw.writeHead(200, {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-store",
        });
        for (const token of (s.speech?.narrationRu ?? "").split(/(?<=\s)/))
          reply.raw.write(
            "event: text\ndata: " + JSON.stringify(token) + "\n\n",
          );
        reply.raw.end("event: state\ndata: " + JSON.stringify(view) + "\n\n");
        return;
      }
      return view;
    });
  }
  function actor(c: e.Context, body: unknown) {
    const id = idBody.parse(body).actorId,
      h = id ? c.s.party.find((h) => h.id === id) : c.s.party[0];
    e.ensure(h);
    return h;
  }
  route("/turn", async (c, b) => {
    const h = actor(c, b),
      { text } = z
        .object({ text: z.string().trim().min(1).max(2500) })
        .parse(b);
    e.ensure(h.currentHp > 0);
    await narrate(c, h, text, adapter());
  });
  route("/roll", async (c, b) => {
    const a = z
      .object({
        spendInspiration: z.boolean().optional(),
        formula: z.string().max(100).optional(),
      })
      .parse(b);
    if (c.s.pending) await confirm(c, !!a.spendInspiration, adapter());
    else {
      e.ensure(a.formula && !c.s.combat);
      const h = actor(c, b),
        result = e.roll(c.r, a.formula, "normal", h);
      e.log(c, "DICE_ROLLED", h.name + " бросает кости.", result);
    }
  });
  route("/search", (c, b) => e.search(c, actor(c, b)));
  route("/travel", (c, b) => {
    const a = z
      .object({ locationId: z.string(), pace: z.number().optional() })
      .parse(b);
    e.travel(c, a.locationId, a.pace);
  });
  route("/room/:roomId/enter", (c, b, p) => e.enter(c, p.roomId));
  route("/poi/:poiId/interact", (c, b, p) =>
    e.interact(c, p.poiId, actor(c, b)),
  );
  route("/rest", (c, b) => {
    const a = rest.parse(b);
    e.camp(
      c,
      a.restType === "long",
      a.dice,
      actor(c, b).id,
      a.identify,
      a.attune,
    );
  });
  route("/wait", (c, b) => {
    e.ensure(!e.encounter(c));
    e.clock(
      c,
      z.object({ minutes: z.number().int().min(1).max(1440) }).parse(b).minutes,
    );
  });
  route("/combat/start", (c) => e.battle(c));
  route("/combat/intent", async (c, b) => {
    const { sourceId, ...payload } = z
      .object({ sourceId: z.string().min(1).optional() })
      .passthrough()
      .parse(b);
    const a = CombatActionIntentSchema.parse(payload);
    e.ensure(!sourceId || a.type === "cast_spell");
    if (a.type === "improvise_ai_stunt") {
      const h = c.s.party.find((h) => h.id === e.current(c.s.combat!).sourceId);
      e.ensure(h);
      await narrate(c, h, a.playerDescriptionRu, adapter());
    } else e.intent(c, a, sourceId);
  });
  route("/combat/auto", (c, b) => {
    const { nonLethal } = z
      .object({ nonLethal: z.boolean().default(false) })
      .parse(b);
    e.ensure(c.s.combat);
    e.auto(c, nonLethal);
  });
  route("/combat/reaction", (c, b) =>
    e.react(c, z.object({ accept: z.boolean() }).parse(b).accept),
  );
  route("/characters/:charId/prepare", (c, b, p) => {
    const h = actor(c, { actorId: p.charId });
    e.prepare(
      c,
      h,
      z.object({ spells: z.string().array().max(30) }).parse(b).spells,
    );
  });
  route("/characters/:charId/cast", async (c, b, p) => {
    const h = actor(c, { actorId: p.charId });
    const a = z
      .object({
        spellId: z.string(),
        level: z.number().int().min(0).max(5),
        ritual: z.boolean().optional(),
        targetId: z.string().optional(),
        itemId: z.string().optional(),
        sourceId: z.string().optional(),
        intent: z.string().max(400).default(""),
      })
      .strict()
      .parse(b);
    const spell = l.spells.find((t) => t.id === a.spellId);
    e.ensure(spell);
    if (e.exploreSpell(c, h, spell, a)) {
      const prompt =
        "Заклинание уже наложено. " +
        spell.nameRu +
        ". " +
        spell.descriptionRu.slice(0, 1250) +
        " Заявка игрока — " +
        a.intent;
      const dm = adapter();
      if (dm) await narrate(c, h, prompt, dm);
      else e.log(c, "DM", spell.descriptionRu);
    }
  });
  route("/characters/:charId/level-up", (c, b, p) => {
    const h = c.s.party.find((h) => h.id === p.charId);
    e.ensure(h);
    e.levelUp(h, l, c.r, level.parse(b), e.allowedLevel(c.s, h));
    e.log(
      c,
      "LEVEL_UP_APPLIED",
      h.name + " получает уровень " + h.totalLevel + ".",
    );
  });
  route("/characters/:charId/inventory", (c, b, p) => {
    inventory(c, p.charId, b);
    e.log(c, "ITEM_TRANSFERRED", "Снаряжение обновлено.");
  });
  if (fs.existsSync("apps/web/dist/index.html"))
    app.register(serve, { root: path.resolve("apps/web/dist") });
  return app;
}
