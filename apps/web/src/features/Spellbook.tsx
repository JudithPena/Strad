import { useState } from "react";
import {
  itemSpells,
  canPrepare,
  preparationLimit,
  fieldSpell,
} from "@chronicle/engine";
import { type CharacterSheet, type Spell } from "@chronicle/shared";
import { act, useGame } from "../store/gameStore";
import { Field } from "../ui";
function Casting({
  spell: s,
  hero: h,
  sourceId,
}: {
  spell: Spell;
  hero: CharacterSheet;
  sourceId?: string;
}) {
  const v = useGame((t) => t.view)!,
    b = h.spellcasting,
    [recipient, give] = useState(h.id),
    [level, raise] = useState<number>(s.level),
    [item, select] = useState(""),
    [text, describe] = useState("");
  const target = v.party.find((t) => t.id === recipient) ?? h;
  const slots = b.slots
    .filter((t) => t.current && t.level >= s.level)
    .map((t) => Number(t.level));
  if (
    b.pactMagic?.current &&
    b.pactMagic.slotLevel >= s.level &&
    !slots.includes(b.pactMagic.slotLevel)
  )
    slots.push(b.pactMagic.slotLevel);
  if (
    h.resources.some((r) => r.id === "initiate_" + s.id && r.current) &&
    !slots.includes(1)
  )
    slots.unshift(1);
  if (sourceId) slots.splice(0, slots.length, s.level);
  const choice = s.level ? (slots.includes(level) ? level : slots[0]) : 0;
  const apply = (ritual: boolean) =>
    act(
      "/characters/" + h.id + "/cast",
      {
        sourceId,
        spellId: s.id,
        level: ritual ? s.level : choice,
        targetId: target.id,
        ritual,
        itemId: item || undefined,
        intent: text,
      },
      true,
    );
  const ready =
    !!sourceId ||
    [
      ...b.knownCantripIds,
      ...b.alwaysPreparedSpellIds,
      ...b.preparedSpellIds,
    ].includes(s.id) ||
    h.classes.some(
      (k) =>
        ["warlock", "ranger", "sorcerer", "bard"].includes(k.classId) &&
        s.classes.includes(k.classId) &&
        b.knownSpellIds.includes(s.id),
    );
  if (!fieldSpell(s) || v.combat) return null;
  return (
    <section className="stack">
      <div className="columns">
        <Field title="Цель">
          <select
            value={target.id}
            onChange={(e) => {
              give(e.target.value);
              select("");
            }}
          >
            {v.party.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
        {!!s.level && (
          <Field title="Ячейка">
            <select
              value={choice ?? ""}
              onChange={(e) => raise(+e.target.value)}
            >
              {!slots.length && <option value="">Нет свободных ячеек</option>}
              {slots.map((n) => (
                <option key={n} value={n}>
                  {n} круг
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
      {s.nameRu === "Опознание" && (
        <select
          aria-label="Предмет для опознания"
          value={item}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">Выберите предмет</option>
          {target.inventory.map((i) => (
            <option value={i.instanceId} key={i.instanceId}>
              {i.nameRu}
            </option>
          ))}
        </select>
      )}
      {s.resolutionMode === "hybrid_ai_adjudicated" && (
        <input
          placeholder="Что вы хотите сделать с помощью заклинания?"
          value={text}
          maxLength={400}
          onChange={(e) => describe(e.target.value)}
        />
      )}
      <div className="row">
        <button
          disabled={!ready || choice === undefined}
          className="primary"
          onClick={() => apply(false)}
        >
          {ready ? "Сотворить" : "Не подготовлено"}
        </button>
        {!sourceId &&
          s.ritual &&
          (!!h.moduleExtensions?.["ritual_" + s.id] ||
            h.classes.some((t) =>
              ["wizard", "cleric", "druid", "bard"].includes(t.classId),
            )) && (
            <button onClick={() => apply(true)}>Ритуал · +10 мин.</button>
          )}
      </div>
    </section>
  );
}
export function Spellbook({ hero: h }: { hero: CharacterSheet }) {
  const { lib, view } = useGame(),
    b = h.spellcasting,
    count = preparationLimit(h);
  const [chosen, choose] = useState(b.preparedSpellIds);
  const known = [
    ...b.knownCantripIds,
    ...b.knownSpellIds,
    ...b.alwaysPreparedSpellIds,
    ...b.preparedSpellIds,
  ];
  return (
    <>
      {b.concentration && (
        <p className="quote">Концентрация · {b.concentration.spellNameRu}</p>
      )}
      {!!count && !view!.combat && (
        <details>
          <summary>
            Подготовка · {chosen.length} / {count}
          </summary>
          <p>
            Набор можно изменить после долгого отдыха. Подготовка занимает
            минуту за каждый круг.
          </p>
          <div className="choices">
            {lib!.spells
              .filter((s) => canPrepare(h, s))
              .map((t) => (
                <label key={t.id} title={t.descriptionRu}>
                  <input
                    type="checkbox"
                    checked={chosen.includes(t.id)}
                    disabled={!chosen.includes(t.id) && chosen.length >= count}
                    onChange={() =>
                      choose(
                        chosen.includes(t.id)
                          ? chosen.filter((id) => id !== t.id)
                          : [...chosen, t.id],
                      )
                    }
                  />
                  {t.nameRu} · {t.level}
                </label>
              ))}
          </div>
          <button
            onClick={() =>
              act("/characters/" + h.id + "/prepare", { spells: chosen })
            }
          >
            Подготовить
          </button>
        </details>
      )}
      {itemSpells(h, view!.carried, lib!.spells).map(({ it, spell }) => {
        const s = lib!.spells.find((v) => v.id === spell.id)!;
        return fieldSpell(s) ? (
          <details key={it.instanceId + spell.id}>
            <summary>
              {it.nameRu} · {s.nameRu}
            </summary>
            <Casting spell={s} hero={h} sourceId={it.instanceId} />
          </details>
        ) : null;
      })}
      {lib!.spells
        .filter((s) => known.includes(s.id))
        .map((t) => (
          <details key={t.id}>
            <summary>
              {t.nameRu} · {t.level || "заговор"} {t.ritual && " · Ритуал"}
            </summary>
            <p>
              {t.castingTime} · {t.durationTextRu}
            </p>
            <p className="prose">{t.descriptionRu}</p>
            <Casting spell={t} hero={h} />
          </details>
        ))}
    </>
  );
}
