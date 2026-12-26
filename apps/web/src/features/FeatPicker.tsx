import {
  type FeatOptions,
  featAbilities,
  featCasters,
  featLanguages,
  featSpellChoices,
} from "@chronicle/engine";
import { skills, abilities, type AbilityKey } from "@chronicle/shared";
import { useGame } from "../store/gameStore";
import { Field } from "../ui";

export function FeatPicker({
  id,
  options,
  update,
}: {
  id: string;
  options: FeatOptions;
  update: (change: FeatOptions) => void;
}) {
  const lib = useGame((s) => s.lib)!;
  const stats = featAbilities[id],
    chosen = options.featSelections ?? [],
    cls = options.featClassId ?? "wizard";
  const arcane = ["feat_26", "feat_33", "feat_35"].includes(id);
  const entries = arcane
    ? featSpellChoices(lib, id, cls).map((s) => ({
        id: s.id,
        nameRu: s.nameRu + " · " + (s.level || "заговор"),
      }))
    : id === "feat_30"
      ? Object.entries(skills).map(([id, nameRu]) => ({ id, nameRu }))
      : id === "feat_42"
        ? featLanguages.map((id) => ({ id, nameRu: id }))
        : id === "feat_22"
          ? lib.equipment.filter((t) => t.weaponData)
          : [];
  const count = (
    {
      feat_26: 1,
      feat_33: 3,
      feat_35: 2,
      feat_30: 3,
      feat_42: 3,
      feat_22: 4,
    } as Record<string, number>
  )[id];
  return (
    <>
      <details>
        <summary>Описание черты</summary>
        <p className="prose">
          {lib.feats.find((t) => t.id === id)?.descriptionRu}
        </p>
      </details>
      {stats && (
        <Field title="Бонус черты · +1">
          <select
            value={options.featAbility ?? stats[0]}
            onChange={(e) =>
              update({ featAbility: e.target.value as AbilityKey })
            }
          >
            {stats.map((k) => (
              <option key={k} value={k}>
                {abilities[k]}
              </option>
            ))}
          </select>
        </Field>
      )}
      {arcane && (
        <Field title="Магия класса">
          <select
            value={cls}
            onChange={(e) =>
              update({ featClassId: e.target.value, featSelections: [] })
            }
          >
            {lib.classes
              .filter((c) => featCasters.includes(c.id))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nameRu}
                </option>
              ))}
          </select>
        </Field>
      )}
      {count && (
        <>
          <p>
            {id === "feat_33"
              ? "Два заговора и одно заклинание первого круга"
              : "Выбор черты"}{" "}
            · {chosen.length} / {count}
          </p>
          <div className="choices">
            {entries.map((t) => (
              <label key={t.id}>
                <input
                  type="checkbox"
                  disabled={chosen.length >= count && !chosen.includes(t.id)}
                  checked={chosen.includes(t.id)}
                  onChange={() =>
                    update({
                      featSelections: chosen.includes(t.id)
                        ? chosen.filter((k) => k !== t.id)
                        : [...chosen, t.id],
                    })
                  }
                />
                {t.nameRu}
              </label>
            ))}
          </div>
        </>
      )}
    </>
  );
}
