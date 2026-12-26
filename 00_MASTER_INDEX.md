# 00. Мастер-индекс книги-ТЗ: Интерактивная браузерная RPG по D&D 5e

> **Кодовое название платформы:** `Chronicle5e` (Модульный браузерный движок D&D 5e с ИИ-Мастером)  
> **Первая кампания (Release 1.0):** «Затерянные рудники Фанделвера» (*Lost Mine of Phandelver*, уровни 1–5)  
> **Целевая вторая кампания (Release 2.0, заложена в архитектуре):** «Проклятие Страда» (*Curse of Strahd*, уровни 1–10)  
> **Редакция правил:** D&D 5e (2014) строго по исходникам `sources/`  
> **Стек:** TypeScript Monorepo (`packages/shared`, `packages/engine`, `packages/compiler`, `packages/ai-dm`, `apps/server` Node/Fastify/SQLite, `apps/web` React/Vite/Tailwind/Canvas-PixiJS)

---

## Оглавление книги-спецификации

| № | Файл | О чём глава | Ключевые зависимости |
|---|---|---|---|
| **00** | [START_HERE.md](START_HERE.md) / [AGENTS.md](AGENTS.md) | Точка входа и нерушимые инженерные инварианты | Читать первыми |
| **01** | [spec/01_CONCEPT_AND_GAMEPLAY_LOOP.md](spec/01_CONCEPT_AND_GAMEPLAY_LOOP.md) | Видение продукта, три игровых цикла (Регион → Локация → Бой), управление партией 1–4 героев, 5 предсозданных героев Фанделвера | — |
| **02** | [spec/02_SYSTEM_ARCHITECTURE.md](spec/02_SYSTEM_ARCHITECTURE.md) | Структура монорепозитория, границы пакетов, Event Log / реплей, схема БД SQLite, REST/SSE API, экспорт/импорт сохранений, безопасность ключей | `schemas/*`, Глава 1 |
| **03** | [spec/03_DND5E_RULES_ENGINE.md](spec/03_DND5E_RULES_ENGINE.md) | Детерминированный PRNG, парсер кубиков (`к`/`d`), характеристики, навыки, проверки, состязания, спасброски, урон/сопротивления, отдых, смерть, «Режим реализма DMG» | `schemas/core-dnd5e.types.ts` |
| **04** | [spec/04_CHARACTER_CREATION_AND_PROGRESSION.md](spec/04_CHARACTER_CREATION_AND_PROGRESSION.md) | Пошаговый мастер создания персонажа (9 рас, 12 классов, все подклассы PHB, предыстории, черты, мультиклассирование), таблицы развития 1–10 ур., Milestone/XP, 5 прегенов LMoP | Глава 3, PHB |
| **05** | [spec/05_SPELLS_CONDITIONS_ITEMS_AND_BESTIARY.md](spec/05_SPELLS_CONDITIONS_ITEMS_AND_BESTIARY.md) | Магия 0–5 круга (ячейки, Магия Договора, ритуалы, концентрация, гибридные нарративные чары), все 15 состояний + 6 степеней Истощения, инвентарь, настройка, 13 маг. предметов LMoP и Бестиарий | Главы 3–4, PHB/DMG/MM |
| **06** | [spec/06_MAPS_AND_TACTICAL_COMBAT.md](spec/06_MAPS_AND_TACTICAL_COMBAT.md) | Трёхуровневые карты, точные размеры и калибровка всех 7 карт LMoP (включая `1 клетка = 10 фт.` Пещеры Морского Эха), маски спойлеров, Туман войны и LoS, экономика действий, AoE, реакции, детерминированный тактический ИИ врагов | `schemas/combat-and-maps.types.ts`, Главы 3, 5 |
| **07** | [spec/07_AI_DM_ARCHITECTURE_AND_PROTOCOLS.md](spec/07_AI_DM_ARCHITECTURE_AND_PROTOCOLS.md) | Мультипровайдерный адаптер LLM (OpenAI, Gemini, Claude, OpenRouter, Ollama), контракт Tool Calling / Structured JSON, `MutationValidator`, анти-спойлер `ContextAssembler` + RAG, иерархическая память, системные промпты | `schemas/ai-dm-protocol.types.ts`, Главы 2, 6 |
| **08** | [spec/08_CAMPAIGN_PACK_FRAMEWORK.md](spec/08_CAMPAIGN_PACK_FRAMEWORK.md) | Модульный каркас `CampaignPack`: структура пакета кампании, граф квестов, флаги мира, фракции, магазины, 6 зарезервированных точек расширения под будущие кампании | `schemas/campaign-pack.types.ts`, Глава 2 |
| **09** | [spec/09_LMOP_CAMPAIGN_SPECIFICATION.md](spec/09_LMOP_CAMPAIGN_SPECIFICATION.md) | Полный разбор «Затерянных рудников Фанделвера»: все 4 главы, все комнаты и ловушки, 7 карт, таблица всех ключевых NPC и 5 фракций, все квесты и ветки, 27 существ, 13 маг. предметов, особые скриптовые сцены (дамба в Убежище, Веномфанг, Кузница Заклинаний) | Глава 8, `sources/module_lmop/` |
| **10** | [spec/10_SOURCE_DATA_COMPILER_PIPELINE.md](spec/10_SOURCE_DATA_COMPILER_PIPELINE.md) | Компилятор исходников `sources/` → JSON: разбор PHB/DMG/MM, обход аномалии заголовков PHB (классы внутри Главы 2), дефрагментатор PDF-артефактов LMoP (разорванная капитель), перекрёстная сверка и Zod-валидация | `sources/*`, Главы 3–5, 9 |
| **11** | [spec/11_UI_UX_AND_AUDIO_SPECIFICATION.md](spec/11_UI_UX_AND_AUDIO_SPECIFICATION.md) | Дизайн-система Dark Fantasy, токены тем (`sword_coast_classic` / `barovia_gothic`), ASCII-вайрфреймы всех экранов, интерактивный лоток кубиков, Canvas/PixiJS-рендерер, WebAudio SFX/эмбиент, интерфейсы плагинов TTS и ИИ-арта | Главы 1, 6, 7 |
| **12** | [spec/12_TESTING_AND_VERIFICATION_MATRIX.md](spec/12_TESTING_AND_VERIFICATION_MATRIX.md) | Матрица тестирования: юнит-тесты математики 5e, симуляции боёв, golden-тесты компилятора книг, контракт-тесты ИИ-Мастера на моках, сценарные E2E-тесты прохождения LMoP | Все главы |
| **13** | [spec/13_BUILD_PLAN_FOR_CODEX.md](spec/13_BUILD_PLAN_FOR_CODEX.md) | Пошаговый инженерный план сборки (Фазы 0–8) с деревом файлов, командами запуска и критериями приёмки каждой фазы | Все главы |
| **14** | [spec/14_APPENDIX_CURSE_OF_STRAHD_PORTING.md](spec/14_APPENDIX_CURSE_OF_STRAHD_PORTING.md) | Приложение: исчерпывающий гайд по подключению «Проклятия Страда» (1–10 ур.) поверх готового движка (Тарокка, ИИ-режиссёр Страда, Дом Смерти, часы Валлаки, Тёмные дары, искажения магии, тема Баровии) | Глава 8, Глава 11 |

---

## Контракты TypeScript (`schemas/`)

- [schemas/core-dnd5e.types.ts](schemas/core-dnd5e.types.ts) — базовые типы правил D&D 5e, лист персонажа, заклинания, предметы, монстры, кубики, настройки реализма.
- [schemas/combat-and-maps.types.ts](schemas/combat-and-maps.types.ts) — 3-уровневая картография, калибровка сеток, двери, ловушки, туман войны, боевой автомат и намерения действий.
- [schemas/ai-dm-protocol.types.ts](schemas/ai-dm-protocol.types.ts) — мультипровайдер LLM, анти-спойлер `AiDmContextPacket`, `ProposedEngineToolCall`, `AiDmTurnResponse`, валидатор мутаций.
- [schemas/campaign-pack.types.ts](schemas/campaign-pack.types.ts) — `CampaignPackManifest`, фракции, NPC, квесты, энкаунтеры, RAG-чанки и хуки расширения под будущие кампании.

---

## Исходные книги (`sources/`)

| Файл / директория | Размер | Роль в компиляции |
|---|---|---|
| `sources/Player_s Handbook — Книга Игрока (Markdown).md` | 2.3 МБ (17 528 строк) | Расы, 12 классов, подклассы, предыстории, черты, снаряжение, все заклинания 0–5 круга, 15 состояний |
| `sources/Dungeon Master_s Guide — Руководство Мастера (Markdown).md` | 2.0 МБ (18 005 строк) | Магические предметы (Гл. 7), расчёт сложности/отравлений/ловушек/погони (Гл. 8), таблицы Безумия (строки 12917–13030) |
| `sources/Monster Manual — Бестиарий (Markdown).md` | 2.2 МБ (19 970 строк) | Полная база чистых статблоков монстров (для LMoP, случайных встреч, призыва, будущего «Страда») |
| `sources/module_lmop/` | 39 файлов (12.4 МБ) | 9 Markdown-файлов (Введение, Главы 1–4, Приложения А–В, README) + 7 официальных карт + 23 иллюстрации |

---

## Словарь ключевых терминов (RU ↔ EN)

Чтобы интерфейс, ИИ-Мастер и база данных говорили на одном языке, проект опирается на официальный глоссарий из `module_lmop/...-prilozhenie-v-anglo-russkiy-slovar.md` и PHB:

- **КД** — Класс Доспеха (*Armor Class, AC*)
- **Сл** — Сложность (*Difficulty Class, DC*)
- **БМ** — Бонус мастерства (*Proficiency Bonus, PB*)
- **Преимущество / Помеха** — *Advantage / Disadvantage* (в LMoP также встречается «Превосходство» — в UI нормализуем к «Преимущество» по PHB)
- **Кость Хитов** — *Hit Die* (`к6`, `к8`, `к10`, `к12`)
- **Провоцированная атака** — *Opportunity Attack*
- **Засада / Отход / Рывок / Уклонение / Помощь / Поиск / Подготовка** — базовые боевые действия
- **ПМ** — Персонаж Мастера (*NPC*)
- **Каменные Пасти** — *Cragmaw* (Убежище Каменных Пастей, Замок Каменной Пасти)
- **Красноклеймённые** — *Redbrands*
- **Громодеревье** — *Thundertree* (дракон Веномфанг)
- **Пещера Морского Эха** — *Wave Echo Cave*
- **Медвежатник** — *Bugbear*, **Кустик / Ветвистая зараза** — *Twig Blight*, **Совомед** — *Owlbear*, **Кровопийца** — *Stirge*
