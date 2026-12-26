import { useEffect, type ReactNode } from "react";
import {
  Gem,
  Shield,
  Feather,
  Skull,
  Leaf,
  Axe,
  WandSparkles,
  Flame,
  Swords,
  Castle,
  Crown,
  Star,
  X,
} from "lucide-react";
import type { CharacterSheet } from "@chronicle/shared";
import { get, modal } from "./store/gameStore";
export function Mark() {
  return (
    <svg
      width="42"
      height="46"
      viewBox="0 0 60 66"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M30 2 57 18 55 49 30 64 5 49 3 18Z M30 2 14 23 30 53 46 23Z M3 18 14 23H46L57 18M5 49 14 23M55 49 46 23M5 49 30 53 55 49M30 53V64" />
      <path d="m30 27 2 6 5 1-5 2-2 7-2-7-5-2 5-1Z" fill="currentColor" />
    </svg>
  );
}
export function Crest({ i = 0 }: { i?: number }) {
  const Icon = [
    Shield,
    Swords,
    Crown,
    Feather,
    WandSparkles,
    Axe,
    Skull,
    Leaf,
    Flame,
    Castle,
    Gem,
    Star,
  ][i % 12]!;
  return (
    <span
      className="crest"
      style={{
        background:
          "radial-gradient(ellipse at top," +
          ["#765538", "#37596d", "#5c435e", "#3b6053", "#565780", "#7e3f35"][
            i % 6
          ] +
          ",#171a20)",
      }}
    >
      <Icon size={25} />
    </span>
  );
}
export const badge = (h: CharacterSheet) =>
  Number(
    h.moduleExtensions?.portrait ??
      Math.max(
        0,
        get().heroes.findIndex((v) => v.id === h.id),
      ),
  );
export const entry = (
  k: "classes" | "races" | "backgrounds" | "subclasses" | "feats",
  id?: string,
) => get().lib?.[k].find((t) => t.id === id)?.nameRu ?? "";
export const detail = (h: CharacterSheet) =>
  entry("races", h.raceId) +
  " · " +
  h.classes.map((c) => entry("classes", c.classId) + " " + c.level).join(", ");
export function Window({
  title,
  children,
  onClose = () => modal(),
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose?: () => void;
  wide?: boolean;
}) {
  useEffect(() => {
    function close(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
  return (
    <div
      className="shade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className={"window " + (wide ? "wide" : "")}
        role="dialog"
        aria-label={title}
      >
        <header className="row">
          <h2>{title}</h2>
          <button
            className="icon ml-auto"
            onClick={onClose}
            aria-label="Закрыть"
          >
            <X />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
export function Tabs({
  labels,
  active,
  select,
}: {
  labels: string[];
  active: number;
  select: (n: number) => void;
}) {
  return (
    <div className="tabs row">
      {labels.map((s, i) => (
        <button
          key={s}
          onClick={() => select(i)}
          className={i === active ? "on" : ""}
        >
          {s}
        </button>
      ))}
    </div>
  );
}
export function Field({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      {title}
      {children}
    </label>
  );
}
