import { FeatPicker } from "./FeatPicker";
import type { FeatOptions } from "@chronicle/engine";
import { Spellbook } from "./Spellbook";
import { useState, useEffect } from "react";
import { ArrowUp, Coins, Download, Plus, RotateCcw } from "lucide-react";
import {
  mod,
  skills,
  SKILL_TO_ABILITY,
  abilities,
  conditions,
  type SkillKey,
  type AbilityKey,
} from "@chronicle/shared";
import { asiAt, subclassAt, keys, money } from "@chronicle/engine";
import {
  useGame,
  act,
  modal,
  campUrl,
  api,
  request,
  task,
  play,
} from "../store/gameStore";
import { Window, Tabs, Field, detail, entry } from "../ui";
import type { View } from "@chronicle/ai-dm";
export function Journal() {
  const v = useGame((s) => s.view)!,
    [tab, change] = useState(0);
  return (
    <Window title="Дневник приключений">
      <Tabs
        labels={["Задания", "Персонажи", "Фракции", "Записи"]}
        active={tab}
        select={change}
      />
      {tab === 0 &&
        v.journal.map((q) => (
          <div className="quote" key={q.id}>
            <small>
              {q.status === "active"
                ? "В пути"
                : q.status === "complete"
                  ? "Выполнено"
                  : "Провалено"}
            </small>
            <h3>{q.titleRu}</h3>
            {q.descriptionRu}
          </div>
        ))}
      {tab === 1 &&
        (v.people.length ? (
          v.people.map((t) => (
            <p className="line" key={t.name}>
              {t.name} · {t.role}
            </p>
          ))
        ) : (
          <p>Пока никто не встречен.</p>
        ))}
      {tab === 2 &&
        v.factions.map((t) => (
          <div className="line" key={t.name}>
            {t.name} · {t.rep}
            {t.rank && " · " + t.rank.titleRu + " · " + t.rank.perkRu}
            <progress max={t.max - t.min} value={t.rep - t.min} />
          </div>
        ))}
      {tab === 3 &&
        v.log
          .filter((l) => l.kind === "INTERACTION" || l.kind === "QUEST_UPDATED")
          .map((l, i) => (
            <p className="quote" key={i}>
              {l.text}
            </p>
          ))}
    </Window>
  );
}
export function Level() {
  const { view, lib, selected } = useGame(),
    h = view!.party[selected]!;
  const [cls, choose] = useState(h.classes[0]!.classId),
    [sub, pick] = useState(""),
    [featOptions, options] = useState<FeatOptions>({}),
    [feat, setFeat] = useState(""),
    [a, stat] = useState<AbilityKey>("CON"),
    [b, second] = useState<AbilityKey>("CON"),
    [rollHp, roll] = useState(false),
    [learn, learnSpell] = useState("");
  const level = (h.classes.find((c) => c.classId === cls)?.level ?? 0) + 1;
  const paths = lib!.subclasses.filter((t) => t.classId === cls);
  const start = level === subclassAt(cls),
    asi = asiAt(cls, level);
  return (
    <Window title={"Повышение · " + h.name}>
      <div className="stack">
        <Field title="Класс">
          <select
            value={cls}
            onChange={(e) => {
              choose(e.target.value);
              pick("");
              learnSpell("");
            }}
          >
            {lib!.classes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nameRu}
              </option>
            ))}
          </select>
        </Field>
        {start && (
          <Field title="Путь">
            <select value={sub} onChange={(e) => pick(e.target.value)}>
              {paths.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nameRu}
                </option>
              ))}
            </select>
          </Field>
        )}
        {asi && (
          <>
            <Field title="Развитие">
              <select
                value={feat}
                onChange={(e) => {
                  setFeat(e.target.value);
                  options({});
                }}
              >
                <option value="">Увеличение характеристик</option>
                {lib!.feats.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nameRu}
                  </option>
                ))}
              </select>
            </Field>
            {feat && (
              <FeatPicker
                id={feat}
                options={featOptions}
                update={(change) => options({ ...featOptions, ...change })}
              />
            )}
            {!feat && (
              <div className="columns">
                {[stat, second].map((fn, i) => (
                  <select
                    key={i}
                    value={i ? b : a}
                    onChange={(e) => fn(e.target.value as AbilityKey)}
                  >
                    {keys.map((k) => (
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
        <label>
          <input
            type="checkbox"
            checked={rollHp}
            onChange={(e) => roll(e.target.checked)}
          />
          Бросить Кость Хитов вместо среднего значения
        </label>
        <Field title="Изучить заклинание">
          <select value={learn} onChange={(e) => learnSpell(e.target.value)}>
            <option value="">Оставить текущий набор</option>
            {lib!.spells
              .filter(
                (t) =>
                  t.classes.includes(cls) && t.level <= Math.ceil(level / 2),
              )
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nameRu} · {t.level}
                </option>
              ))}
          </select>
        </Field>
        <button
          className="primary"
          onClick={() =>
            act(
              "/characters/" + h.id + "/level-up",
              {
                classId: cls,
                subclassId: start ? sub || paths[0]?.id : undefined,
                asi: asi && !feat ? [a, b] : undefined,
                ...featOptions,
                featId: asi && feat ? feat : undefined,
                rollHp,
                spells: learn ? [learn] : [],
              },
              true,
            )
          }
        >
          <ArrowUp />
          Получить уровень {h.totalLevel + 1}
        </button>
      </div>
    </Window>
  );
}
export function Sheet({
  shop = false,
  inventory = false,
}: {
  shop?: boolean;
  inventory?: boolean;
}) {
  const { view, selected, lib } = useGame(),
    v = view!,
    h = v.party[selected]!,
    b = h.spellcasting;
  const [tab, change] = useState(shop || inventory ? 3 : 0),
    [target, to] = useState(""),
    [slot, wear] = useState("");
  const deal = (action: string, itemId: string) =>
    act("/characters/" + h.id + "/inventory", {
      action,
      itemId,
      targetId: target || undefined,
      slot: slot || undefined,
    });
  const testRoll = (bonus: number) =>
    act("/roll", { formula: "1d20" + (bonus >= 0 ? "+" : "") + bonus }, true);
  return (
    <Window title={shop ? "Торговля" : h.name} wide>
      <div className="row">
        {detail(h)} · {entry("backgrounds", h.backgroundId)}{" "}
        <span className="ml-auto row">
          <Coins />
          {money(h) / 100} зм · {Number(h.moduleExtensions?.carriedLb ?? 0)} /{" "}
          {h.abilities.STR * 15} фнт.
        </span>
      </div>
      <Tabs
        labels={["Навыки", "Бой", "Заклинания", "Инвентарь", "Личность"]}
        active={tab}
        select={change}
      />
      {tab === 0 && (
        <>
          <div className="stats">
            {keys.map((k) => (
              <button
                disabled={!!v.combat}
                onClick={() =>
                  testRoll(
                    mod(h.abilities[k]) +
                      (h.savingThrowProficiencies.includes(k)
                        ? h.proficiencyBonus
                        : 0),
                  )
                }
                key={k}
              >
                <small>{abilities[k].slice(0, 3)}</small>
                <h2>{h.abilities[k]}</h2>
                {mod(h.abilities[k]) >= 0 ? "+" : ""}
                {mod(h.abilities[k])}
              </button>
            ))}
          </div>
          <p>Характеристика — спасбросок. Навык — проверка.</p>
          <div className="columns">
            {(Object.keys(skills) as SkillKey[]).map((k) => {
              const bonus =
                mod(h.abilities[SKILL_TO_ABILITY[k]]) +
                Math.floor(h.skillProficiencies[k] * h.proficiencyBonus);
              return (
                <button
                  className="line"
                  key={k}
                  disabled={!!v.combat}
                  onClick={() => testRoll(bonus)}
                >
                  {skills[k]}
                  <b className="ml-auto">
                    {bonus >= 0 ? "+" : ""}
                    {bonus}
                  </b>
                </button>
              );
            })}
          </div>
        </>
      )}
      {tab === 1 && (
        <div className="stack">
          <p className="quote">
            Хиты {h.currentHp}/{h.maxHp} · КД {h.calculatedAc} · Скорость{" "}
            {h.speed.walk} фт. · БМ +{h.proficiencyBonus} · Инициатива{" "}
            {h.initiativeBonus} · Внимательность {h.senses.passivePerception} ·
            Опыт {h.xp}
          </p>
          {h.classes.map((t) => (
            <details key={t.classId} open>
              <summary>
                {entry("classes", t.classId)} ·{" "}
                {entry("subclasses", t.subclassId)}
              </summary>
              {lib!.classes
                .find((c) => c.id === t.classId)
                ?.progression?.slice(0, t.level)
                .map((row) => (
                  <p key={row[0]}>
                    {row.filter((s) => /[А-Яа-я]/.test(s)).join(" · ")}
                  </p>
                ))}
            </details>
          ))}
          {h.resources.map((t) => (
            <p key={t.id}>
              {t.nameRu} · {t.current}/{t.max}
            </p>
          ))}
          {h.featIds.map((k) => (
            <p key={k}>{entry("feats", k)}</p>
          ))}
          {h.conditions.map((t) => (
            <p key={t.id}>{conditions[t.id]}</p>
          ))}
          <p>Истощение · {h.exhaustionLevel}</p>
        </div>
      )}
      {tab === 2 && (
        <>
          <p className="quote">
            {b.spellSaveDc
              ? "Сл " + b.spellSaveDc + " · Атака +" + b.spellAttackBonus
              : "Нет ячеек заклинаний"}{" "}
            {b.slots.map(
              (t) => " · " + t.level + " круг " + t.current + "/" + t.max,
            )}{" "}
            {b.pactMagic &&
              " · Договор " + b.pactMagic.current + "/" + b.pactMagic.max}
          </p>
          <Spellbook hero={h} />
        </>
      )}
      {tab === 3 && (
        <div className="stack">
          <div className="columns">
            <Field title="Передать или применить">
              <select value={target} onChange={(e) => to(e.target.value)}>
                <option value="">На себя</option>
                {v.party
                  .filter((t) => t !== h)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Field
              title={
                "Ячейка · Настройка " + h.attunedItemInstanceIds.length + "/3"
              }
            >
              <select value={slot} onChange={(e) => wear(e.target.value)}>
                {Object.entries({
                  "": "Автоматически",
                  mainHand: "Правая рука",
                  offHand: "Левая рука",
                  armor: "Доспех",
                  shield: "Щит",
                  ring1: "Кольцо",
                  ring2: "Второе кольцо",
                  gloves: "Перчатки",
                  boots: "Сапоги",
                }).map(([k, t]) => (
                  <option key={k} value={k}>
                    {t}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {h.inventory.map((t) => {
            const worn = Object.entries(h.equipped).find(
              ([, id]) => id === t.instanceId,
            );
            return (
              <details key={t.instanceId}>
                <summary>
                  {worn ? "◆ " : ""}
                  {t.nameRu} × {t.quantity} {t.isAttuned ? " · Настроено" : ""}
                </summary>
                {t.isIdentified && (
                  <p>
                    {
                      v.carried.find((item) => item.id === t.templateId)
                        ?.descriptionRu
                    }
                  </p>
                )}
                {t.chargesRemaining !== undefined && (
                  <p>Заряды · {t.chargesRemaining}</p>
                )}
                <div className="row wrap">
                  {worn ? (
                    <button
                      onClick={() =>
                        act("/characters/" + h.id + "/inventory", {
                          itemId: t.instanceId,
                          action: "unequip",
                          slot: worn[0],
                        })
                      }
                    >
                      Снять
                    </button>
                  ) : (
                    <button onClick={() => deal("equip", t.instanceId)}>
                      Надеть
                    </button>
                  )}
                  {t.nameRu.startsWith("Зелье") && (
                    <button onClick={() => deal("use", t.instanceId)}>
                      Применить
                    </button>
                  )}
                  {target && !worn && (
                    <button onClick={() => deal("transfer", t.instanceId)}>
                      Передать
                    </button>
                  )}
                  {v.shop && v.shop.includes(t.templateId) && (
                    <button onClick={() => deal("sell", t.instanceId)}>
                      Продать
                    </button>
                  )}
                  {!lib!.equipment.some((i) => i.id === t.templateId) &&
                    (t.isAttuned ? (
                      <button onClick={() => deal("unattune", t.instanceId)}>
                        Снять настройку
                      </button>
                    ) : (
                      <button
                        onClick={() =>
                          act("/rest", {
                            restType: "short",
                            [t.isIdentified ? "attune" : "identify"]:
                              t.instanceId,
                          })
                        }
                      >
                        {t.isIdentified ? "Настроиться" : "Опознать"} за отдых
                      </button>
                    ))}
                </div>
              </details>
            );
          })}
          {v.shop && (
            <>
              <h3>В продаже</h3>
              {v.wares.map((t) => {
                const id = t.id;
                return (
                  <button key={id} onClick={() => deal("buy", id)}>
                    {t.nameRu}
                    <span className="ml-auto">{t.costGp} зм</span>
                    <Plus />
                  </button>
                );
              })}
            </>
          )}
        </div>
      )}
      {tab === 4 && (
        <>
          <p className="quote">{h.personality.campaignHook}</p>
          {h.personality.traits.join(" ")}
          <p>{h.personality.voiceStyleHintForAi}</p>
          {h.moduleExtensions?.darkGift === true && <p>Тёмный дар</p>}
        </>
      )}
    </Window>
  );
}
export function Checkpoints() {
  const [list, show] = useState<{ id: string; label: string; turn: number }[]>(
      [],
    ),
    [label, rename] = useState(""),
    url = campUrl() + "/snapshots";
  const load = async () => show(await request(url));
  useEffect(() => {
    void load();
  }, []);
  return (
    <Window title="Контрольные точки">
      <div className="stack">
        <div className="row">
          <input
            value={label}
            placeholder="Название"
            onChange={(e) => rename(e.target.value)}
          />
          <button
            onClick={() =>
              task(async () => {
                await request(url, { label: label || "Ручное сохранение" });
                await load();
              })
            }
          >
            Сохранить
          </button>
        </div>
        <a className="button" href={api + campUrl() + "/export"} download>
          <Download />
          Экспорт кампании
        </a>
        {list.map((t) => (
          <button
            key={t.id}
            onClick={() =>
              task(async () =>
                play(await request<View>(url + "/" + t.id + "/restore", {})),
              )
            }
          >
            <RotateCcw />
            {t.label}
            <span className="ml-auto">Ход {t.turn}</span>
          </button>
        ))}
      </div>
    </Window>
  );
}
export function Camp() {
  const [dice, count] = useState(0),
    { view, selected } = useGame();
  const h = view!.party[selected]!;
  return (
    <Window title="Лагерь">
      <div className="stack">
        <p>
          {h.name} · {h.currentHp} / {h.maxHp} хитов
        </p>
        <Field title="Потратить Костей Хитов">
          <input
            type="number"
            value={dice}
            min={0}
            max={h.hitDice.reduce((a, b) => a + b.remaining, 0)}
            onChange={(e) => count(Number(e.target.value))}
          />
        </Field>
        <button onClick={() => act("/rest", { restType: "short", dice }, true)}>
          Короткий отдых · 1 ч
        </button>
        <button onClick={() => act("/rest", { restType: "long" }, true)}>
          Продолжительный отдых · 8 ч
        </button>
        <button onClick={() => act("/wait", { minutes: 960 }, true)}>
          Ждать 16 часов
        </button>
      </div>
    </Window>
  );
}
