import { create } from "zustand";
import type { View } from "@chronicle/ai-dm";
import type { Library, Pack, CharacterSheet } from "@chronicle/shared";
export type Module = Pick<
  Pack,
  | "id"
  | "titleRu"
  | "subtitleRu"
  | "theme"
  | "art"
  | "recommendedLevels"
  | "recommendedPartySize"
>;
type Save = {
  id: string;
  name: string;
  day: number;
  turn: number;
  moduleId: string;
  updatedAt: string;
};
export type Config = {
  provider: string;
  model: string;
  disabled?: boolean;
  active: boolean;
  last4?: string;
  hasApiKey: boolean;
};
type Store = {
  modules: Module[];
  lib?: Library;
  saves: Save[];
  config?: Config;
  view?: View;
  heroes: CharacterSheet[];
  selected: number;
  busy: boolean;
  error: string;
  modal: string;
  loading: boolean;
  theme: string;
  volume: number;
  ambientVolume: number;
  muted: boolean;
  quick: boolean;
};
export const useGame = create<Store>(() => ({
  modules: [],
  heroes: [],
  saves: [],
  busy: false,
  loading: true,
  error: "",
  selected: 0,
  modal: "",
  theme: localStorage.theme ?? "",
  volume: Number(localStorage.volume ?? 0.24),
  ambientVolume: Number(localStorage.ambientVolume ?? 0.18),
  muted: localStorage.muted === "true",
  quick: localStorage.quick === "true",
}));
export const set = useGame.setState;
export const get = useGame.getState;
export const modal = (modal = "") => set({ modal, error: "" });
export const api = "/api/v1";
export function asset(moduleId: string, file: string, campaign?: string) {
  return (
    api +
    "/assets/" +
    moduleId +
    "/" +
    file +
    (campaign ? "?campaign=" + campaign : "")
  );
}
export async function request<T>(
  url: string,
  data?: unknown,
  method = data === undefined ? "GET" : "POST",
): Promise<T> {
  const r = await fetch(api + url, {
    method,
    headers: data !== undefined ? { "Content-Type": "application/json" } : {},
    body: data !== undefined ? JSON.stringify(data) : undefined,
  });
  if (!r.ok) {
    const { error } = (await r.json()) as { error?: string };
    throw Error(error ?? "Нет ответа от сервера");
  }
  return r.json() as Promise<T>;
}
export async function task(fn: () => Promise<void>) {
  if (get().busy) return;
  set({ busy: true, error: "" });
  try {
    await fn();
  } catch (e) {
    set({
      error:
        e instanceof Error && /^[А-ЯЁ]/.test(e.message)
          ? e.message
          : "Проверьте данные и подключение к серверу.",
    });
  } finally {
    set({ busy: false });
  }
}
export const campUrl = () => "/campaigns/" + get().view!.id;
export function play(view: View) {
  set({ view, modal: "", selected: 0 });
}
export async function refresh() {
  const [saves, config] = await Promise.all([
    request<Save[]>("/campaigns"),
    request<Config>("/settings/llm"),
  ]);
  set({ saves, config });
}
export function boot() {
  return task(async () => {
    const modules = await request<Module[]>("/modules");
    set({ modules });
    const keys = [
      "classes",
      "races",
      "subclasses",
      "backgrounds",
      "feats",
      "equipment",
      "spells",
      "conditions",
      "madness_tables",
    ];
    const [entries, heroes] = await Promise.all([
      Promise.all(
        keys.map(async (k) => [k, await request("/compendium/" + k)]),
      ),
      request<CharacterSheet[]>("/modules/" + modules[0]!.id + "/pregens"),
      refresh(),
    ]);
    set({
      lib: Object.fromEntries(entries) as Library,
      heroes,
      loading: false,
    });
  });
}
export function act(url: string, body: object = {}, close = false) {
  return task(async () => {
    const { view, selected } = get();
    const data =
      ["/turn", "/roll", "/search", "/rest"].includes(url) ||
      url.startsWith("/poi/")
        ? { actorId: view!.party[selected]!.id, ...body }
        : body;
    const v = await request<View>(campUrl() + url, data);
    set({ view: v, ...(close || v.pendingRoll ? { modal: "" } : {}) });
  });
}
export const loadGame = (id: string) =>
  task(async () => play(await request<View>("/campaigns/" + id)));
export const home = () =>
  task(async () => {
    await refresh();
    set({ view: undefined, modal: "" });
  });
