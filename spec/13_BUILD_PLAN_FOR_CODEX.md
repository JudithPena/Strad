# Глава 13. Пошаговый план сборки для Кодекса Астры 6.3 (`BUILD_PLAN`)

Разработка ведётся строго последовательно по **9 фазам (Фазы 0–8)**. Каждая фаза имеет фиксированный объём, перечень файлов и **обязательные ворота приёмки (Gate)** — переход к следующей фазе без зелёного Gate запрещён.

---

## Фаза 0. Инициализация монорепозитория и контрактов (`packages/shared`)
**Цель:** создать чистый, строго типизированный каркас проекта.

**Создаваемые файлы и действия:**
1. Корневой `package.json` с `workspaces: ["packages/*", "apps/*"]` и скриптами: `compile:data`, `dev`, `build`, `test`, `typecheck`, `lint`.
2. `tsconfig.base.json` (`"strict": true`, `"noUncheckedIndexedAccess": true`, `"moduleResolution": "bundler"`), `.env.example`, `.gitignore` (исключить `.env`, `storage/`, `node_modules/`, `dist/`).
3. `packages/shared/`: скопировать 4 контрактных файла из `schemas/*.types.ts` в `packages/shared/src/types/`, написать зеркальные **Zod-схемы** в `packages/shared/src/zod/` и русские словари локализации терминов/навыков/состояний (`i18n-ru.ts`).
4. Скопировать исходную папку `sources/` в корень репозитория (если сборка идёт в новой директории).

**Gate Фазы 0:**
- `npm install` завершён без ошибок.
- `npm run typecheck` — 0 ошибок.

---

## Фаза 1. Компилятор исходных книг и ассетов (`packages/compiler`)
**Цель:** превратить 4 исходника из `sources/` в чистые, валидированные JSON-базы `data/core/` и `modules/lmop/`.

**Создаваемые файлы и действия:**
1. `packages/compiler/src/parsers/phbParser.ts` — 9 рас, 12 классов (с учётом аномалии Главы 2/3!), подклассы, предыстории, черты, оружие/доспехи/снаряжение, все заклинания 0–9 круга (`level <= 5` помечены активными), 15 состояний + Истощение.
2. `packages/compiler/src/parsers/mmParser.ts` — парсинг `Monster Manual — Бестиарий (Markdown).md` → `data/core/monsters_mm.json`.
3. `packages/compiler/src/parsers/dmgParser.ts` — таблицы Безумия (стр. 12917–13030) + магические предметы → `data/core/madness_tables.json`, `magic_items_dmg.json`.
4. `packages/compiler/src/parsers/lmopNormalizer.ts` — дефрагментатор PDF-капители и `ё`-артефактов для `sources/module_lmop/*.md`.
5. `packages/compiler/src/parsers/lmopPackBuilder.ts` + кураторские метаданные (`overrides/`):
   - копирование всех 30 `.jpg` в `modules/lmop/assets/`;
   - генерация `manifest.json`, `pregenerated_party.json` (5 героев из Главы 4.4), `regional_map.json`, `battlemaps.json` (все 7 карт с калибровкой и `spoilerOverlays`, `subGridMultiplier: 2` для Пещеры Морского Эха!), `rooms_and_doors.json` (все комнаты всех 4 глав), `npcs_and_factions.json`, `quests.json`, `encounters.json`, `monsters_lmop.json` (27 существ), `items_lmop.json` (13 маг. предметов), `lore_chunks.json` (с `spoilerGateFlags`).
6. `packages/compiler/src/validateAll.ts` — полная Zod-валидация и проверка 0 битых ссылок.

**Gate Фазы 1:**
- `npm run compile:data` проходит с кодом 0 и выводит отчёт счётчиков (9 рас, 12 классов, ≥350 заклинаний, ≥300 монстров MM, 27 монстров LMoP, 13 маг. предметов LMoP, 7 карт, 5 прегенов, 11 квестов, 0 битых ссылок).
- Все тесты `packages/compiler/tests/` зелёные.

---

## Фаза 2. Детерминированное ядро правил D&D 5e (`packages/engine` — часть 1: правила, герои, магия)
**Цель:** полностью протестированная, 100% детерминированная математика D&D 5e.

**Создаваемые файлы:**
1. `rng/seededRng.ts`, `rng/diceParser.ts` (RU `к` и EN `d`).
2. `rules/abilitiesAndChecks.ts`, `rules/combatMath.ts`, `rules/damagePipeline.ts`, `rules/deathSaves.ts`, `rules/restSystem.ts`, `rules/realismRules.ts`.
3. `conditions/conditionEngine.ts` (15 состояний + Истощение 0–6 + Безумие DMG).
4. `character/sheetCalculator.ts`, `character/characterBuilder.ts`, `character/levelUp.ts` (включая мультиклассирование, черты, ASI, Milestone/XP).
5. `spells/spellExecutor.ts` + `spells/specialSpellHandlers.ts` (слоты, Магия Договора, ритуалы, концентрация, upcasting, правило бонусного заклинания, свитки, гибридные нарративные чары).
6. `inventory/inventoryManager.ts` (экипировка, настройка макс. 3, заряды посохов/палочек, торговля).

**Gate Фазы 2:**
- Все юнит-тесты из раздела 12.1 зелёные (покрытие ключевых формул 100%).
- Проверка `grep "Math.random" packages/engine/src` возвращает **0 совпадений**.

---

## Фаза 3. Пространственная подсистема, 2D-бой и тактический ИИ (`packages/engine` — часть 2)
**Цель:** полноценная тактическая боёвка на сетке 5×5 фт. + модульный движок кампании.

**Создаваемые файлы:**
1. `spatial/gridGeometry.ts` (Чебышёв, `subGridMultiplier`, размеры `1×1`/`2×2`/`3×3`), `spatial/pathfinding.ts` (A*, труднопроходимая местность, провоцированные атаки), `spatial/lineOfSight.ts` (raycast, укрытия, свет, тёмное зрение, Туман войны), `spatial/aoeTemplates.ts`.
2. `combat/combatStateMachine.ts` (внезапность, инициатива, экономика действий, реакции *Opportunity Attack*/*Shield*/*Hellish Rebuke*, несмертельный удар, завершение боя и лут).
3. `combat/monsterSpecials.ts` (все особые механики из Главы 5.4: *Ловкий побег*, *Тактика стаи*, *Деление студня*, *Дыхание Веномфанга*, *Стойкость нежити*, *Лучи Наблюдателя* и др.).
4. `combat/tacticalAi.ts` (детерминированный Utility AI по 7 архетипам монстров).
5. `campaign/campaignEngine.ts`, `campaign/hooks.ts` (все 6 хуков расширения `CampaignPack` + реестр скриптовых сцен LMoP: `cragmaw_flood_wave`, `venomfang_retreat_check`, `wave_echo_rolling_thunder`, `spell_forge_empower`).
6. `validator/mutationValidator.ts` (строгий валидатор `ProposedEngineToolCall`).

**Gate Фазы 3:**
- Все тесты из раздела 12.2 зелёные, включая 20 автосимуляций «Засады гоблинов» и «Пещеры Кларга» без ошибок и зависаний.

---

## Фаза 4. Слой ИИ-Мастера (`packages/ai-dm`)
**Цель:** надёжный мультипровайдерный ИИ-Мастер с защитой от спойлеров и иерархической памятью.

**Создаваемые файлы:**
1. `providers/` — адаптеры `openai.ts` (также OpenRouter/Ollama/OpenAI-compatible), `anthropic.ts`, `gemini.ts`, `mock.ts`, фабрика и авторемонт JSON (`repairJsonRetry`).
2. `context/bm25Index.ts` — чистый локальный BM25-поисковик по `lore_chunks.json` с обязательной фильтрацией по `spoilerGateFlags`.
3. `context/contextAssembler.ts` — сборка `AiDmContextPacket` + генерация `PlayerViewProjection` (санитизация для фронтенда).
4. `prompts/systemPrompts.ts` — эталонные русские промпты (Исследование/Диалог, Боевой трюк, Реплики боссов, Суммаризатор).
5. `memory/memoryManager.ts` — автоматическое сжатие памяти каждые 12 ходов.
6. `orchestrator.ts` — двухфазный цикл (Заявка → Пауза на бросок игрока → Доописание + мутации) + деградированный офлайн-режим «Базовый рассказчик».
7. `plugins/mediaPlugins.ts` — интерфейсы-заглушки для опциональных `TtsPlugin` и `ImageGenPlugin`.

**Gate Фазы 4:**
- Все контрактные и анти-спойлер Red-Team тесты из раздела 12.4 зелёные.

---

## Фаза 5. Бэкенд, SQLite и API (`apps/server`)
**Цель:** локальный сервер Fastify, персистентность кампаний, прокси LLM и раздача ассетов.

**Создаваемые файлы:**
1. `db/schema.ts` и `db/repository.ts` — 7 таблиц SQLite из Главы 2.4 (`better-sqlite3`, режим `WAL`).
2. `services/campaignService.ts` — загрузка модулей через `CampaignPackLoader`, транзакционное применение ходов, автоснимки перед боями, экспорт/импорт `.json` (с очисткой секретов).
3. `routes/` — все эндпоинты `/api/v1/*` из Главы 2.5 (включая SSE-стриминг текста ИИ-Мастера и статическую раздачу `/assets/:moduleId/:filename`).
4. `config/settingsStore.ts` — приоритет UI-настроек и `.env`, маскирование API-ключей.

**Gate Фазы 5:**
- Сквозной API-интеграционный тест `apps/server/tests/e2e-lmop-smoke.test.ts` (от создания кампании и боя с гоблинами до сохранения/экспорта/импорта) проходит на 100%.

---

## Фаза 6. Фронтенд: оболочка, темы, конструктор героев и исследование (`apps/web` — часть 1)
**Цель:** красивый Dark Fantasy интерфейс, мастер новой кампании, конструктор PHB, лист героя, журнал и чат ИИ-Мастера.

**Создаваемые файлы:**
1. `styles/themes.css` (`sword_coast_classic` + `barovia_gothic`), кириллические шрифты, базовые UI-примитивы.
2. `store/gameStore.ts` (Zustand) + `api/client.ts`.
3. `features/launcher/` — Главное меню, список сохранений, импорт/экспорт, 4-шаговый мастер новой кампании (модуль, Реализм DMG, партия, настройки LLM).
4. `features/character-builder/` — 7-шаговый конструктор PHB + быстрый выбор 5 прегенов Фанделвера + визард повышения уровня (`LevelUpModal`).
5. `features/workspace/` — 3-колоночная компоновка из Главы 11.2, панель партии, `CharacterSheetDrawer`, `JournalModal` (квесты, NPC, фракции, письма), `ShopModal`, `SettingsModal`.
6. `features/narrative/` — лента ИИ-Мастера с разделением `narrationRu`, `dialogueLines` (портреты NPC/спутников), чипсы `suggestedActions`, свободный ввод от имени выбранного героя.
7. `features/dice/` — анимированный `DiceTrayOverlay` с разбором формулы и кнопкой «Потратить Вдохновение».

**Gate Фазы 6:**
- `npm run build` в `apps/web` проходит с 0 ошибок.
- Ручная/авто проверка: можно создать кампанию, собрать героя, открыть лист, отправить действие в чат, бросить кубик в лотке.

---

## Фаза 7. Фронтенд: 3-уровневый 2D-рендерер карт, тактический бой и WebAudio (`apps/web` — часть 2)
**Цель:** оживить все 7 карт LMoP, Туман войны, тактический бой на сетке и звуковую атмосферу.

**Создаваемые файлы:**
1. `features/maps/RegionalMapView.tsx` — карта Побережья Меча, `spoilerCoverPatch`, маршруты, выбор темпа путешествия.
2. `features/maps/LocationExplorationView.tsx` — интерактивный Фандалин (15 пинов) + подземелья с Туманом войны, дверьми и POI.
3. `features/combat/TacticalCanvasViewport.tsx` — 8-слойный Canvas/PixiJS рендерер (подложка, `spoilerOverlays`, сетка 5×5, зоны/AoE-шаблоны, A*-путь с маркерами OA, токены 1×1 и 2×2, динамический свет/тёмное зрение/LoS, всплывающие цифры урона).
4. `features/combat/CombatHud.tsx` — трекер инициативы, боевой хотбар с индикаторами экономики хода, тумблер «Несмертельный удар», окно реакции (`ReactionModal`), кнопка «Импровизация (ИИ-Мастер)».
5. `audio/webAudioEngine.ts` — процедурные SFX (кубики, оружие, магия, грохот Пещеры Морского Эха) и эмбиент по `audioMoodCue`.

**Gate Фазы 7:**
- В браузере корректно отрисовываются все 7 карт (включая Пещеру Морского Эха в сетке 5 фт. `subGridMultiplier: 2`), скрыты маркеры `S`/`C`/ловушек до обнаружения, работает полный цикл тактического боя, реакций, AoE и звука.

---

## Фаза 8. Полировка, полная проверка всех 4 глав LMoP и документация запуска
**Цель:** финальный прогон качества и готовность к игре пользователем.

**Действия:**
1. Проверить прохождение всех 4 глав LMoP (Засада → Убежище Каменных Пастей → Фандалин → Убежище Красноклеймённых → Громодеревье/Веномфанг → Замок Каменной Пасти → Пещера Морского Эха → Эпилог).
2. Проверить работу в **Degraded Mode** (без API-ключа) и с живым LLM-провайдером (OpenAI/Gemini/Claude/Ollama).
3. Проверить отсутствие спойлеров в `GET /api/v1/campaigns/:id` и отсутствие ключей в экспорте `.json`.
4. Написать корневой `README.md` с 3-шаговой инструкцией запуска (`npm install` → `npm run compile:data` → `npm run dev`) и инструкцией настройки `.env`.

**Финальный Gate (Release 1.0 Ready):**
- `npm run typecheck` — 0 ошибок.
- `npm run compile:data` — 0 ошибок и 0 предупреждений.
- `npm run test` — 100% зелёные.
- `npm run build` — успешная production-сборка `apps/server` и `apps/web`.
