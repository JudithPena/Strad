import { useState } from "react";
import { Check, Radio } from "lucide-react";
import type { RealismSettings } from "@chronicle/shared";
import { defaults } from "@chronicle/engine";
import { Field, Window } from "../ui";
import { useGame, request, set, task, type Config } from "../store/gameStore";
const labels = {
  trackEncumbrance: "Вес снаряжения",
  trackAmmunition: "Боеприпасы",
  trackRationsAndWater: "Еда и вода",
  trackLightSourcesAndTorches: "Источники света",
  requireCostlySpellComponents: "Дорогие компоненты",
  enableDmgMadness: "Безумие",
  enableFlankingAdvantage: "Окружение",
  autoRollNpcDice: "Автоброски противников",
  allowDeathSavesForAllies: "Спасброски союзников",
};
export function Rules({
  rules,
  update,
}: {
  rules: RealismSettings;
  update: (v: RealismSettings) => void;
}) {
  return (
    <div className="stack">
      <div className="row">
        <button onClick={() => update(defaults)}>Классический</button>
        <button
          onClick={() =>
            update({
              ...rules,
              ...Object.fromEntries(
                Object.keys(labels)
                  .slice(0, 6)
                  .map((k) => [k, true]),
              ),
            })
          }
        >
          Реализм
        </button>
      </div>
      <Field title="Повышение уровня">
        <select
          value={rules.progressionMode}
          onChange={(e) =>
            update({
              ...rules,
              progressionMode: e.target.value === "xp" ? "xp" : "milestone",
            })
          }
        >
          <option value="milestone">По вехам сюжета</option>
          <option value="xp">По опыту</option>
        </select>
      </Field>
      <div className="columns">
        {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={rules[k]}
              onChange={() => update({ ...rules, [k]: !rules[k] })}
            />
            {labels[k]}
          </label>
        ))}
      </div>
    </div>
  );
}
const providers: Record<string, string> = {
  openai: "OpenAI",
  gemini: "Gemini",
  anthropic: "Claude",
  openrouter: "OpenRouter",
  ollama: "Ollama",
  openai_compatible: "Совместимый с OpenAI",
};
export function Provider() {
  const config = useGame((s) => s.config)!,
    [value, change] = useState(config),
    [key, secret] = useState(""),
    [status, message] = useState("");
  return (
    <div className="stack">
      <p className="quote">
        {config.active
          ? "Подключение настроено. Проверьте связь перед игрой."
          : "Базовый рассказчик работает без ключа. Вы можете подключить ИИ-Мастера в любое время."}
      </p>
      <div className="columns">
        <Field title="Провайдер">
          <select
            value={value.provider}
            onChange={(e) => change({ ...value, provider: e.target.value })}
          >
            {Object.entries(providers).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </Field>
        <Field title="Модель">
          <input
            value={value.model}
            onChange={(e) => change({ ...value, model: e.target.value })}
          />
        </Field>
      </div>
      <label>
        <input
          type="checkbox"
          checked={!!value.disabled}
          onChange={(e) => change({ ...value, disabled: e.target.checked })}
        />
        Только базовый рассказчик
      </label>
      <Field title="Ключ провайдера">
        <input
          type="password"
          autoComplete="off"
          placeholder={config.last4 ? "•••• " + config.last4 : "Не задан"}
          value={key}
          onChange={(e) => secret(e.target.value)}
        />
      </Field>
      <div className="row">
        <button
          onClick={() =>
            task(async () => {
              set({
                config: await request<Config>(
                  "/settings/llm",
                  {
                    model: value.model,
                    disabled: value.disabled,
                    provider: value.provider,
                    apiKey: key || undefined,
                  },
                  "PUT",
                ),
              });
              secret("");
              message("Настройки сохранены");
            })
          }
        >
          <Check />
          Сохранить
        </button>
        <button
          onClick={() =>
            task(async () => {
              await request("/settings/llm/test", {});
              message("Есть связь");
            })
          }
        >
          <Radio />
          Проверить связь
        </button>
        <button
          onClick={() =>
            task(async () => {
              if (
                !confirm(
                  "Удалить сохранённые настройки и ключ из базы? Настройки файла .env снова вступят в силу.",
                )
              )
                return;
              const next = await request<Config>(
                "/settings/llm",
                undefined,
                "DELETE",
              );
              set({ config: next });
              change(next);
              secret("");
              message("Используются настройки сервера");
            })
          }
        >
          Сбросить настройки Мастера
        </button>
        {status}
      </div>
    </div>
  );
}
export function Settings() {
  const { theme, volume, ambientVolume, quick } = useGame();
  return (
    <Window title="Настройки">
      <div className="stack">
        <div className="columns">
          <Field title="Оформление">
            <select
              value={theme}
              onChange={(e) =>
                set({ theme: (localStorage.theme = e.target.value) })
              }
            >
              <option value="">Тема кампании</option>
              <option value="sword_coast_classic">Побережье Меча</option>
              <option value="barovia_gothic">Готика Баровии</option>
            </select>
          </Field>
          <Field title="Звуки действий">
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={volume}
              onChange={(e) =>
                set({ volume: Number((localStorage.volume = e.target.value)) })
              }
            />
          </Field>
        </div>
        <Field title="Звуки окружения">
          <input
            type="range"
            min="0"
            max="1"
            step=".02"
            value={ambientVolume}
            onChange={(e) =>
              set({
                ambientVolume: Number(
                  (localStorage.ambientVolume = e.target.value),
                ),
              })
            }
          />
        </Field>
        <label>
          <input
            type="checkbox"
            checked={quick}
            onChange={() => {
              localStorage.quick = String(!quick);
              set({ quick: !quick });
            }}
          />
          Автоматические броски проверок
        </label>
        <h3>ИИ-Мастер</h3>
        <Provider />
      </div>
    </Window>
  );
}
