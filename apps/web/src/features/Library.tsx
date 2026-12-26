import { useState } from "react";
import { useGame, request, task } from "../store/gameStore";
import { Window } from "../ui";
import type { MonsterTemplate, ItemTemplate } from "@chronicle/shared";
type Text = { id: string; nameRu: string; descriptionRu: string };
export function Books() {
  const { lib } = useGame();
  const [category, select] = useState("spells"),
    [query, filter] = useState(""),
    [extra, load] = useState<Text[]>([]);
  const groups: Record<string, string> = {
    spells: "Заклинания",
    classes: "Классы",
    subclasses: "Подклассы",
    races: "Расы",
    backgrounds: "Предыстории",
    feats: "Черты",
    conditions: "Состояния",
    equipment: "Снаряжение",
    magic_items_dmg: "Магические предметы",
    monsters_mm: "Бестиарий",
  };
  const entries =
    category === "monsters_mm" || category === "magic_items_dmg"
      ? extra
      : (Object.entries(lib!).find(([key]) => key === category)![1] as Text[]);
  function change(k: string) {
    select(k);
    filter("");
    load([]);
    if (k.endsWith("_mm") || k.endsWith("_dmg"))
      void task(async () => {
        const data = await request<(MonsterTemplate | ItemTemplate)[]>(
          "/compendium/" + k,
        );
        load(
          data.map((t) =>
            "descriptionRu" in t
              ? t
              : {
                  ...t,
                  descriptionRu:
                    "КД " +
                    t.ac +
                    " · Хиты " +
                    t.maxHp +
                    " · Опасность " +
                    t.challengeRating +
                    "\n" +
                    [...t.traits, ...t.actions]
                      .map((a) => a.nameRu + ". " + a.descriptionRu)
                      .join("\n"),
                },
          ),
        );
      });
  }
  const visible = entries.filter((t) =>
    t.nameRu.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <Window title="Справочник" wide>
      <div className="stack">
        <div className="columns">
          <select value={category} onChange={(e) => change(e.target.value)}>
            {Object.entries(groups).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <input
            placeholder="Поиск по названию"
            value={query}
            onChange={(e) => filter(e.target.value)}
          />
        </div>
        <small>Найдено · {visible.length}</small>
        <div className="list">
          {visible.map((t) => (
            <details key={t.id}>
              <summary>{t.nameRu}</summary>
              {"level" in t && (
                <p>
                  {String(t.level)} круг ·{" "}
                  {String("castingTime" in t ? t.castingTime : "")}
                </p>
              )}
              <p className="prose">{t.descriptionRu.replace(/[*#]/g, "")}</p>
            </details>
          ))}
        </div>
      </div>
    </Window>
  );
}
