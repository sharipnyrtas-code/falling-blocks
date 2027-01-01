/** всё изменяемое состояние */
import type {
  Binds,
  BossFight,
  Cat,
  Choice,
  Climb,
  Game,
  Input,
  Landing,
  LegendMatch,
  Machine,
  Piece,
  PrankState,
  Progress,
  Quiz,
  Rhythm,
  Run,
  Settings,
  Tools,
} from '../types';
import { shareOf } from '../common/utils';
import { MIDDLE_COLUMN } from '../config/shared/board-size';
import { AUDIO_DELAY_MS, KEY_HOLD, VOLUME_PERCENT } from '../config/shared/player-settings';

// Всё изменяемое состояние. Блоки меняют поля этих объектов, а сами объекты не заменяют,
// поэтому каждый можно без правок вынести в свой модуль или стор.

// партия; state: idle | play | quiz | aim | pause | over
export const game: Game = {
  state: 'idle',
  mode: 'quiz',
  topic: null,
  theme: 'jungle',
  grid: [], // BOARD_ROWS рядов по BOARD_COLUMNS клеток: null, цвет, 'water' или 'rb' + цвет
  piece: null as unknown as Piece, // появляется с первой партией, до неё фигуру никто не читает
  queue: [],
  bag: [],
  held: null,
  canHold: true,
  holds: 0,
  pieces: 0,
  rainbowDry: 0,
  fallTime: 0,
  combo: 0, // фигур подряд, которые убрали ряд или взорвали группу
  dryMoves: 0,
  cleared: 0, // сколько рядов и взрывов принесла последняя фигура
  blasted: false, // был ли цветной взрыв
  lastSpin: false, // последним был поворот, нужно для T-spin
  score: 0,
  lines: 0,
  level: 1, // уровень скорости, см. rules/difficulty
  baseLevel: 1,
  levelFrom: 0,
  best: { common: 0, classic: 0 },
};

// фигура на опоре, см. engine/landing
export const landing: Landing = { piece: null, depth: 0, time: 0, moves: 0 };

// вопросы и серия ответов
export const quiz: Quiz = {
  enabled: true,
  locked: false, // на фигуре замок
  pending: null, // действие, которое ждёт ответа
  deck: [],
  title: '',
  question: '',
  options: [],
  solution: null,
  craft: null,
  isAsked: false, // вопрос для этой фигуры уже выпал
  waited: 0, // сколько мс фигура уже ждала ответа на опоре
  dry: 0,
  streak: 0,
  slowLeft: 0, // мс замедления за серию
  missed: false, // фигура только что легла с замком, штраф перед новой
  skipsInRow: 0,
  skipped: 0, // за партию
  hasteLeft: 0, // мс ускорения за пропуск
};

// инвентарь крафтера
export const tools: Tools = { charges: {}, stock: { S: 0, I: 0, Y: 0 }, change: 0, bag: [], aim: null };

// ритм-режим; все места в песне считаются в долях от её начала
export const rhythm: Rhythm = {
  pos: null, // что сейчас слышно; null, пока песня не идёт
  bar: 0, // с какого такта продолжить
  combo: 0,
  misses: 0, // промахов подряд
  scored: null, // метка, за которую комбо уже выросло
  seen: 0, // до какого места удары уже обработаны
  lastFall: 0,
  lockAt: null, // когда закрепить лежащую фигуру
  mute: 0, // до какого места нажатия не считаются
};

// бой с легендарным боссом, см. mechanics/legends/legend-match
export const legend: LegendMatch = {
  choice: null,
  isRush: false,
  round: 0,
  key: null,
  logic: null,
  battle: null,
  stage: 'over',
  left: 0,
  isPaused: false,
  isRun: false,
  move: { hasHit: false, lines: 0, rainbows: [], isTwist: false, isStick: false, isSaved: false },
  clock: { now: null, past: [] },
};

// битва с боссом; key: кто сейчас дерётся (null вне боя), mode: 'campaign' или ключ босса
export const boss: BossFight = {
  key: null,
  mode: 'campaign',
  round: 0, // какой по счёту в БОСС РАШ
  hp: 0,
  maxHp: 0,
  timer: 0, // мс до броска
  items: [], // летящие предметы: { kind, col, wide, y, phase, t, turn }
  lastItem: null,
  lastCol: -9, // далеко от любого столбца: первый бросок куда угодно
  curses: {}, // пакости на время: вид → сколько мс осталось
  slippery: 0, // сколько фигур ещё скользят
  bombLeft: 0, // сколько фигур до взрыва
  numbers: [], // всплывающие цифры урона
  x: 0, // где стоит: −1 слева, 0 по центру, 1 справа
  lane: 0, // куда идёт
  laneLeft: 0,
  shake: 0,
  springReady: false,
  dying: false,
  finished: false,
  extra: null, // чужой приём в «Сговоре»
  thrown: 0, // сколько предметов бросил за бой
  missed: false, // упал ли на поле хоть один предмет
  junkLeft: 0, // мс до мусорного ряда снизу
  pieceMs: 0, // сколько уже в игре текущая фигура
  pieceSeen: 0, // game.pieces, для которой идёт счёт
  stallTold: false,
  notchesPassed: 0, // сколько засечек здоровья уже пройдено
  tricksDue: 0, // сколько приёмов ждут очереди
  trick: null, // что готовит: { kind, left }
  trickRest: 0, // мс до следующей подготовки
  lastTrick: null,
  isSecondPhase: false,
  summon: null, // призрак: { key, stage, left }
  summonRest: 0,
  summoned: [],
  root: null, // корень: { col, cells, left }
  rootRest: 0,
  lastRoot: -1,
  theft: null, // кража: { stage, left, rows, piece }
  theftRest: 0,
  grab: null, // щупальце: { col, stage, left, damage }
  grabRest: 0,
  lastGrab: -1,
  boxIn: 0,
  lastQueued: null,
  isBoxSeen: false,
  shorted: {}, // что отключил Вольт: ключ → сколько мс осталось
  swap: null, // какую фигуру в очереди подменяет Гад
};

// забег рогалика, см. mechanics/run/run
export const run: Run = {
  active: false,
  floor: 1,
  room: 0,
  level: 'normal', // сложность, ключ DIFFICULTIES
  phase: 'start', // start | room | done | boss
  type: null,
  goal: null,
  reward: null,
  lives: 0,
  bosses: [],
  legends: [],
  cards: {}, // причмочка → уровень
  souvenirs: [],
  relics: [],
  fusions: [],
  trophies: [],
  curse: null,
  crafted: 0, // сколько предметов потрачено, для кузни
  made: 0, // сколько фигур выдано, для заначки палок
  umbrellaUsed: false,
  loopUsed: false, // «Петля» уже отмотала в этой комнате
  isRewound: false, // фигура после отмотки ещё не легла, для «Дежавю»
  hasHit: false, // босса в этом бою уже били, для «С ноги»
  quietPieces: 0, // фигур подряд без урона, для «Злопамятности»
  calmLeft: 0, // «Отдышаться»: сколько мс ещё падать медленнее
  shelf: [], // товары в открытой лавке
  shopDry: 0, // этажей подряд без лавки
  heartsBought: 0,
  sawUpgrader: false,
  climb: false, // забег в «Подъёме»
  step: 1,
  rules: null, // правила ступени вместо DIFFICULTIES
  shards: 0, // заработано за этот забег
  freeRolls: 0, // бесплатных замен на этаже
  breathUsed: false,
  siege: 0,
  risingLeft: 0,
  linesAt: 0,
  smashed: 0, // клеток разбито взрывами в этой комнате
  history: [], // снимки для часов
  fury: 0, // 0…100
  furyLeft: 0,
  furyBlasts: 0, // сколько фигур ещё взорвётся
  junkRaised: 0, // мусорных рядов поднято, для «Моли»
  hardJunkRaised: 0, // то же для «Крепкого мусора»
  startedAt: 0,
  workshop: null,
  checkpoint: null, // см. mechanics/run/run-save
};

// что сейчас на выбор: карточки, двери, товары; null, если выбора нет
export const choice: { open: Choice | null } = { open: null };

// машина UPGRADER, см. mechanics/rewards/upgrader
export const upgrader: { open: Machine | null } = { open: null };

export const cat: Cat = {
  x: MIDDLE_COLUMN,
  dir: 1,
  mood: 'walk',
  moodLeft: 0,
  step: 0,
  mischief: 0,
  fish: 0,
  linesAt: 0,
};

// пакости с фигурами, см. mechanics/field/pranks: next и warn это предупреждение, left сколько фигур осталось
export const prank: PrankState = { next: null, warn: 0, kind: null, left: 0, wait: 0, sway: 0, steps: 0 };

// достижения: done навсегда, count счётчики
export const progress: Progress = { done: {}, count: {}, phases: [], fusions: [] };

// «Подъём»: осколки, открытые ступени и покупки в мастерской
export const climb: Climb = { shards: 0, open: 1, step: 1, best: 0, levels: {} };

// удерживаемые клавиши
export const input: Input = {
  dirs: [],
  dasTime: 0,
  shifts: 0,
  dasPause: 0,
  soft: false,
  softTime: 0,
  waitingFor: null,
};

// то, что игрок меняет в настройках; сохраняется между заходами
export const settings: Settings = {
  music: true,
  sounds: true,
  musicVolume: shareOf(VOLUME_PERCENT.start),
  audioShift: AUDIO_DELAY_MS.start,
  rhythmMode: 'soft', // ключ RHYTHM_MODES
  das: KEY_HOLD.das.start,
  arr: KEY_HOLD.arr.start,
  sdf: KEY_HOLD.sdf.start,
  dcd: KEY_HOLD.dcd.start,
  binds: {} as Binds, // заполняет loadSettings
  quizTopic: 'nature', // тема «Вопросов»
  quizLevel: 'normal', // сложность «Вопросов», ключ DIFFICULTIES
  bossLevel: 'normal', // сложность битв, ключ DIFFICULTIES
  runLevel: 'normal', // сложность рогалика, ключ DIFFICULTIES
  bossWins: {}, // побеждённые по отдельности: ключ → номер сложности
};
