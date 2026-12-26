import { useState } from "react";
import {
  ArrowRight,
  ArrowLeft,
  BookOpen,
  Check,
  Download,
  FolderOpen,
  Plus,
  Settings2,
  Trash2,
  Upload,
  Users,
  Sparkles,
  ScrollText,
  ChevronRight,
} from "lucide-react";
import { defaults } from "@chronicle/engine";
import type { CharacterSheet, Draft } from "@chronicle/shared";
import {
  api,
  asset,
  loadGame,
  modal,
  play,
  request,
  refresh,
  set,
  task,
  useGame,
} from "../store/gameStore";
import { Crest, Field, Mark, Window, detail, entry } from "../ui";
import { Builder } from "./Builder";
import { Provider, Rules } from "./settings";
import type { View } from "@chronicle/ai-dm";
export function Wizard() {
  const { modules, heroes } = useGame();
  const [page, go] = useState(0),
    [pack, choose] = useState(modules[0]!),
    [rules, update] = useState(defaults),
    [seed, random] = useState(42),
    [name, rename] = useState(pack.titleRu),
    [editing, edit] = useState(false);
  const [party, change] = useState<(string | Draft)[]>([]);
  const nextIndex =
    [0, 1, 2, 3].find(
      (i) => !party.some((t) => typeof t !== "string" && t.rollIndex === i),
    ) ?? 0;
  function toggle(id: string) {
    change(party.includes(id) ? party.filter((t) => t !== id) : [...party, id]);
  }
  const begin = () =>
    task(async () =>
      play(
        await request<View>("/campaigns", {
          name,
          seed,
          settings: rules,
          party,
          moduleId: pack.id,
        }),
      ),
    );
  return (
    <Window title={editing ? "Новый герой" : "Новая кампания"} wide>
      {editing ? (
        <Builder
          seed={seed + nextIndex}
          back={() => edit(false)}
          save={(d) => {
            change([...party, { ...d, rollIndex: nextIndex }]);
            edit(false);
            set({ error: "" });
          }}
        />
      ) : (
        <div className="stack">
          <div className="steps">
            {["Модуль", "Правила", "Отряд", "Мастер"].map((t, i) => (
              <button
                disabled={i > page}
                key={t}
                onClick={() => go(i)}
                className={page >= i ? "active" : ""}
              >
                <span>0{i + 1}</span> {t}
              </button>
            ))}
          </div>
          {page === 0 && (
            <>
              {modules.map((m) => (
                <button
                  key={m.id}
                  className={"pack " + (pack.id === m.id ? "on" : "")}
                  onClick={() => {
                    choose(m);
                    rename(m.titleRu);
                    change([]);
                    void task(async () =>
                      set({
                        heroes: await request<CharacterSheet[]>(
                          "/modules/" + m.id + "/pregens",
                        ),
                      }),
                    );
                  }}
                >
                  <img src={asset(m.id, m.art)} />
                  <div>
                    <small>{m.subtitleRu}</small>
                    <h3>{m.titleRu}</h3>
                    <p>
                      Уровни {m.recommendedLevels.min}–{m.recommendedLevels.max}{" "}
                      · До {m.recommendedPartySize.max} героев
                    </p>
                  </div>
                  {pack.id === m.id && <Check className="ml-auto" />}
                </button>
              ))}
              <div className="columns">
                <Field title="Название сохранения">
                  <input
                    value={name}
                    onChange={(e) => rename(e.target.value)}
                  />
                </Field>
                <Field title="Зерно случайности">
                  <input
                    type="number"
                    min={0}
                    disabled={party.some(
                      (t) => typeof t !== "string" && t.method === "rolled",
                    )}
                    value={seed}
                    onChange={(e) => random(Number(e.target.value))}
                  />
                </Field>
              </div>
            </>
          )}
          {page === 1 && <Rules rules={rules} update={update} />}
          {page === 2 && (
            <>
              <div className="row">
                <h3>Соберите отряд · {party.length} / 4</h3>
                <button
                  className="ml-auto"
                  disabled={party.length === 4}
                  onClick={() => edit(true)}
                >
                  <Plus />
                  Создать героя
                </button>
              </div>
              <p>Первый герой возглавит отряд.</p>
              <div className="columns">
                {heroes.map((h, i) => (
                  <button
                    key={h.id}
                    disabled={party.length === 4 && !party.includes(h.id)}
                    className={"person " + (party.includes(h.id) ? "on" : "")}
                    onClick={() => toggle(h.id)}
                  >
                    <Crest i={i} />
                    <div>
                      <b>{h.name}</b>
                      <p>
                        {detail(h)} · КД {h.calculatedAc}
                      </p>
                    </div>
                    {party.includes(h.id) && <Check className="ml-auto" />}
                  </button>
                ))}
                {party.map((h, i) =>
                  typeof h === "string" ? null : (
                    <button
                      className="person on"
                      key={i}
                      onClick={() => change(party.filter((t) => t !== h))}
                    >
                      <Crest i={h.portrait} />
                      <div>
                        <b>{h.name}</b>
                        <p>{entry("classes", h.classId)}</p>
                      </div>
                      <Trash2 className="ml-auto" />
                    </button>
                  ),
                )}
              </div>
            </>
          )}
          {page === 3 && <Provider />}
          <footer className="row">
            <button onClick={() => (page ? go(page - 1) : modal())}>
              <ArrowLeft />
              Назад
            </button>
            <button
              className="primary ml-auto"
              onClick={() => (page === 3 ? begin() : go(page + 1))}
              disabled={!name.trim() || (page === 2 && !party.length)}
            >
              {page === 3 ? "Начать приключение" : "Далее"}
              <ArrowRight />
            </button>
          </footer>
        </div>
      )}
    </Window>
  );
}
export function Saves() {
  const { saves } = useGame();
  const [erase, ask] = useState("");
  return (
    <Window title="Сохранения">
      <div className="stack">
        {!saves.length && (
          <p className="quote">
            Начните новое приключение или импортируйте летопись из файла.
          </p>
        )}
        {saves.map((s) => (
          <div className="row line" key={s.id}>
            <button className="plain" onClick={() => loadGame(s.id)}>
              <BookOpen />
              <div>
                <b>{s.name}</b>
                <p>
                  День {s.day} · Ход {s.turn}
                </p>
              </div>
            </button>
            <a
              className="icon ml-auto"
              title="Экспорт"
              download
              href={api + "/campaigns/" + s.id + "/export"}
            >
              <Download />
            </a>
            <button
              className="icon"
              title="Удалить"
              onClick={() =>
                erase !== s.id
                  ? ask(s.id)
                  : task(async () => {
                      await request("/campaigns/" + s.id, undefined, "DELETE");
                      await refresh();
                    })
              }
            >
              {erase === s.id ? "Удалить навсегда?" : <Trash2 />}
            </button>
          </div>
        ))}
        <label className="button">
          <Upload />
          Импортировать летопись
          <input
            type="file"
            accept=".json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f)
                void task(async () =>
                  play(
                    await request<View>(
                      "/campaigns/import",
                      JSON.parse(await f.text()),
                    ),
                  ),
                );
            }}
          />
        </label>
      </div>
    </Window>
  );
}
export function Launcher() {
  const { modules, saves, config } = useGame(),
    m = modules[0]!;
  return (
    <main className="launcher">
      <div
        className="cover"
        style={{ backgroundImage: 'url("' + asset(m.id, m.art) + '")' }}
      />
      <div className="vignette" />
      <div className="filigree" />
      <header className="row">
        <div className="logo">
          <Mark />
          Chronicle<span>5e</span>
        </div>
        <button className="plain ml-auto" onClick={() => modal("books")}>
          <BookOpen />
          Справочник
        </button>
        <button
          className="icon"
          aria-label="Настройки"
          title="Настройки"
          onClick={() => modal("settings")}
        >
          <Settings2 />
        </button>
      </header>
      <article>
        <div className="eyebrow">
          <span /> {m.subtitleRu}
        </div>
        <h1>{m.titleRu}</h1>
        <div className="meta row">
          <span>
            <Users />
            1–{m.recommendedPartySize.max} героя
          </span>
          <i />{" "}
          <span>
            <Sparkles />
            Уровни {m.recommendedLevels.min}–{m.recommendedLevels.max}
          </span>
        </div>
        <nav className="stack">
          {saves[0] && (
            <button className="primary" onClick={() => loadGame(saves[0]!.id)}>
              <BookOpen />
              Продолжить
              <ArrowRight className="ml-auto" />
            </button>
          )}
          <button
            className={!saves.length ? "primary" : ""}
            onClick={() => modal("new")}
          >
            <ScrollText />
            Новая кампания
            <ChevronRight className="ml-auto" />
          </button>
          <button onClick={() => modal("saves")}>
            <FolderOpen />
            Сохранения
            <ChevronRight className="ml-auto" />
          </button>
        </nav>
      </article>
      <footer className="row">
        <button className="plain" onClick={() => modal("settings")}>
          <i className="lamp" />
          {config?.active ? "ИИ-Мастер" : "Базовый рассказчик"}
        </button>
        <span className="ml-auto">Редакция 2014 · Версия 1.0</span>
      </footer>
    </main>
  );
}
