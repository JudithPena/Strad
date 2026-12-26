export function ensure(
  value: unknown,
  reason = "Недоступное действие",
): asserts value {
  if (!value) throw new Error(reason);
}
export class SeededRng {
  constructor(
    public seed: number,
    public counter = 0,
  ) {}
  nextInt(min: number, max: number) {
    ensure(
      Number.isSafeInteger(min) && Number.isSafeInteger(max) && max >= min,
    );
    let t = (this.seed + Math.imul(++this.counter, 0x6d2b79f5)) | 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (
      min +
      Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * (max - min + 1))
    );
  }
}
