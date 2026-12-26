import { FeatPicker } from "./FeatPicker";
import { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import {
  skills,
  abilities,
  type Draft,
  type SkillKey,
} from "@chronicle/shared";
import {
  startingSpells,
  ancestry,
  subclassAt,
  standard,
  pointCost,
  keys,
  rolled,
  builder,
} from "@chronicle/engine";
import { Crest, Field } from "../ui";
import { useGame, set } from "../store/gameStore";
export function Builder({
  save,
  back,
  seed,
}: {
  save: (d: Draft) => void;
  back: () => void;
  seed: number;
}) {
  const lib = useGame((s) => s.lib)!,
    [page, go] = useState(0),
    [v, setDraft] = useState<Draft>({
      raceId: "human",
      subraceId: "standard",
      classId: "fighter",
      stats: standard.slice(),
      method: "standard",
      spells: [],
      skills: [],
      kit: "a",
      backgroundId: "soldier",
      name: "",
      hook: "",
      alignment: "N",
      portrait: 0,
    });
  const update = (patch: Partial<Draft>) => setDraft({ ...v, ...patch });
  const menu = (
    label: string,
    list: { id: string; nameRu: string }[],
    id: string | undefined,
    fn: (k: string) => void,
  ) => (
    <Field title={label}>
      <select value={id ?? ""} onChange={(e) => fn(e.target.value)}>
        {list.map((t) => (
          <option key={t.id} value={t.id}>
            {t.nameRu}
          </option>
        ))}
      </select>
    </Field>
  );
  const sub = (id: string) => lib.subclasses.filter((t) => t.classId === id);
  const pick = (k: "spells" | "gear", id: string) => {
    const selected = v[k] ?? [];
    update({
      [k]: selected.includes(id)
        ? selected.filter((i) => i !== id)
        : [...selected, id],
    });
  };
  const lore = (key: "classes" | "races" | "backgrounds", id: string) => (
    <p className="quote">
      {lib[key]
        .find((t) => t.id === id)
        ?.descriptionRu.replace(/[#*|]/g, "")
        .slice(0, 310)}
      …
    </p>
  );
  const capacity = startingSpells(v.classId);
  const spells = lib.spells.filter(
    (t) =>
      t.level <= 1 &&
      t.classes.includes(v.classId) &&
      !["ranger", "paladin"].includes(v.classId),
  );
  const done = () => {
    try {
      builder(lib, v, seed);
      save(v);
    } catch (e) {
      set({ error: e instanceof Error ? e.message : "Проверьте лист" });
    }
  };
  const switchScore = (i: number, j: number) => {
    const stats = v.stats.slice();
    [stats[i], stats[j]] = [stats[j]!, stats[i]!];
    update({ stats });
  };
  return (
    <div className="stack">
      <small>Создание героя · {page + 1} / 7</small>
      <h3>
        {
          [
            "Происхождение",
            "Класс и навыки",
            "Характеристики",
            "Предыстория",
            "Снаряжение",
            "Магия",
            "Личность",
          ][page]
        }
      </h3>
      {page === 0 && (
        <>
          {menu("Раса", lib.races, v.raceId, (raceId) =>
            update({
              raceId,
              subraceId: Object.keys(ancestry[raceId] ?? {})[0],
              featId: undefined,
            }),
          )}
          {ancestry[v.raceId] &&
            menu(
              "Разновидность",
              Object.entries(ancestry[v.raceId]!).map(([id, nameRu]) => ({
                id,
                nameRu,
              })),
              v.subraceId,
              (subraceId) =>
                update({
                  subraceId,
                  featAbility: undefined,
                  featSelections: [],
                  featId:
                    subraceId === "variant" ? lib.feats[0]!.id : undefined,
                }),
            )}
          {v.subraceId === "variant" &&
            menu("Черта", lib.feats, v.featId, (featId) =>
              update({ featId, featAbility: undefined, featSelections: [] }),
            )}
          {v.subraceId === "variant" && v.featId && (
            <FeatPicker id={v.featId} options={v} update={update} />
          )}
          {lore("races", v.raceId)}
        </>
      )}
      {page === 1 && (
        <>
          {menu("Класс", lib.classes, v.classId, (classId) =>
            update({
              classId,
              subclassId:
                subclassAt(classId) === 1 ? sub(classId)[0]?.id : undefined,
              spells: [],
              skills: [],
            }),
          )}
          {subclassAt(v.classId) === 1 &&
            menu("Подкласс", sub(v.classId), v.subclassId, (subclassId) =>
              update({ subclassId }),
            )}
          <div className="columns">
            {(Object.keys(skills) as SkillKey[]).map((k) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={v.skills.includes(k)}
                  onChange={() =>
                    update({
                      skills: v.skills.includes(k)
                        ? v.skills.filter((s) => s !== k)
                        : [...v.skills, k],
                    })
                  }
                />
                {skills[k]}
              </label>
            ))}
          </div>
        </>
      )}
      {page === 2 && (
        <>
          <div className="row">
            {(["standard", "point", "rolled"] as const).map((method, i) => (
              <button
                className={v.method === method ? "on" : ""}
                key={method}
                onClick={() =>
                  update({
                    method,
                    stats:
                      method === "rolled" ? rolled(seed) : standard.slice(),
                  })
                }
              >
                {["Стандартный набор", "Покупка очков", "Бросить 4к6"][i]}
              </button>
            ))}
          </div>
          <p>
            {v.method === "point"
              ? "Очки — " + pointCost(v.stats) + " из 27"
              : "Поменяйте значения местами стрелками или перетащите их."}
          </p>
          <div className="columns">
            {keys.map((k, i) => (
              <div
                key={k}
                draggable
                onDragStart={(e) =>
                  e.dataTransfer.setData("text/plain", String(i))
                }
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) =>
                  switchScore(i, Number(e.dataTransfer.getData("text/plain")))
                }
                className="row line"
              >
                {abilities[k]}
                <div className="ml-auto row">
                  {v.method === "point" ? (
                    <input
                      type="number"
                      min="8"
                      max="15"
                      style={{ width: 75 }}
                      value={v.stats[i]}
                      onChange={(e) =>
                        update({
                          stats: v.stats.map((s, j) =>
                            i === j ? +e.target.value : s,
                          ),
                        })
                      }
                    />
                  ) : (
                    <>
                      <b>{v.stats[i]}</b>
                      <button onClick={() => switchScore(i, (i + 1) % 6)}>
                        ↔
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
          {(v.raceId === "half_elf" || v.subraceId === "variant") && (
            <div className="row">
              {[0, 1].map((i) => (
                <select
                  key={i}
                  value={(v.bonus ?? ["STR", "DEX"])[i]}
                  onChange={(e) => {
                    const bonus = v.bonus ?? ["STR", "DEX"];
                    bonus[i] = e.target.value as keyof typeof abilities;
                    update({ bonus });
                  }}
                >
                  {keys
                    .filter((k) => k !== "CHA" || v.raceId !== "half_elf")
                    .map((k) => (
                      <option key={k} value={k}>
                        {abilities[k]} +1
                      </option>
                    ))}
                </select>
              ))}
            </div>
          )}
        </>
      )}
      {page === 3 && (
        <>
          {menu("Прошлое", lib.backgrounds, v.backgroundId, (backgroundId) =>
            update({ backgroundId }),
          )}
          {lore("backgrounds", v.backgroundId)}
          <Field title="Привычки, идеалы и слабости">
            <textarea
              onChange={(e) => update({ traits: e.target.value })}
              value={v.traits ?? ""}
            />
          </Field>
        </>
      )}
      {page === 4 && (
        <>
          <div className="row">
            {(["a", "b", "gold"] as const).map((kit, i) => (
              <button
                key={kit}
                className={kit === v.kit ? "on" : ""}
                onClick={() => update({ kit })}
              >
                {["Комплект А", "Комплект Б", "Купить за золото"][i]}
              </button>
            ))}
          </div>
          {v.kit === "gold" ? (
            <div className="choices">
              {lib.equipment.map((t) => (
                <label key={t.id}>
                  <input
                    type="checkbox"
                    checked={v.gear?.includes(t.id) ?? false}
                    onChange={() => pick("gear", t.id)}
                  />
                  {t.nameRu} · {t.costGp} зм
                </label>
              ))}
            </div>
          ) : (
            <p className="quote">
              {(() => {
                try {
                  return builder(lib, v, seed)
                    .inventory.map((t) => t.nameRu)
                    .join(", ");
                } catch {
                  return "Проверьте навыки и характеристики.";
                }
              })()}
            </p>
          )}
        </>
      )}
      {page === 5 &&
        (spells.length ? (
          <div className="choices">
            <p className="quote">
              Доступно заговоров — {capacity.cantrips}.{" "}
              {["cleric", "druid"].includes(v.classId)
                ? "Круг 1 · подготовьте до 1 + модификатор Мудрости (минимум 1)."
                : "Заклинания первого круга — " + capacity.spells + "."}
            </p>
            {spells.map((t) => (
              <label key={t.id} title={t.descriptionRu}>
                <input
                  type="checkbox"
                  checked={v.spells.includes(t.id)}
                  disabled={
                    !v.spells.includes(t.id) &&
                    spells.filter(
                      (s) => s.level === t.level && v.spells.includes(s.id),
                    ).length >= (t.level ? capacity.spells : capacity.cantrips)
                  }
                  onChange={() => pick("spells", t.id)}
                />
                {t.nameRu} · {t.level || "заговор"}
              </label>
            ))}
          </div>
        ) : (
          <p className="quote">
            На первом уровне у этого класса нет книги заклинаний.
          </p>
        ))}
      {page === 6 && (
        <>
          <div className="row">
            {Array.from({ length: 12 }, (_, i) => (
              <button
                key={i}
                className={i === v.portrait ? "on icon" : "icon"}
                onClick={() => update({ portrait: i })}
              >
                <Crest i={i} />
              </button>
            ))}
          </div>
          <div className="columns">
            <Field title="Имя героя">
              <input
                value={v.name}
                maxLength={50}
                onChange={(e) => update({ name: e.target.value })}
              />
            </Field>
            <Field title="Мировоззрение">
              <select
                value={v.alignment}
                onChange={(e) =>
                  update({ alignment: e.target.value as Draft["alignment"] })
                }
              >
                {["LG", "NG", "CG", "LN", "N", "CN", "LE", "NE", "CE"].map(
                  (k, i) => (
                    <option key={k} value={k}>
                      {
                        [
                          "Законно-доброе",
                          "Нейтрально-доброе",
                          "Хаотично-доброе",
                          "Законно-нейтральное",
                          "Нейтральное",
                          "Хаотично-нейтральное",
                          "Законно-злое",
                          "Нейтрально-злое",
                          "Хаотично-злое",
                        ][i]
                      }
                    </option>
                  ),
                )}
              </select>
            </Field>
          </div>
          <Field title="Личная цель">
            <input
              value={v.hook}
              onChange={(e) => update({ hook: e.target.value })}
            />
          </Field>
          <label>
            <input
              type="checkbox"
              checked={!!v.ai}
              onChange={() => update({ ai: !v.ai })}
            />
            Мастер озвучивает спутника
          </label>
        </>
      )}
      <footer className="row">
        <button onClick={() => (page ? go(page - 1) : back())}>
          <ArrowLeft />
          Назад
        </button>
        <button
          className="primary ml-auto"
          disabled={
            (page === 6 && !v.name.trim()) ||
            (v.method === "point" && pointCost(v.stats) > 27)
          }
          onClick={() => (page === 6 ? done() : go(page + 1))}
        >
          {page === 6 ? "Добавить в отряд" : "Далее"}
          <ArrowRight />
        </button>
      </footer>
    </div>
  );
}
