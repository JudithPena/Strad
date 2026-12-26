import { readFileSync } from "node:fs";
import { Pack, Library } from "@chronicle/shared";
const read = (file: string): unknown =>
  JSON.parse(readFileSync(file + ".json", "utf8"));
export const pack = Pack.parse(read("modules/lmop/manifest"));
export const lib = Library.parse(
  Object.fromEntries(
    Object.keys(Library.shape).map((key) => [key, read("data/core/" + key)]),
  ),
);
export const hero = (i = 0) => structuredClone(pack.pregeneratedCharacters[i]!);
