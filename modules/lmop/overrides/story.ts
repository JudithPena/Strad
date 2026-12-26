import type {
  Choice,
  QuestDefinition,
  NpcDefinition,
  FactionDefinition,
} from "@chronicle/shared";
import { spell } from "./catalog";
import { areas, codes } from "./atlas";
export const quests: QuestDefinition[] = [
  "meet_in_phandalin|Встретимся в Фандалине|Доставьте повозку Эльмару Бартену.",
  "cragmaw_hideout|По следам гоблинов|Освободите Сильдара и победите вожака.",
  "redbrand_menace|Алые плащи|Прогоните банду из поместья.",
  "lionshield_cargo|Синий лев|Верните припасы Линен.",
  "missing_wizard|Пропавший волшебник|Выясните судьбу агента Альянса.",
  "banshee_bargain|Сделка с баньши|Спросите о книге Боуджентла.",
  "old_owl_trouble|Мертвецы у колодца|Узнайте, кто тревожит могилы.",
  "orcs_wyvern_tor|Охота на орков|Освободите тракт от налётов.",
  "thundertree_ruins|В тени башни|Помогите друиду изгнать дракона.",
  "cragmaw_castle|Пропавший дварф|Найдите Гандрена и его карту.",
  "wave_echo_cave|Сердце рудника|Освободите шахту и вернитесь в город.",
].map((row, i) => {
  const [key, titleRu, objectiveRu] = row.split("|") as [
    string,
    string,
    string,
  ];
  const stage = [0, 2, 3, 0, 0, 0, 0, 0, 0, 4, 5][i]!,
    faction = [
      "",
      "",
      "",
      "",
      "alliance",
      "harpers",
      "gauntlet",
      "",
      "enclave",
      "alliance",
      "",
    ][i];
  return {
    id: "q_" + key,
    chapterNumber: [1, 1, 2, 1, 2, 2, 2, 2, 3, 3, 4][i]!,
    titleRu,
    isMainQuest: !!stage || i === 0,
    descriptionRu: objectiveRu,
    stages: [
      { stageId: "active", summaryRu: titleRu, objectiveRu },
      {
        stageId: "complete",
        summaryRu: "Выполнено",
        objectiveRu: "Задание завершено",
      },
    ],
    rewards: {
      goldGp: [0, 0, 0, 50, 200, 0, 0, 100, 0, 500, 0][i],
      xp: [0, 275, 0, 0, 0, 200, 200, 0, 200, 0, 0][i],
      milestoneId: stage ? "level_" + stage : undefined,
      factionRepDelta: faction ? { [faction]: 25 } : undefined,
    },
  };
});
const q = (n: number) => quests[n]!.id;
const c = (
  room: string,
  id: string,
  nameRu: string,
  textRu: string,
  more: Partial<Choice> = {},
): Choice => ({ id, room, nameRu, textRu, ...more });
export const choices: Choice[] = [
  c(
    "road_1",
    "tracks",
    "Изучить следы",
    "За поваленными ветвями видна узкая тропа на северо-запад.",
    { skill: "survival", dc: 10, quest: q(1), unlock: ["cragmaw_hideout"] },
  ),
  c(
    "road_1",
    "interrogate",
    "Допросить пленника",
    "«У нас человек в пещере! А дварфа в замок увезли».",
    {
      requires: ["captured_road_1"],
      unlock: ["cragmaw_hideout", "cragmaw_castle"],
      quest: q(1),
    },
  ),
  c(
    "ch_3",
    "calm",
    "Успокоить волков",
    "Волки обнюхивают ваши руки и ложатся на камни.",
    { parley: true, skill: "animal_handling", dc: 15 },
  ),
  c(
    "ch_6",
    "bargain",
    "Предложить Йемику сделку",
    "«Долой Кларга! Вернёшься с доказательством — человек твой».",
    { parley: true, skill: "persuasion", dc: 13, flags: ["bargain"] },
  ),
  c(
    "ch_6",
    "rescue",
    "Освободить пленника",
    "Сильдар Холлвинтер благодарит вас и просит проводить его в город.",
    {
      requires: ["clear_ch_8"],
      flags: ["sildar_rescued"],
      complete: q(1),
      unlock: ["phandalin"],
    },
  ),
  c("ch_7", "dam", "Разрушить дамбу", "Поток срывается с уступа.", {
    script: "cragmaw_flood_wave",
  }),
  c(
    "ch_8",
    "cargo",
    "Осмотреть сундук и ящики",
    "На ящиках клеймо синего льва. На дне сундука блестит нефритовая лягушка.",
    { quest: q(3), items: ["healing", "healing"], gold: 57, flags: ["cargo"] },
  ),
  c(
    "town_1",
    "inn",
    "Поговорить с Тобленом",
    "Владелец постоялого двора указывает на восток. «В поместье засели эти красные плащи».",
    { quest: q(2), unlock: ["redbrand_hideout"], npc: "toblen" },
  ),
  c(
    "town_2",
    "wagon",
    "Сдать повозку",
    "«Десять золотых на брата, как договаривались!»",
    { complete: q(0), goldPerHero: 10, npc: "barthen" },
  ),
  c(
    "town_3",
    "lion",
    "Вернуть груз",
    "Линен прячет клеймо под прилавок. «Это вам за помощь».",
    { requires: ["cargo"], complete: q(3), npc: "linene" },
  ),
  c("town_4", "offer", "Заказ Халии", "«Достаньте мне переписку главаря».", {
    flags: ["offer"],
    npc: "halia",
    unlock: ["redbrand_hideout"],
  }),
  c("town_4", "letters", "Передать письмо", "Халия пересчитывает сто монет.", {
    requires: ["offer", "found_black_spider_letter"],
    gold: 100,
    flags: ["zhentarim_favor"],
    reputation: { zhentarim: 25 },
    npc: "halia",
  }),
  c(
    "town_5",
    "orchard",
    "Спросить о нежити",
    "Даран видел огни у Колодца Старой Совы.",
    { quest: q(6), unlock: ["old_owl_well"], npc: "daran" },
  ),
  c(
    "town_6",
    "comb",
    "Принять серебряный гребень",
    "Сестра Гараэль просит разыскать баньши Агату.",
    { quest: q(5), unlock: ["agatha"], flags: ["comb"], npc: "garaele" },
  ),
  c(
    "town_7",
    "orcs",
    "Прочитать объявление",
    "Староста обещает награду за избавление от орков.",
    { quest: q(7), unlock: ["wyvern_tor"], npc: "harbin" },
  ),
  c(
    "town_7",
    "agent",
    "Встретиться с Сильдаром",
    "«Агент Альянса пропал. Начните с поместья. За моё спасение возьмите эти монеты».",
    {
      requires: ["sildar_rescued"],
      quest: q(4),
      gold: 50,
      unlock: ["redbrand_hideout", "cragmaw_castle"],
    },
  ),
  c(
    "town_7",
    "report",
    "Доложить об агенте",
    "Сильдар скрепляет отчёт печатью Альянса.",
    { requires: ["found_black_spider_letter", "agent"], complete: q(4) },
  ),
  c(
    "town_8",
    "farm",
    "Разузнать о друиде",
    "Квеллин советует найти Рейдота. Карп рисует палочкой потайной ход из леса.",
    {
      quest: q(8),
      unlock: ["thundertree", "redbrand_hideout"],
      flags: ["tunnel"],
      npc: "qelline",
    },
  ),
  c(
    "town_10",
    "stairs",
    "Спуститься к подвалу",
    "За зарослями обнаруживается лестница.",
    { unlock: ["redbrand_hideout"], quest: q(2) },
  ),
  c(
    "rb_1",
    "bag",
    "Обыскать цистерну",
    "В воде спрятана непромокаемая сумка.",
    { skill: "investigation", dc: 15, gold: 50, items: ["healing"] },
  ),
  c(
    "rb_5",
    "prison",
    "Освободить семью",
    "Мирна рассказывает об ожерелье в лавке травника.",
    { unlock: ["thundertree"], flags: ["mirna"] },
  ),
  c("rb_6", "cloak", "Надеть алые плащи", "Ткань пахнет сыростью и дымом.", {
    flags: ["disguise"],
  }),
  c(
    "rb_8",
    "feed",
    "Предложить мясо",
    "В голове звучит обещание пропустить вас.",
    { parley: true, skill: "persuasion", dc: 12 },
  ),
  c(
    "rb_8",
    "chest",
    "Спуститься на дно разлома",
    "Под мостом лежит сундук. На рукояти меча выгравирован коготь.",
    { items: ["talon"] },
  ),
  c(
    "rb_9",
    "guide",
    "Спасти Друопа",
    "Друоп чертит на пыльном полу путь к замку.",
    { quest: q(9), unlock: ["cragmaw_castle"] },
  ),
  c(
    "rb_12",
    "letter",
    "Развернуть письмо",
    "Стеклянный Посох — Ярно Альбрек. Кто-то с печатью чёрного паука требует перехватить вас.",
    {
      flags: ["found_black_spider_letter", "threat"],
      complete: q(2),
      quest: q(9),
      unlock: ["cragmaw_castle", "thundertree"],
      items: ["defense_staff", "scroll", "scroll"],
      scrolls: ["Очарование личности", "Огненный шар"].map(spell),
    },
  ),
  ...["книге Боуджентла", "замке", "руднике", "личности Паука"].map((n, i) =>
    c(
      "ag_1",
      "question_" + i,
      "Спросить о " + n,
      [
        "«Я обменяла книгу у Цернота из Ириабора».",
        "Она указывает путь в лес.",
        "Баньши описывает горную тропу.",
        "«Его зовут Неззнар».",
      ][i]!,
      {
        requires: ["comb"],
        exclude: ["agatha_question_used"],
        flags: ["agatha_question_used"],
        complete: i === 0 ? q(5) : undefined,
        items: i === 0 ? ["healing", "healing", "healing"] : [],
        unlock:
          i === 1 ? ["cragmaw_castle"] : i === 2 ? ["wave_echo_cave"] : [],
      },
    ),
  ),
  c(
    "well_1",
    "truce",
    "Попросить о перемирии",
    "Хамун Кост отводит зомби и предлагает сделку за устранение орков.",
    { parley: true, unlock: ["wyvern_tor"], flags: ["truce"] },
  ),
  c(
    "well_1",
    "tower",
    "Изучить руины",
    "Вы нашли следы ритуалов красного волшебника.",
    { complete: q(6) },
  ),
  c("well_1", "ring", "Получить кольцо", "Маг вручает кольцо защиты.", {
    requires: ["truce", "clear_tor_1"],
    items: ["protection"],
  }),
  c(
    "tor_1",
    "tor",
    "Забрать награду за орков",
    "Тракт свободен. В пещере остались деньги и флакон духов.",
    { complete: q(7), gold: 86.5 },
  ),
  c(
    "tt_4",
    "druid",
    "Спросить Рейдота о башне",
    "«Не подходите к башне без плана. Одно дыхание дракона погубит весь отряд!»",
    { quest: q(8), unlock: ["cragmaw_castle"], npc: "reidoth" },
  ),
  c(
    "tt_7",
    "deceive",
    "Выманить дракона хитростью",
    "Дракон расправляет крылья и уходит искать соперника.",
    { parley: true, skill: "deception", dc: 18 },
  ),
  c(
    "tt_7",
    "hoard",
    "Открыть сундук башни",
    "Вы находите топор Хеве и кубки.",
    {
      items: ["hew", "flight"],
      gold: 230,
      flags: ["venomfang_defeated"],
      complete: q(8),
      unlock: ["cragmaw_castle", "wave_echo_cave"],
    },
  ),
  c("tt_9", "necklace", "Найти ожерелье", "Под полом блеснул изумруд Мирны.", {
    requires: ["mirna"],
    flags: ["necklace"],
  }),
  c("tt_13", "cult", "Уговорить уйти", "Культисты отступают.", {
    parley: true,
    skill: "intimidation",
    dc: 15,
  }),
  c(
    "cc_14",
    "map",
    "Освободить дварфа и обыскать спальню",
    "Гандрен узнаёт вас. Под матрасом свёрнута карта Пещеры Морского Эха.",
    {
      quest: q(10),
      complete: q(9),
      flags: ["gundren_rescued"],
      unlock: ["wave_echo_cave"],
    },
  ),
  c("we_1", "boots", "Осмотреть лагерь", "Среди вещей Тардена лежат сапоги.", {
    items: ["striding_boots"],
  }),
  c("we_10", "lake", "Нырнуть за сокровищами", "На дне лежит старый свиток.", {
    skill: "athletics",
    dc: 12,
    items: ["scroll"],
    scrolls: [spell("Гадание")],
  }),
  c("we_12", "remains", "Освятить останки", "Огонь больше не вспыхнет.", {
    flags: ["purified"],
    preventReform: true,
  }),
  c(
    "we_14",
    "pact",
    "Заключить сделку с призраком",
    "Мормеск просит освободить кузницу.",
    { parley: true },
  ),
  c(
    "we_15",
    "dismiss",
    "Завершить службу стража",
    "Наблюдатель исчезает в ослепительной вспышке.",
    { parley: true, skill: "persuasion", dc: 15 },
  ),
  c(
    "we_15",
    "altar",
    "Осмотреть алтарь",
    "На алтаре лежат Светоносный и Драконий страж.",
    { items: ["lightbringer", "dragonguard"] },
  ),
  c(
    "we_15",
    "forge",
    "Закалить оружие в пламени",
    "По металлу пробегают изумрудные искры.",
    { script: "spell_forge_empower" },
  ),
  c(
    "we_18",
    "gloves",
    "Разобрать завал",
    "В камнях застряли огромные рукавицы.",
    { items: ["power_gloves"] },
  ),
  c(
    "we_19",
    "treasury",
    "Открыть сундук",
    "Чёрный Паук повержен. Вы находите ключ и палочку.",
    {
      flags: ["boss_defeated", "key_we_20"],
      items: ["missile_wand", "spider_staff"],
    },
  ),
  c(
    "we_20",
    "brother",
    "Развязать пленника",
    "Нудро наконец открывает глаза.",
    { flags: ["nundro_rescued"] },
  ),
  c(
    "town_1",
    "finale",
    "Праздновать победу",
    "В печи потрескивают поленья. Отныне десятая часть дохода рудника принадлежит отряду.",
    { requires: ["boss_defeated"], complete: q(10), flags: ["epilogue"] },
  ),
];
export const npcs: NpcDefinition[] = [
  "toblen|Тоблен Стоунхилл|Хозяин двора|town_1",
  "barthen|Эльмар Бартен|Торговец|town_2",
  "linene|Линен Грейвинд|Оружейница|town_3",
  "halia|Халия Торнтон|Глава биржи|town_4|zhentarim",
  "daran|Даран Эдермат|Ветеран|town_5|gauntlet",
  "garaele|Сестра Гараэль|Жрица|town_6|harpers",
  "harbin|Харбин Вестер|Староста|town_7",
  "qelline|Квеллин Олдерлиф|Фермер|town_8",
  "carp|Карп|Сын Квеллин|town_8",
  "grista|Гриста|Трактирщица|town_9",
  "sildar|Сильдар Холлвинтер|Воин|ch_6|alliance",
  "reidoth|Рейдот|Друид|tt_4|enclave",
  "mirna|Мирна Дендрар|Пленница|rb_5",
  "droop|Друоп|Гоблин|rb_9",
  "gundren|Гандрен Роксикер|Рудокоп|cc_14",
  "nundro|Нудро Роксикер|Рудокоп|we_20",
  "agatha|Агата|Баньши|ag_1",
  "kost|Хамун Кост|Красный волшебник|well_1",
  "spider|Неззнар|Дроу|we_19",
  "glasstaff|Стеклянный Посох|Маг|rb_12",
  "yeemik|Йемик|Гоблин|ch_6",
  "klarg|Кларг|Вожак|ch_8",
  "grol|Грол|Король|cc_14",
  "dragon|Веномфанг|Дракон|tt_7",
  "mormesk|Мормеск|Призрак|we_14",
].map((r, i) => {
  const [id, nameRu, titleOrRoleRu, homeRoomId, factionId] = r.split("|") as [
    string,
    string,
    string,
    string,
    string?,
  ];
  return {
    id,
    nameRu,
    titleOrRoleRu,
    homeRoomId,
    factionId,
    homeLocationId: areas[codes.indexOf(homeRoomId.split("_")[0]!)]![0],
    raceRu: ["gundren", "nundro", "grista"].includes(id)
      ? "Дварф"
      : ["carp", "qelline"].includes(id)
        ? "Полурослик"
        : i < 14
          ? "Человек"
          : titleOrRoleRu,
    alignment: "N",
    initialDisposition: i >= 18 ? "hostile" : "neutral",
    personalitySummaryRu:
      titleOrRoleRu +
      " ценит " +
      ["услуги", "долг", "честность", "влияние"][i % 4],
    speechStyleRu: ["Немногословно", "Без обиняков", "Образно", "Осторожно"][
      i % 4
    ]!,
    dialogueTopics: choices
      .filter((c) => c.npc === id)
      .map((c) => ({ topicId: c.id, requiredFlags: [c.id], infoRu: c.textRu })),
    shopInventoryId: i === 1 || i === 2 ? id : undefined,
  };
});
export const factions: FactionDefinition[] = [
  "Альянс Лордов",
  "Орден Перчатки",
  "Арфисты",
  "Жентарим",
  "Изумрудный Анклав",
].map((nameRu, i) => {
  const id = ["alliance", "gauntlet", "harpers", "zhentarim", "enclave"][i]!;
  return {
    id,
    nameRu,
    descriptionRu: [
      "Союз городов",
      "Орден защитников",
      "Тайная сеть разведчиков",
      "Объединение торговцев и наёмников",
      "Хранители природы",
    ][i]!,
    representativeNpcIds: npcs
      .filter((n) => n.factionId === id)
      .map((n) => n.id),
    initialReputation: 0,
    reputationMin: -100,
    reputationMax: 100,
    rankThresholds: [
      { rep: 25, titleRu: "Союзник", perkRu: "Скидка в лавках" },
    ],
  };
});
