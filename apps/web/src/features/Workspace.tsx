import { rollSound } from "../audio/webAudioEngine";
import { Volume2, VolumeX } from "lucide-react";
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  ArrowUp,
  BookOpen,
  ChevronLeft,
  Compass,
  Dices,
  House,
  Save,
  ScrollText,
  Search,
  Send,
  Settings2,
  Shield,
  Swords,
  Tent,
  User,
} from "lucide-react";
import { useGame, modal, act, set, home, asset } from "../store/gameStore";
import { Crest, Window, detail, badge, Mark } from "../ui";
import { conditions } from "@chronicle/shared";
export function Dice() {
  const [formula, show] = useState("1к20"),
    [rolling, toggle] = useState(false);
  function send() {
    toggle(true);
    rollSound();
    setTimeout(() => {
      void act("/roll", { formula }, true);
      toggle(false);
    }, 450);
  }
  return (
    <Window title="Лоток костей">
      <div className="stack">
        <div className="row wrap">
          {[4, 6, 8, 10, 12, 20, 100].map((n) => (
            <button
              className={formula === "1к" + n ? "on" : ""}
              key={n}
              onClick={() => show("1к" + n)}
            >
              к{n}
            </button>
          ))}
        </div>
        <input value={formula} onChange={(e) => show(e.target.value)} />
        <button className="primary" disabled={rolling} onClick={send}>
          <Dices className={rolling ? "spin" : ""} />
          Бросить
        </button>
      </div>
    </Window>
  );
}
function Pending() {
  const { view, quick } = useGame(),
    p = view!.pendingRoll!,
    [spend, use] = useState(false),
    [rolling, toggle] = useState(false);
  function send() {
    toggle(true);
    rollSound();
    setTimeout(() => {
      void act("/roll", { spendInspiration: spend });
      toggle(false);
    }, 450);
  }
  useEffect(() => {
    if (quick) send();
  }, []);
  return (
    <div className="pending">
      <h3>
        {p.reason} {p.dc && " · Сл " + p.dc}
      </h3>
      {view!.party.find((h) => h.id === p.characterId)?.inspiration && (
        <label>
          <input type="checkbox" checked={spend} onChange={() => use(!spend)} />
          Потратить Вдохновение
        </label>
      )}
      <button className="primary" disabled={rolling} onClick={send}>
        <Dices className={rolling ? "spin" : ""} />
        Бросить 1к20
      </button>
    </div>
  );
}
function Chronicle() {
  const { view, selected, config, busy } = useGame(),
    v = view!,
    h = v.party[selected]!,
    [text, edit] = useState(""),
    ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [v.turn, v.room]);
  function send(t: string) {
    if (!t.trim()) return;
    void act(
      v.combat ? "/combat/intent" : "/turn",
      v.combat
        ? { type: "improvise_ai_stunt", playerDescriptionRu: t }
        : { text: t },
    );
    edit("");
  }
  return (
    <aside className="chronicle">
      <h3>
        <ScrollText /> Хроника
      </h3>
      <div className="feed" ref={ref}>
        {v.log.map((l, i) => (
          <div key={i} className={"entry " + l.kind}>
            {["PLAYER", "NPC", "DM", "ROOM_ENTERED"].includes(l.kind) && (
              <small>
                {l.actor ??
                  (config?.active ? "ИИ-Мастер" : "Базовый рассказчик")}
              </small>
            )}
            <p>{l.text}</p>
            {l.roll && (
              <p className={"result " + (l.roll.outcome ?? "")}>
                <Dices />
                {l.roll.formula.replaceAll("d", "к")} [
                {l.roll.rawRolls.join(", ")}] = <b>{l.roll.total}</b>{" "}
                {l.roll.targetDcOrAc !== undefined && (
                  <b>
                    {l.roll.outcome === "critical_success"
                      ? "КРИТИЧЕСКИЙ УСПЕХ"
                      : l.roll.outcome?.includes("success")
                        ? "УСПЕХ"
                        : "ПРОВАЛ"}
                  </b>
                )}
                {l.roll.targetDcOrAc ? " / " + l.roll.targetDcOrAc : ""}
              </p>
            )}
          </div>
        ))}
      </div>
      {v.pendingRoll ? (
        <Pending />
      ) : (
        <div className="inputbox">
          {!v.combat &&
            v.speech?.suggestedActions.map((a) => (
              <button key={a.labelRu} onClick={() => send(a.intentTextRu)}>
                {a.labelRu}
              </button>
            ))}
          <small>{v.combat ? "Боевой трюк" : h.name}</small>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              send(text);
            }}
          >
            <input
              placeholder={v.combat ? "Опишите трюк…" : "Что вы делаете?"}
              value={text}
              onChange={(e) => edit(e.target.value)}
            />
            <button
              aria-label="Отправить"
              className="icon"
              disabled={busy || !text.trim()}
            >
              <Send />
            </button>
          </form>
        </div>
      )}
    </aside>
  );
}
export function Actions() {
  const v = useGame((s) => s.view)!;
  return (
    <div className="actions row wrap">
      {v.hasEncounter && (
        <button className="primary" onClick={() => act("/combat/start")}>
          <Swords />
          Вступить в бой
        </button>
      )}
      {v.scene.visiblePois.map((p) => (
        <button
          key={p.poiId}
          onClick={() => act("/poi/" + p.poiId + "/interact")}
        >
          {p.nameRu}
        </button>
      ))}
      {v.traps.map((t) => (
        <button key={t.id} onClick={() => act("/poi/" + t.id + "/interact")}>
          Обезвредить · {t.name}
        </button>
      ))}
      {v.shop && <button onClick={() => modal("shop")}>Лавка</button>}
      {!v.hasEncounter &&
        v.exits.map((d) => (
          <button key={d.id} onClick={() => act("/room/" + d.id + "/enter")}>
            {d.label}
          </button>
        ))}
      <button onClick={() => act("/search")}>
        <Search />
        Осмотреться
      </button>
      {!v.hasEncounter && (
        <button onClick={() => modal("camp")}>
          <Tent />
          Лагерь
        </button>
      )}
    </div>
  );
}
export function Workspace({ children }: { children?: ReactNode }) {
  const { view, selected, modules, muted } = useGame(),
    v = view!,
    h = v.party[selected]!,
    m = modules.find((m) => m.id === v.moduleId)!;
  return (
    <div className="play">
      <header className="row">
        <button className="icon" title="В меню" onClick={home}>
          <House />
        </button>
        <strong>{v.title}</strong>
        <span className="ml-auto">{v.time}</span>
        <button
          className="icon"
          title={muted ? "Включить звук" : "Выключить звук"}
          onClick={() => {
            localStorage.muted = String(!muted);
            set({ muted: !muted });
          }}
        >
          {muted ? <VolumeX /> : <Volume2 />}
        </button>
        <button onClick={() => modal("journal")}>
          <ScrollText />
          Дневник
        </button>
        <button
          className="icon"
          title="Справочник"
          onClick={() => modal("books")}
        >
          <BookOpen />
        </button>
        <button
          className="icon"
          title="Сохранить"
          onClick={() => modal("checkpoints")}
        >
          <Save />
        </button>
        <button
          className="icon"
          title="Настройки"
          onClick={() => modal("settings")}
        >
          <Settings2 />
        </button>
      </header>
      <aside className="party">
        <h3>
          <Shield />
          Отряд
        </h3>
        {v.party.map((t, i) => (
          <div key={t.id}>
            <button
              className={"person " + (i === selected ? "on" : "")}
              onClick={() => {
                if (i === selected) modal("sheet");
                else set({ selected: i });
              }}
            >
              <Crest i={badge(t)} />
              <div>
                <b>{t.name.split(" ")[0]}</b>
                <p>{detail(t)}</p>
                <progress value={t.currentHp} max={t.maxHp} />
                <p>
                  {t.currentHp} / {t.maxHp} · КД {t.calculatedAc}
                </p>
                {t.conditions.map((c) => (
                  <small key={c.id}>{conditions[c.id]}</small>
                ))}
              </div>
            </button>
            {v.levels[i]! > t.totalLevel && !v.combat && (
              <button onClick={() => set({ selected: i, modal: "level" })}>
                <ArrowUp />
                Повысить уровень
              </button>
            )}
          </div>
        ))}
        <button onClick={() => modal("sheet")}>
          <User />
          Лист героя
        </button>
        <button disabled={!!v.combat} onClick={() => modal("dice")}>
          <Dices />
          Бросить кости
        </button>
        <div className="goal">
          <small>Текущая цель</small>
          <p>
            {v.journal.findLast((t) => t.status === "active")?.descriptionRu ??
              v.scene.roomNameRu}
          </p>
        </div>
      </aside>
      <section className="stage">
        {v.defeated ? (
          <div className="ending">
            <h2>Отряд пал</h2>
            <button onClick={() => modal("checkpoints")}>
              Выбрать сохранение
            </button>
          </div>
        ) : v.epilogue ? (
          <div className="ending">
            <small>Эпилог</small>
            <h2>{v.title}</h2>
            {v.epilogue.map((t) => (
              <p key={t}>{t}</p>
            ))}
            {v.party.map((t) => (
              <p key={t.id}>
                {t.name} · {t.personality.campaignHook}
              </p>
            ))}
            <a
              className="button"
              download="heroes.json"
              href={
                "data:application/json;charset=utf-8," +
                encodeURIComponent(JSON.stringify(v.party))
              }
            >
              Экспортировать героев
            </a>
          </div>
        ) : (
          (children ?? (
            <>
              <div
                className="sceneArt"
                style={{
                  backgroundImage: "url(" + asset(v.moduleId, m.art) + ")",
                }}
              >
                <h1>{v.scene.roomNameRu}</h1>
              </div>
              <Actions />
            </>
          ))
        )}
      </section>
      <Chronicle />
    </div>
  );
}
