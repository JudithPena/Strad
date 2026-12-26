import {
  d,
  check,
  damageHero,
  log,
  ensure,
  type Plugin,
} from "@chronicle/engine";
export const plugins: Record<string, Plugin> = {
  cragmaw_flood_wave(c) {
    const count = Number(c.s.flags.floods ?? 0);
    ensure(count < 2, "Обе дамбы уже разрушены");
    c.s.flags.floods = count + 1;
    delete c.s.flags.washed_out;
    c.s.flags.cragmaw_dam_broken = true;
    for (const h of c.s.party) {
      if (
        check(c.r, h, "DEX", 10, true).outcome === "failure" &&
        check(c.r, h, "STR", 15, true).outcome === "failure"
      ) {
        damageHero(c.r, h, d(c.r, "d6"), "bludgeoning");
        c.s.flags.washed_out = true;
      }
    }
    if (c.s.flags.washed_out) {
      c.s.room = "ch_1";
      log(c, "FLOOD", "Поток выносит отряд к пещерному входу.");
    }
  },
  venomfang_retreat_check(c, id) {
    const u = c.s.combat?.combatants[id!];
    if (u && u.currentHp <= Math.floor(u.maxHp / 2)) {
      u.currentHp = 0;
      c.s.flags.venomfang_defeated = true;
      log(c, "RETREAT", "Веномфанг взмывает над башней и исчезает за лесом.");
    }
  },
  wave_echo_rolling_thunder(c) {
    log(c, "THUNDER", "Со стороны подземного озера доносится рокот прибоя.");
  },
  spell_forge_empower(c, actor) {
    const h = c.s.party.find((h) => h.id === actor)!;
    ensure(h.equipped.mainHand);
    const hours = d(c.r, "d12");
    h.moduleExtensions = {
      ...h.moduleExtensions,
      empoweredUntil: c.s.time + hours * 60,
    };
    log(c, "FORGE", "Оружие зачаровано на " + hours + " ч.");
  },
};
