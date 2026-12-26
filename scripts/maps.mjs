import { pack } from "../packages/engine/tests/fixtures.ts";
import assert from "node:assert/strict";
import sharp from "sharp";
export async function checkMaps({ page, url, click, shot }) {
  const at = url + "/api/v1",
    base = at + "/campaigns";
  const create = async (seed) =>
    (
      await page.request.post(base, {
        data: {
          name: "Дорога",
          seed,
          party: ["thorgrim", "roland", "milo", "aelarion"],
          moduleId: pack.id,
        },
      })
    ).json();
  async function open() {
    await page.reload({ waitUntil: "domcontentloaded" });
    await click("Продолжить");
    await page.locator(".play").waitFor();
  }
  const source = await create(42);
  const archive = await (
    await page.request.get(base + "/" + source.id + "/export")
  ).json();
  await open();
  await click("Регион");
  const region = page.locator(".surface img");
  await region.evaluate((i) => i.decode());
  await shot("regional");
  assert.equal(await page.locator(".surface .pin").count(), 2);
  for (const map of [pack.regionalMap, ...pack.battlemaps]) {
    const res = await page.request.get(
      at + "/assets/" + pack.id + "/" + map.imageAsset,
    );
    assert.equal(res.status(), 200);
    const picture = sharp(await res.body());
    const info = await picture.metadata();
    assert.equal(info.width, map.widthPx ?? map.imageWidthPx);
    assert.equal(info.height, map.heightPx ?? map.imageHeightPx);
    console.log(map.imageAsset, res.status(), info.width, info.height);
    if (!map.id || !map.locationId) continue;
    const room = pack.entry[map.locationId];
    const state = structuredClone(archive.state);
    state.id = crypto.randomUUID();
    state.room = room;
    state.flags["visited_" + room] = true;
    state.flags["known_" + map.locationId] = true;
    const saved = await page.request.post(base + "/import", {
      data: { state, version: 1, snapshots: [] },
    });
    assert.equal(saved.status(), 200);
    const v = await saved.json();
    assert.ok(!JSON.stringify(v).includes("revealConditionFlag"));
    const ready = page.waitForResponse(
      (r) => r.url().includes(map.imageAsset) && r.status() === 200,
    );
    await open();
    const svg = page.locator(".cartography");
    assert.equal(
      await svg.getAttribute("data-grid"),
      String(map.subGridMultiplier),
    );
    await ready;
    await page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
    );
    await shot(map.id);
    if (v.map.town)
      assert.equal(await page.locator(".surface .pin").count(), 15);
    for (const o of map.spoilerOverlays) {
      const center = await picture
        .clone()
        .extract({
          left: Math.floor(o.xPx + o.wPx / 2),
          top: Math.floor(o.yPx + o.hPx / 2),
          width: 1,
          height: 1,
        })
        .raw()
        .toBuffer();
      assert.ok([86, 78, 69].every((n, i) => Math.abs(center[i] - n) < 20));
    }
  }
  async function fight(seed) {
    await create(seed);
    await open();
    const response = page.waitForResponse((r) =>
      r.url().endsWith("/combat/start"),
    );
    await click("Вступить в бой");
    assert.equal((await response).status(), 200);
    await page.locator("canvas[data-ready=true]").waitFor();
  }
  async function action(text, route) {
    const pending = page.waitForResponse((r) =>
      r.url().endsWith("/combat/" + route),
    );
    await click(text);
    const res = await pending;
    assert.equal(res.status(), 200);
    const v = await res.json();
    await page.locator("[aria-busy=false] .play").waitFor();
    return v;
  }
  await fight(3);
  await page.getByRole("dialog", { name: "Реакция" }).waitFor();
  await shot("shield");
  const reacted = await action("Применить", "reaction");
  assert.ok(reacted.log.some((t) => t.kind === "SPELL_CAST"));
  await fight(19);
  await click("3 Магия");
  await page
    .getByLabel("Заклинание", { exact: true })
    .selectOption({ label: "1 · Огненные ладони" });
  const canvas = page.locator('canvas[aria-label="Поле боя"]'),
    r = await canvas.boundingBox();
  const x = r.x + (r.width * 11.5) / 20,
    y = r.y + (r.height * 7.5) / 16;
  await page.mouse.move(x, y);
  await page.locator("canvas[data-area=cone]").waitFor();
  await shot("aim");
  const spell = page.waitForResponse((r) => r.url().endsWith("/combat/intent"));
  await page.mouse.click(x, y);
  const cast = await spell;
  assert.equal(cast.status(), 200);
  assert.ok(
    (await cast.json()).log.some((t) => t.text.includes("Огненные ладони")),
  );
  await action("Завершить ход", "intent");
  await fight(42);
  await page.getByLabel("Несмертельный удар").check();
  await shot("tactics");
  let won = false;
  for (let turn = 0; turn < 80; turn++) {
    const reaction = await page
      .getByRole("dialog", { name: "Реакция" })
      .isVisible();
    const v = reaction
      ? await action("Применить", "reaction")
      : await action("Автоход", "auto");
    if (!v.combat) {
      assert.ok(v.log.some((t) => t.text.includes("Победа!")));
      won = true;
      console.log("Бой завершён", turn + 1);
      break;
    }
  }
  assert.ok(won);
  await page.getByTitle("Выключить звук").click();
  await page.getByTitle("Включить звук").click();
  assert.ok(await page.evaluate(() => window.sourcesPlayed > 1));
}
