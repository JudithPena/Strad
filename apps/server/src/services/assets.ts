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
      const [x, y, w, h] = p.map(Math.floor) as [
        number,
        number,
        number,
        number,
      ];
      const pad = map ? 10 : 38;
      const left = Math.max(0, x - pad),
        top = Math.max(0, y - pad);
      const width =
        Math.min(map?.imageWidthPx ?? region.widthPx, x + w + pad) - left;
      const height =
        Math.min(map?.imageHeightPx ?? region.heightPx, y + h + pad) - top;
      const base = map ? [86, 78, 69] : [221, 205, 163];
      const input = Buffer.alloc(width * height * 4);
      for (let j = 0; j < height; j++)
        for (let i = 0; i < width; i++) {
          const dx = i + left - x,
            dy = j + top - y;
          const d = Math.hypot(
            Math.max(-dx, 0, dx - w),
            Math.max(-dy, 0, dy - h),
          );
          const grain =
            Math.sin(i * 121 + j * 991) * 5 +
            Math.sin((i + j) * 0.08) * 4 +
            Math.sin(j * 0.21) * 2;
          const start = (j * width + i) * 4;
          for (const [channel, c] of base.entries())
            input[start + channel] = c + grain;
          const edge =
            pad *
            (0.85 + 0.08 * Math.cos(i * 0.13) + 0.07 * Math.sin(j * 0.31));
          input[start + 3] = Math.round(
            255 * (0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, d / edge))),
          );
        }
      return { left, top, input, raw: { width, height, channels: 4 as const } };
    });
    if (cache.size >= 24) cache.clear();
    cache.set(
      id,
      await sharp(path).composite(tiles).jpeg({ quality: 91 }).toBuffer(),
    );
  }
  return cache.get(id)!;
}
