import sharp from "sharp";
import fs from "node:fs";
import { ensure, type Game } from "@chronicle/engine";
import type { Pack } from "@chronicle/shared";
const cache = new Map<string, Buffer>();
export async function asset(m: Pack, file: string, s?: Game) {
  ensure(/^[a-zA-Z0-9_-]+\.jpg$/.test(file));
  const path = "modules/" + m.id + "/assets/" + file;
  ensure(fs.existsSync(path));
  const map = m.battlemaps.find((t) => t.imageAsset === file),
    region = m.regionalMap;
  const patches = map
    ? map.spoilerOverlays
        .filter((p) => !s?.flags[p.revealConditionFlag])
        .map((p) => [p.xPx, p.yPx, p.wPx, p.hPx])
    : file === region.imageAsset
      ? region.pins
          .filter(
            (p) => !s?.flags["known_" + p.locationId] && p.spoilerCoverPatch,
          )
          .map(({ spoilerCoverPatch: p }) => [
            p!.xNorm * region.widthPx,
            p!.yNorm * region.heightPx,
            p!.widthNorm * region.widthPx,
            p!.heightNorm * region.heightPx,
          ])
      : [];
  if (!patches.length) return fs.readFileSync(path);
  const id = m.id + file + JSON.stringify(patches);
  if (!cache.has(id)) {
    const tiles = patches.map((p) => {
      const [left, top, width, height] = p.map(Math.floor) as [
        number,
        number,
        number,
        number,
      ];
      return {
        left,
        top,
        input: {
          create: {
            width,
            height,
            channels: 3 as const,
            background: map ? "#564e45" : "#ccb788",
          },
        },
      };
    });
    if (cache.size >= 24) cache.clear();
    cache.set(
      id,
      await sharp(path).composite(tiles).jpeg({ quality: 91 }).toBuffer(),
    );
  }
  return cache.get(id)!;
}
