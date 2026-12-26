import { chromium } from "playwright";
import { buildServer } from "../apps/server/src/app.ts";
import assert from "node:assert/strict";
import { checkMaps } from "./maps.mjs";
const app = buildServer(":memory:");
const url = await app.listen({ port: 0, host: "127.0.0.1" });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (err) => errors.push(err.message));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
page.setDefaultTimeout(5000);
await page.addInitScript(() => {
  window.sourcesPlayed = 0;
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    window.sourcesPlayed++;
    return start.apply(this, args);
  };
});
const click = async (name) =>
  page.getByRole("button", { name, exact: true }).click();
async function shot(name) {
  if (process.env.SNAPSHOTS)
    await page.screenshot({
      path: process.env.SNAPSHOTS + "/" + name + ".png",
    });
}
try {
  for (const endpoint of ["health", "modules"]) {
    const res = await page.request.get(url + "/api/v1/" + endpoint);
    assert.equal(res.status(), 200);
    console.log(endpoint, res.status());
  }
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await shot("cover");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("narrow");
  await page.setViewportSize({ width: 1366, height: 810 });
  await click("Новая кампания");
  await click("Далее");
  await click("Далее");
  await click("Создать героя");
  for (let i = 0; i < 6; i++) await click("Далее");
  await page.getByLabel("Имя героя").fill("Астра");
  await click("Добавить в отряд");
  await page.locator(".window .person").first().click();
  await click("Далее");
  await click("Начать приключение");
  await click("Лист героя");
  await page.getByText("Атлетика", { exact: false }).first().waitFor();
  await click("Закрыть");
  await page.getByPlaceholder("Что вы делаете?").fill("Осмотрю тропу");
  await click("Отправить");
  await page.locator(".entry.PLAYER").waitFor();
  await click("Бросить кости");
  await click("к6");
  await click("Бросить");
  await page.locator(".result").filter({ hasText: "1к6" }).waitFor();
  await shot("play");
  await checkMaps({ page, url, click, shot });
  assert.deepEqual(errors, []);
  console.log("Проверка пройдена, ошибок нет");
} catch (error) {
  console.error(errors);
  await shot("failure");
  throw error;
} finally {
  await browser.close();
  await app.close();
}
