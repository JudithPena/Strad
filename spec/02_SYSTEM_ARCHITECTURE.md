# Глава 2. Системная архитектура и технический стек

## 2.1. Архитектурный стиль и технологический стек

Проект строится как **единый TypeScript-монорепозиторий** (npm workspaces или pnpm workspaces, рекомендация — `npm workspaces` на Node.js 22 LTS для максимальной простоты запуска без глобальных зависимостей).

| Слой | Технология | Назначение |
|---|---|---|
| **Язык** | TypeScript 5.6+ (`strict: true`) | Единая строгая типизация во всех пакетах |
| **Валидация** | Zod 3.x | Валидация JSON-баз, ответов LLM, API-запросов и сохранений |
| **Фронтенд** | React 19 + Vite 6 + Tailwind CSS 4 + Zustand | UI, листы персонажей, чат/журнал, настройки, состояние клиента |
| **2D-рендерер карт** | HTML5 Canvas 2D или PixiJS 8 (обёрнутый в `MapViewport`) | Плавный pan/zoom, слои карты, сетка 5×5 фт., Туман войны, LoS, свет, токены, шаблоны AoE |
| **Аудио** | Web Audio API (встроенный синтезатор + опциональные `.ogg`/`.mp3`) | Звуки кубиков, клинков, магии, процедурный/файловый эмбиент |
| **Бэкенд** | Node.js 22 + Fastify 5 | REST + SSE (стриминг текста ИИ-Мастера), безопасный LLM-прокси, раздача ассетов модуля |
| **База данных** | SQLite (`better-sqlite3` + Drizzle ORM или чистый SQL-слой) | Надёжное локальное хранение кампаний, снимков состояния, журнала событий, истории чата и кэша RAG |
| **Тестирование** | Vitest + Playwright (опционально для E2E) | Юнит-тесты ядра правил 5e, golden-тесты компилятора, мок-тесты ИИ-Мастера |
| **Запуск** | Одна команда `npm run dev` (concurrently server + web) | Локальная работа на `http://localhost:5173` с API-прокси на `http://localhost:3001` |

---

## 2.2. Структура монорепозитория

```text
chronicle5e/
├── package.json                     # Root workspaces + скрипты: compile:data, dev, build, test, typecheck
├── tsconfig.base.json               # Общие строгие настройки TS
├── .env.example                     # Шаблон ключей LLM (OPENAI_API_KEY, GEMINI_API_KEY, ANTHROPIC_API_KEY, OLLAMA_BASE_URL)
├── sources/                         # Скопировано из этого архива (PHB, DMG, MM, module_lmop/)
├── data/
│   └── core/                        # Сгенерировано packages/compiler (НЕ править вручную!):
│       ├── races.json
│       ├── classes.json
│       ├── subclasses.json
│       ├── backgrounds.json
│       ├── feats.json
│       ├── equipment.json
│       ├── spells.json
│       ├── conditions.json
│       ├── monsters_mm.json
│       ├── magic_items_dmg.json
│       └── madness_tables.json
├── modules/
│   └── lmop/                        # Готовый CampaignPack Фанделвера:
│       ├── manifest.json            # Метаданные, тема, стартовая дата, ссылки на файлы
│       ├── assets/                  # Скопированные/оптимизированные 7 карт + 23 иллюстрации из sources/module_lmop/
│       ├── pregenerated_party.json  # 5 предсозданных героев Фанделвера
│       ├── regional_map.json        # Калибровка карты Побережья Меча + пины + патчи спойлеров
│       ├── battlemaps.json          # Калибровка 6 локационных карт (5 фт. и 10 фт. для Пещеры Морского Эха)
│       ├── rooms_and_doors.json     # Все комнаты, двери, тайные ходы, ловушки, POI
│       ├── npcs_and_factions.json   # Все ключевые NPC, их диалоговые темы и 5 фракций
│       ├── quests.json              # Все основные и побочные квесты с этапами и флагами
│       ├── encounters.json          # Все боевые и переговорные энкаунтеры
│       ├── monsters_lmop.json       # 27 существ Приложения Б (свёрстанные с MM)
│       ├── items_lmop.json          # 13 магических предметов Приложения А + квестовые предметы
│       └── lore_chunks.json         # Проиндексированные чанки текста с spoilerGateFlags для RAG
├── packages/
│   ├── shared/                      # Типы (из schemas/*.types.ts) + Zod-схемы + утилиты локализации
│   ├── compiler/                    # CLI-компилятор sources/ → data/core/ и modules/lmop/ + валидатор ссылок
│   ├── engine/                      # ЧИСТОЕ ДЕТИРМИНИРОВАННОЕ ЯДРО D&D 5e (без сети, без FS, без Math.random!)
│   │   ├── src/
│   │   │   ├── rng/                 # SeededRng + DiceParser (поддержка "2к6+3" и "2d6+3")
│   │   │   ├── rules/               # Проверки, спасброски, преимущества, урон, отдых, смерть, нагрузка
│   │   │   ├── character/           # Генератор/валидатор листа, расчёт КД/HP/БМ/слотов, левелап, мультикласс
│   │   │   ├── spells/              # Движок заклинаний 0–5 круга, концентрация, ритуалы, масштабирование
│   │   │   ├── conditions/          # Обработчик 15 состояний + 6 степеней Истощения + Безумие
│   │   │   ├── spatial/             # Сетка 5×5, A* pathfinding, LoS raycast, Туман войны, свет, AoE-геометрия
│   │   │   ├── combat/              # Машина состояний боя, инициатива, реакции, детерминированный тактический ИИ
│   │   │   ├── campaign/            # Состояние мира, квесты, флаги, часы, фракции, хуки расширений
│   │   │   └── validator/           # MutationValidator: валидация ProposedEngineToolCall от ИИ-Мастера
│   └── ai-dm/                       # Слой работы с LLM
│       ├── src/
│       │   ├── providers/           # OpenAI, Anthropic, Gemini, OpenRouter, Ollama адаптеры
│       │   ├── context/             # Anti-Spoiler ContextAssembler + локальный BM25/TF-IDF RAG по lore_chunks
│       │   ├── prompts/             # Системные шаблоны промптов, JSON-схемы вывода, форматирование ходов
│       │   ├── memory/              # Иерархическая суммаризация (rolling campaign & session summaries)
│       │   └── orchestrator.ts      # Двухфазный цикл (запрос → бросок кубиков игрока → доописание)
├── apps/
│   ├── server/                      # Fastify API + SQLite + управление кампаниями + LLM-прокси + статика ассетов
│   └── web/                         # React + Vite SPA: главный экран, конструктор, карта/бой, лоток кубиков, журнал
└── storage/                         # Локальная папка runtime (в .gitignore): chronicle5e.db + автобэкапы
```

---

## 2.3. Поток данных и авторитет состояния

**Единый источник истины во время игры — серверный `CampaignState` (в памяти + транзакционно в SQLite).**

```text
[React UI / Canvas]
       │  HTTP POST /api/campaigns/:id/actions (или /combat/intent, /dice/resolve)
       ▼
[Fastify Server]
       ├──► Чисто механическое действие? ──► [packages/engine] ──► Новое состояние + EventLog
       │                                                                    │
       └──► Свободное/ролевое действие?  ──► [ContextAssembler]             │
                                                   │                        │
                                           [LLM Provider Adapter]           │
                                                   │ (Structured JSON)      │
                                           [MutationValidator]              │
                                             ├── Нужен бросок игрока? ──► Отправить pendingRoll в UI
                                             └── Безопасная мутация   ──► [packages/engine] ──► EventLog
                                                                                                   │
                                                                             SQLite Transaction ◄──┘
                                                                                     │
                                                   JSON Patch / Full State + SSE ◄───┘
                                                                 │
                                                          [Zustand Store]
                                                                 │
                                                   Перерисовка UI + Canvas + Audio
```

### Принцип Event Sourcing Lite (Журнал событий + Снимки)
Вместо хранения только «последнего JSON-блоба», каждое изменение состояния генерирует упорядоченные **доменные события** (`DomainEvent`):
- `DICE_ROLLED`, `ABILITY_CHECK_RESOLVED`, `DAMAGE_APPLIED`, `HEALING_APPLIED`, `CONDITION_ADDED`, `CONDITION_REMOVED`, `SPELL_CAST`, `CONCENTRATION_BROKEN`, `ROOM_ENTERED`, `SECRET_REVEALED`, `QUEST_UPDATED`, `ITEM_TRANSFERRED`, `COMBAT_STARTED`, `COMBAT_ENDED`, `TIME_ADVANCED`, `REST_COMPLETED`, `LEVEL_UP_APPLIED`.

Зачем это критически важно:
1. **Прозрачность для игрока:** боевой/системный лог строится прямо из `DomainEvent` с кликабельными подсказками формул.
2. **Откат хода (Undo / Load Checkpoint):** перед каждым боем и в начале каждой новой сцены пишется автоматический чекпоинт — игрок может откатить случайный мисклик или загрузить автосохранение перед сложным боем.
3. **100% отлаживаемость:** при любом баге можно выгрузить `save.json` (включая `rngSeed` и `rngCounter`) и детерминированно воспроизвести ситуацию.

---

## 2.4. Схема базы данных SQLite (`apps/server`)

Файл БД по умолчанию: `storage/chronicle5e.db` (режим `WAL` для быстрой и безопасной записи).

```sql
-- 1. Метаданные кампании и актуальный снимок состояния
CREATE TABLE campaigns (
  id                TEXT PRIMARY KEY,
  module_id         TEXT NOT NULL,          -- 'lmop' | 'curse_of_strahd'
  name              TEXT NOT NULL,
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL,
  rng_seed          INTEGER NOT NULL,
  rng_counter       INTEGER NOT NULL,
  current_turn      INTEGER NOT NULL DEFAULT 0,
  world_day         INTEGER NOT NULL DEFAULT 1,
  world_minute      INTEGER NOT NULL DEFAULT 480, -- 08:00 утра
  state_json        TEXT NOT NULL,          -- Сериализованный CampaignRuntimeState
  realism_json      TEXT NOT NULL           -- Сериализованный RealismSettings
);

-- 2. Персонажи партии (дублируются для быстрого индексирования и экспорта отдельно)
CREATE TABLE characters (
  id                TEXT PRIMARY KEY,
  campaign_id       TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  name              TEXT NOT NULL,
  is_protagonist    INTEGER NOT NULL DEFAULT 0,
  sheet_json        TEXT NOT NULL
);

-- 3. Хроника ходов (чат/нарратив ИИ-Мастера и реплики NPC)
CREATE TABLE narrative_turns (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id       TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  turn_number       INTEGER NOT NULL,
  role              TEXT NOT NULL,          -- 'player' | 'dm' | 'npc' | 'companion' | 'system'
  actor_name        TEXT,
  content_ru        TEXT NOT NULL,
  payload_json      TEXT,                   -- dialogueLines, suggestedActions, diceRolls
  created_at        TEXT NOT NULL
);

-- 4. Журнал механических событий (Event Log)
CREATE TABLE domain_events (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id       TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  turn_number       INTEGER NOT NULL,
  event_type        TEXT NOT NULL,
  summary_ru        TEXT NOT NULL,
  event_json        TEXT NOT NULL,
  created_at        TEXT NOT NULL
);

-- 5. Иерархическая память для ИИ-Мастера (чтобы не переполнять контекст)
CREATE TABLE memory_summaries (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id       TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  scope             TEXT NOT NULL,          -- 'session_chunk' | 'chapter' | 'campaign_rolling'
  from_turn         INTEGER NOT NULL,
  to_turn           INTEGER NOT NULL,
  summary_ru        TEXT NOT NULL,
  created_at        TEXT NOT NULL
);

-- 6. Снимки-чекпоинты (ручные сохранения и автосохранения перед боем)
CREATE TABLE save_snapshots (
  id                TEXT PRIMARY KEY,
  campaign_id       TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  label_ru          TEXT NOT NULL,
  is_auto           INTEGER NOT NULL DEFAULT 1,
  turn_number       INTEGER NOT NULL,
  snapshot_json     TEXT NOT NULL,
  created_at        TEXT NOT NULL
);

-- 7. Локальные настройки приложения и конфигурация провайдеров (без утечки в экспорт)
CREATE TABLE app_settings (
  key               TEXT PRIMARY KEY,
  value_json        TEXT NOT NULL,
  updated_at        TEXT NOT NULL
);
```

---

## 2.5. Контракт REST & SSE API (`apps/server`)

Все маршруты живут под префиксом `/api/v1`:

| Метод | Путь | Назначение |
|---|---|---|
| `GET` | `/health` | Проверка сервера, версии ядра, загруженных баз `data/core` и модулей |
| `GET` | `/compendium/:category` | Справочники PHB/DMG/MM (расы, классы, заклинания, предметы, монстры) |
| `GET` | `/modules` | Список доступных `CampaignPack` (`lmop` и будущие) |
| `GET` | `/modules/:moduleId/pregens` | Предсозданные герои модуля |
| `GET` | `/assets/:moduleId/:filename` | Раздача официальных карт и иллюстраций из `modules/:moduleId/assets/` |
| `GET` | `/campaigns` | Список сохранённых кампаний |
| `POST` | `/campaigns` | Создание новой кампании (модуль, партия, настройки реализма, seed) |
| `GET` | `/campaigns/:id` | Полное состояние кампании + отфильтрованные данные текущей локации (без спойлеров!) |
| `DELETE` | `/campaigns/:id` | Удаление кампании |
| `POST` | `/campaigns/:id/turn` | Свободный ход/действие игрока вне боя (может вернуть `pendingRoll` или итоговый ход + SSE-стрим) |
| `POST` | `/campaigns/:id/roll` | Подтверждение интерактивного броска кубиков игрока (с опцией `spendInspiration: boolean`) |
| `POST` | `/campaigns/:id/travel` | Переход по региональной карте (время, погода, проверка случайной встречи) |
| `POST` | `/campaigns/:id/room/:roomId/enter` | Переход в открытую комнату локации |
| `POST` | `/campaigns/:id/poi/:poiId/interact` | Быстрое взаимодействие с точкой интереса (сундук, лавка, дверь, ловушка) |
| `POST` | `/campaigns/:id/rest` | Короткий или длинный отдых (трата Костей Хитов, восстановление слотов, настройка) |
| `POST` | `/campaigns/:id/combat/intent` | Отправка `CombatActionIntent` (движение, атака, заклинание, предмет, импровизация, конец хода) |
| `POST` | `/campaigns/:id/combat/reaction` | Ответ игрока на окно реакции (`accept` / `decline`) |
| `POST` | `/campaigns/:id/characters/:charId/level-up` | Применение повышения уровня (класс, HP, умения, заклинания, черта/ASI) |
| `POST` | `/campaigns/:id/characters/:charId/inventory` | Экипировка, снятие, передача предметов между героями, торговля |
| `POST` | `/campaigns/:id/snapshots` | Создание ручного сохранения |
| `POST` | `/campaigns/:id/snapshots/:snapId/restore` | Откат к чекпоинту |
| `GET` | `/campaigns/:id/export` | Экспорт всей кампании в один `.json` файл (СТРОГО без API-ключей!) |
| `POST` | `/campaigns/import` | Импорт сохранённой кампании из `.json` |
| `GET` / `PUT` | `/settings/llm` | Получение (с замаскированным ключом `sk-...****`) и обновление настроек LLM |
| `POST` | `/settings/llm/test` | Тестовый пинг выбранного провайдера и проверка поддержки Structured JSON |

---

## 2.6. Конфигурация, безопасность и запуск

1. **Приоритет конфигурации LLM:**
   - Сначала читается локальный конфиг в `app_settings` (если пользователь ввёл ключ через UI настроек в браузере), иначе — переменные окружения `.env`:
     ```env
     PORT=3001
     LLM_PROVIDER=openai           # openai | anthropic | gemini | openrouter | ollama | openai_compatible
     LLM_MODEL=gpt-4.1-mini
     OPENAI_API_KEY=
     ANTHROPIC_API_KEY=
     GEMINI_API_KEY=
     OPENROUTER_API_KEY=
     OLLAMA_BASE_URL=http://localhost:11434/v1
     ```
2. **Анти-утечка секретов:** `GET /api/v1/settings/llm` НИКОГДА не возвращает сырой ключ обратно в браузер — только флаг `hasApiKey: boolean` и последние 4 символа.
3. **Защита от спойлеров на уровне API:** эндпоинт `GET /api/v1/campaigns/:id` возвращает фронтенду **только санитизированную проекцию локации** (`PlayerViewProjection`): неоткрытые секретные двери, ненайденные ловушки, `dmNotesRu` и неоткрытые комнаты НЕ отправляются в браузер (чтобы игрок случайно не увидел их даже в DevTools).
4. **Офлайн-устойчивость (Degraded Mode):** если LLM-провайдер временно недоступен или ключ ещё не задан, игра **не падает**:
   - Работают конструктор персонажей, карты, локации, магазины, инвентарь, кубики и **весь тактический бой на 2D-сетке** (он полностью детерминирован).
   - Вместо живого ИИ-Мастера отображается режим «Базовый рассказчик» (выводит готовые `boxedTextRu` из модуля и стандартные системные отчёты проверок), пока игрок не подключит API-ключ или Ollama.
