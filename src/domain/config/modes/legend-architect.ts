/** Архитектор: легендарный босс, пока только на стенде /bosses.html */
export const ARCHITECT = {
  hp: 440,
  field: { width: 10, height: 20 },
  fallMs: [500, 380], // пауза падения на клетку, по фазам
  rebuildFrom: 0.5, // «Перепланировка» начинается с этой доли здоровья
};

// Опора. Ряд: под каким рядом она проходит, считая сверху с нуля
export const DECK = {
  first: { x: 3, row: 13, width: 4 }, // единственная платформа в начале боя
  widthCells: 5, // леса, растут от стены
  highestRow: 8, // выше не строит: вход и четыре верхних ряда остаются свободными
  lowestRow: 16,
  gapRows: { min: 1, max: 3 }, // просвет между постройкой и новой опорой
  passageCells: 2, // рядом с опорой остаётся проход вниз не уже этого
  slideCells: 2, // на сколько уезжает мост
};

// Полоса, которую Архитектор сдвигает вместе с блоками
export const SECTION = {
  rows: 3,
  shiftCells: 1,
  freeTopRows: 4, // так высоко полосу не берёт
  fewestBlocks: 4, // пустую полосу двигать незачем
  mostBuried: 3, // сдвиг, который закроет больше дыр, не выбирает, пока есть другой
};

// Через сколько укладок сработает приём. Первый снос отдельно: платформу дают распробовать
export const FIRST_DEMOLISH_LOCKS = 4;
export const WORK_LOCKS = [
  { scaffold: 2, bridge: 3, demolish: 3, shift: 2 }, // «Стройка»
  { scaffold: 1, bridge: 2, demolish: 2, shift: 2 }, // «Перепланировка»
];

// Порядок приёмов по фазам, дальше по кругу. В одной скобке то, что объявляет сразу
export const WORK_CYCLE = [
  [['scaffold'], ['bridge'], ['demolish']],
  [['scaffold', 'shift'], ['demolish']],
] as const;

// Во сколько раз больше урон за ряды: после обычной укладки и после хода Архитектора; за каждую следующую волну ещё
export const WAVE_DAMAGE = { ownTurn: 1, collapse: 1.5, perWave: 0.5 };

// Подготовка и сам приём: бой ждёт, картинка играет ровно столько же
export const WORK_MS = {
  scaffold: { windup: 260, act: 620 },
  bridge: { windup: 420, act: 720 },
  demolish: { windup: 760, act: 180 },
  shift: { windup: 620, act: 560 },
};
export const REBUILD_MS = 1900; // переход во вторую фазу

// Обломки падают по клетке за шаг и разгоняются
export const DEBRIS_FALL = { firstMs: 130, fasterMs: 18, fastestMs: 45 };
