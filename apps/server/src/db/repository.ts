import Database from "better-sqlite3";
import { Game, ensure } from "@chronicle/engine";
import { randomUUID } from "node:crypto";
import { schema } from "./schema";
export class Repository {
  db: Database.Database;
  constructor(file: string) {
    const db = (this.db = new Database(file));
    db.pragma("journal_mode=WAL");
    db.pragma("foreign_keys=ON");
    db.exec(schema);
  }
  get(id: string): Game {
    const row = this.db
      .prepare<[string], { state_json: string }>(
        "SELECT state_json FROM campaigns WHERE id=?",
      )
      .get(id);
    ensure(row, "Сохранение не найдено");
    return Game.parse(JSON.parse(row.state_json));
  }
  list() {
    return this.db
      .prepare(
        "SELECT id,name,current_turn AS turn,world_day AS day,module_id AS moduleId,updated_at AS updatedAt FROM campaigns ORDER BY updated_at DESC",
      )
      .all();
  }
  remove(id: string) {
    this.db.prepare("DELETE FROM campaigns WHERE id=?").run(id);
  }
  save(s: Game, prior?: Game, restore = false) {
    const db = this.db,
      now = new Date().toISOString(),
      id = s.id;
    db.transaction(() => {
      if (prior) {
        const current = this.get(s.id);
        ensure(current.turn === prior.turn, "Ход уже завершён");
        if (restore || (!prior.combat && s.combat) || s.room !== prior.room)
          this.snapshot(
            prior,
            restore ? "До отката" : s.combat ? "Перед боем" : "Перед переходом",
            true,
          );
        if (restore)
          for (const t of [
            "narrative_turns",
            "domain_events",
            "memory_summaries",
          ])
            db.prepare("DELETE FROM " + t + " WHERE campaign_id=?").run(id);
      } else
        ensure(
          !db.prepare("SELECT id FROM campaigns WHERE id=?").get(id),
          "Такое сохранение уже существует",
        );
      db.prepare(
        "INSERT INTO campaigns VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET updated_at=excluded.updated_at,rng_counter=excluded.rng_counter,current_turn=excluded.current_turn,world_day=excluded.world_day,world_minute=excluded.world_minute,state_json=excluded.state_json",
      ).run(
        id,
        s.moduleId,
        s.name,
        now,
        now,
        s.seed,
        s.counter,
        s.turn,
        1 + Math.floor(s.time / 1440),
        s.time % 1440,
        JSON.stringify(s),
        JSON.stringify(s.settings),
      );
      const sheet = db.prepare(
        "INSERT OR REPLACE INTO characters VALUES(?,?,?,?,?)",
      );
      for (const h of s.party)
        sheet.run(
          id + ":" + h.id,
          id,
          h.name,
          +h.isProtagonist,
          JSON.stringify(h),
        );
      for (const row of s.log.slice(restore ? 0 : (prior?.log.length ?? 0))) {
        if (["PLAYER", "NPC", "DM"].includes(row.kind))
          db.prepare(
            "INSERT INTO narrative_turns(campaign_id,turn_number,role,actor_name,content_ru,payload_json,created_at) VALUES(?,?,?,?,?,?,?)",
          ).run(
            id,
            row.turn,
            row.kind.toLowerCase(),
            row.actor ?? null,
            row.text,
            JSON.stringify(row),
            now,
          );
        else
          db.prepare(
            "INSERT INTO domain_events(campaign_id,turn_number,event_type,summary_ru,event_json,created_at) VALUES(?,?,?,?,?,?)",
          ).run(id, row.turn, row.kind, row.text, JSON.stringify(row), now);
      }
      if (s.memory && s.memory !== prior?.memory)
        db.prepare(
          "INSERT INTO memory_summaries(campaign_id,scope,from_turn,to_turn,summary_ru,created_at) VALUES(?,?,?,?,?,?)",
        ).run(
          id,
          "session_chunk",
          Math.max(0, s.turn - 12),
          s.turn,
          s.memory,
          now,
        );
    })();
  }
  snapshot(s: Game, label: string, auto = false) {
    const id = randomUUID();
    this.db
      .prepare("INSERT INTO save_snapshots VALUES(?,?,?,?,?,?,?)")
      .run(
        id,
        s.id,
        label,
        +auto,
        s.turn,
        JSON.stringify(s),
        new Date().toISOString(),
      );
    return id;
  }
  archive(id: string) {
    const state = this.get(id);
    const snapshots = this.db
      .prepare<
        [string],
        {
          id: string;
          label_ru: string;
          is_auto: number;
          created_at: string;
          snapshot_json: string;
        }
      >(
        "SELECT * FROM save_snapshots WHERE campaign_id=? ORDER BY created_at,id",
      )
      .all(id)
      .map((row) => {
        const snapshot = Game.parse(JSON.parse(row.snapshot_json));
        const count = snapshot.log.length;
        const shared =
          JSON.stringify(snapshot.log) ===
          JSON.stringify(state.log.slice(0, count));
        if (shared) snapshot.log = [];
        return {
          id: row.id,
          label: row.label_ru,
          auto: row.is_auto,
          created: row.created_at,
          snapshot,
          prefix: shared ? count : 0,
        };
      });
    return { version: 1, state, snapshots };
  }
  importArchive(
    state: Game,
    snapshots: ReturnType<Repository["archive"]>["snapshots"],
  ) {
    this.db.transaction(() => {
      this.save(state);
      for (const row of snapshots) {
        const { snapshot } = row;
        ensure(
          snapshot.id === state.id &&
            snapshot.moduleId === state.moduleId &&
            row.prefix <= state.log.length,
        );
        if (row.prefix) snapshot.log = state.log.slice(0, row.prefix);
        this.db
          .prepare("INSERT INTO save_snapshots VALUES(?,?,?,?,?,?,?)")
          .run(
            row.id,
            state.id,
            row.label,
            row.auto,
            snapshot.turn,
            JSON.stringify(snapshot),
            row.created,
          );
      }
    })();
  }
  snapshots(id: string) {
    return this.db
      .prepare(
        "SELECT id,label_ru AS label,turn_number AS turn,is_auto AS auto FROM save_snapshots WHERE campaign_id=? ORDER BY created_at DESC",
      )
      .all(id);
  }
  restore(prior: Game, snap: string) {
    const row = this.db
      .prepare<[string, string], { snapshot_json: string }>(
        "SELECT snapshot_json FROM save_snapshots WHERE id=? AND campaign_id=?",
      )
      .get(snap, prior.id);
    ensure(row);
    const s = Game.parse(JSON.parse(row.snapshot_json));
    s.turn = prior.turn + 1;
    this.save(s, prior, true);
    return s;
  }
}
