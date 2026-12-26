import { readdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
export function preflight() {
  const files = readdirSync("sources", {
    recursive: true,
    encoding: "utf8",
  }).filter((s) => /\.(md|jpg)$/.test(s));
  assert.equal(files.length, 42);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  for (const file of files) {
    const data = readFileSync("sources/" + file);
    if (file.endsWith(".md")) assert(decoder.decode(data).length);
    else assert.equal(data.readUInt16BE(), 0xffd8);
  }
  console.log("Проверено файлов исходников", files.length);
}
preflight();
import { compile } from "./compile";
await compile();
