import { title } from "./common";
export function defragmentSmallCaps(raw: string) {
  const lines = raw
    .replace(/\r/g, "")
    .replace(/(.{8,80}м)\nрт\n\1\n?(?:рт)?вый/g, "$1ёртвый")
    .replace(/(.{8,80})\n([а-я]{1,4})\n\1\n?\2/g, "$1ё$2")
    .replace(/([а-яё])-\n([а-яё])/g, "$1$2")
    .split("\n")
    .map((l) => l.trim());
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    let s = lines[i]!;
    if (/^[а-яё]$/iu.test(s)) {
      let previous = s;
      while (
        i + 1 < lines.length &&
        /^(?:[а-яё]{1,18}|[А-ЯЁ]{1,2})$/.test(lines[i + 1]!)
      ) {
        const t = lines[++i]!;
        s += (previous.length === 1 || /^[А-ЯЁ]+$/.test(t) ? "" : " ") + t;
        previous = t;
      }
      s = title(s).replace("Класс доспеха", "Класс Доспеха");
    }
    out.push(s);
  }
  return out
    .join("\n")
    .replace(/([а-яё,])\n(?=[а-яё])/g, "$1 ")
    .replace(/ +/g, " ");
}
