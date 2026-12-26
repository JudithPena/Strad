import { useEffect, useState } from "react";
import {
  MousePointer2,
  Swords,
  Wand,
  SkipForward,
  Shield,
  Footprints,
} from "lucide-react";
import {
  type CombatActionIntent as Intent,
  conditions,
} from "@chronicle/shared";
import { current } from "@chronicle/engine";
import { useGame, get, set, act } from "../../store/gameStore";
import { TacticalCanvasViewport } from "./TacticalCanvasViewport";
export const send = (a: Intent) => act("/combat/intent", a);
export type Mode =
  | "move"
  | "attack"
  | "cast_spell"
  | "help"
  | "shove"
  | "push"
  | "grapple"
  | "use_item";
const names = {
  move: "Движение",
  attack: "Атака",
  cast_spell: "Магия",
  help: "Помощь",
  shove: "Сбить с ног",
  push: "Толкнуть",
  grapple: "Захват",
  use_item: "Зелье",
};
function ReactionModal() {
  const b = useGame((s) => s.view!.combat!),
    p = b.pendingReaction!;
  const trigger = {
    opportunity_attack: "Провоцированная атака",
    spell_shield: "Щит",
    hellish_rebuke: "Адское возмездие",
    uncanny_dodge: "Невероятное уклонение",
    protection_style: "Защита",
  }[p.triggerType];
  return (
    <div className="shade">
      <section role="dialog" aria-label="Реакция" className="window stack">
        <small>Реакция · {b.combatants[p.reactorId]?.nameRu}</small>
        <h2>{trigger}</h2>
        <p>
          {b.combatants[p.triggerCombatantId]?.nameRu}
          {p.incomingDamage !== undefined
            ? " · входящий урон " + p.incomingDamage
            : ""}
        </p>
        <div className="row">
          <button
            className="primary"
            onClick={() => act("/combat/reaction", { accept: true })}
          >
            Применить
          </button>
          <button onClick={() => act("/combat/reaction", { accept: false })}>
            Пропустить
          </button>
        </div>
      </section>
    </div>
  );
}
export function CombatHud() {
  const { view, lib } = useGame(),
    v = view!,
    b = v.combat!,
    u = current(b),
    h = v.party.find((t) => t.id === u.sourceId) ?? v.party[0]!,
    book = h.spellcasting;
  const [mode, aim] = useState<Mode>("move"),
    [nonLethal, spare] = useState(false),
    [marked, mark] = useState(""),
    [grid, opacity] = useState(0.25),
    [spellId, pick] = useState(""),
    [level, setLevel] = useState(0),
    [itemId, choose] = useState("");
  const ids = [
    ...book.knownCantripIds,
    ...book.alwaysPreparedSpellIds,
    ...book.preparedSpellIds,
    ...(h.classes.some((t) =>
      ["bard", "sorcerer", "ranger", "warlock"].includes(t.classId),
    )
      ? book.knownSpellIds
      : []),
  ];
  const spells = lib!.spells
    .filter(
      (t) =>
        ids.includes(t.id) && ["action", "bonus_action"].includes(t.actionCost),
    )
    .sort((a, b) => a.level - b.level);
  const spell = spells.find((t) => t.id === spellId) ?? spells[0];
  const slots: number[] = book.slots
    .filter((t) => t.current && t.level >= (spell?.level ?? 0))
    .map((t) => t.level);
  if (
    book.pactMagic?.current &&
    book.pactMagic.slotLevel >= (spell?.level ?? 0) &&
    !slots.includes(book.pactMagic.slotLevel)
  )
    slots.push(book.pactMagic.slotLevel);
  const slot = spell?.level ? (slots.includes(level) ? level : slots[0]) : 0;
  const items = h.inventory.filter(
    (i) => /зелье.*лечен/iu.test(i.nameRu) && i.quantity,
  );
  const controls = [
    () => aim("move"),
    () => aim("attack"),
    () => spells.length && aim("cast_spell"),
    () => send({ type: "dash" }),
    () => send({ type: "disengage" }),
    () => send({ type: "dodge" }),
    () => send({ type: "hide" }),
    () => aim("help"),
    () => aim("grapple"),
  ];
  useEffect(() => {
    aim("move");
    pick("");
    setLevel(0);
    choose("");
    const i = v.party.findIndex((t) => t.id === u.sourceId);
    if (i >= 0) set({ selected: i });
  }, [u.combatantId, b.round]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        get().modal ||
        v.pendingRoll ||
        b.pendingReaction ||
        e.altKey ||
        e.ctrlKey ||
        e.repeat ||
        (e.target as Element).closest("input,textarea,select")
      )
        return;
      if (e.code === "Escape") aim("move");
      if (e.code === "Space") {
        e.preventDefault();
        if (confirm("Завершить ход?")) void send({ type: "end_turn" });
      }
      if (/^Digit/.test(e.code)) controls[Number(e.key) - 1]?.();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const targeting = (a: Mode) => ({
    onClick: () => aim(a),
    className: mode === a ? "on" : "",
  });
  return (
    <>
      <div className="initiative row">
        <small>Раунд {b.round}</small>
        {b.turnOrder.map((id) => {
          const t = b.combatants[id]!;
          return (
            <button
              className={(t === u ? "on " : "") + t.faction}
              key={id}
              title={
                t.nameRu +
                " · КД " +
                t.ac +
                " · " +
                t.currentHp +
                "/" +
                t.maxHp +
                " " +
                t.conditions.map((c) => conditions[c.id]).join(", ")
              }
              onPointerEnter={() => mark(id)}
              onPointerLeave={() => mark("")}
            >
              {t.initiative} · {t.nameRu.split(" ")[0]}
            </button>
          );
        })}
      </div>
      <TacticalCanvasViewport
        mode={mode}
        spell={mode === "cast_spell" ? spell : undefined}
        slot={slot}
        grid={grid}
        marked={marked}
        nonLethal={nonLethal}
        item={itemId || items[0]?.instanceId}
      />
      <div className="hud">
        <div className="economy row">
          <b>{u.nameRu.split(" ")[0]}</b>
          {["Действие", "Бонус", "Реакция", "Предмет"].map((s, i) => (
            <span
              key={s}
              style={{
                opacity: [
                  u.hasUsedAction && !b.extra,
                  u.hasUsedBonusAction,
                  u.hasUsedReaction,
                  u.hasUsedFreeObjectInteraction,
                ][i]
                  ? 0.35
                  : 1,
              }}
            >
              <i
                style={{ color: ["#75d7a2", "#efaf66", "#be90e7", "#eee"][i] }}
              >
                ◆
              </i>{" "}
              {s}
            </span>
          ))}
          <span style={{ color: "#8dcbff" }}>
            ◆ {u.remainingMovementFt}/{u.speedFt} фт.
          </span>
          <input
            type="range"
            title="Сетка 5 × 5 фт."
            min="0"
            max=".5"
            step=".05"
            value={grid}
            onChange={(e) => opacity(+e.target.value)}
          />
        </div>
        {mode === "cast_spell" && spell && (
          <div className="row spells">
            <select
              aria-label="Заклинание"
              value={spell.id}
              onChange={(e) => {
                pick(e.target.value);
                setLevel(0);
              }}
            >
              {spells.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.level || "Заговор"} · {s.nameRu}
                </option>
              ))}
            </select>
            {!!spell.level &&
              (slot ? (
                <select
                  aria-label="Ячейка"
                  value={slot}
                  onChange={(e) => setLevel(+e.target.value)}
                >
                  {slots.map((n) => (
                    <option key={n} value={n}>
                      {n} круг
                    </option>
                  ))}
                </select>
              ) : (
                <span>Нет ячеек</span>
              ))}
            <span>
              {spell.aoe
                ? spell.aoe.sizeFeet + " фт. · укажите область"
                : "Выберите цель"}
            </span>
          </div>
        )}
        {mode === "use_item" && (
          <select
            aria-label="Зелье"
            value={itemId}
            onChange={(e) => choose(e.target.value)}
          >
            {items.map((t) => (
              <option key={t.instanceId} value={t.instanceId}>
                {t.nameRu}
              </option>
            ))}
          </select>
        )}
        <div className="row hotbar">
          <button {...targeting("move")}>
            <MousePointer2 />1 Движение
          </button>
          <button
            {...targeting("attack")}
            disabled={u.hasUsedAction && !b.extra}
          >
            <Swords />2 Атака
          </button>
          <button {...targeting("cast_spell")} disabled={!spells.length}>
            <Wand />3 Магия
          </button>
          <button
            title="Применить тактику движка на один ход"
            onClick={() => act("/combat/auto", { nonLethal })}
          >
            Автоход
          </button>
          <button
            className="primary"
            onClick={() => send({ type: "end_turn" })}
          >
            <SkipForward />
            Завершить ход
          </button>
        </div>
        <div className="row hotbar">
          <label>
            <input
              type="checkbox"
              checked={nonLethal}
              onChange={() => spare(!nonLethal)}
            />
            Несмертельный удар
          </label>
          {u.conditions.some((t) => t.id === "prone") && (
            <button onClick={() => send({ type: "stand_up" })}>Встать</button>
          )}
          {h.resources
            .filter((t) =>
              ["hands", "surge", "second_wind", "rage", "ki"].includes(t.id),
            )
            .map((r) => (
              <button
                disabled={!r.current}
                key={r.id}
                onClick={() => send({ type: "use_feature", featureId: r.id })}
              >
                {r.nameRu} · {r.current}
              </button>
            ))}
          <button onClick={controls[3]}>
            <Footprints />4 Рывок
          </button>
          <button onClick={controls[4]}>5 Отход</button>
          <button onClick={controls[5]}>
            <Shield />6 Уклонение
          </button>
          <button onClick={controls[6]}>7 Засада</button>
          {(["help", "grapple", "shove", "push", "use_item"] as const).map(
            (a) => (
              <button
                key={a}
                {...targeting(a)}
                disabled={a === "use_item" && !items.length}
              >
                {names[a]}
              </button>
            ),
          )}
          <button
            onClick={() =>
              document
                .querySelector<HTMLInputElement>(".inputbox input")
                ?.focus()
            }
          >
            Импровизация
          </button>
        </div>
      </div>
      {b.pendingReaction && <ReactionModal />}
    </>
  );
}
