/** типы предметной области */
// Здесь только типы: ключи таблиц выводятся из самих таблиц, поэтому новый босс или причмочка
// сразу попадают в проверку.
import type { AnyBattle } from './arena/battle';
import type { Legend } from './arena/legend';
import type { BattleSnapshot } from './arena/snapshot';
import type { LEGEND_INTRO_MS } from './config/modes/legend-match';
import type { RHYTHM_MODES } from './config/modes/rhythm-timing';
import type { RUN_BOSS_HP } from './config/modes/rogue-floors';
import type { DIFFICULTIES } from './config/shared/difficulty-levels';
import type { ACTIONS } from './config/shared/keyboard-keys';
import type { TOOLS } from './config/shared/tool-prices';
import type { ACHIEVEMENTS } from './content/achievements';
import type { BOSSES, THROWABLES } from './content/bosses';
import type { DOOR_REWARDS, FLOOR_CURSES, RELICS, ROOMS, UPGRADES } from './content/cards';
import type { FUSIONS } from './content/fusions';
import type { WORKSHOP } from './content/climb';
import type { ICONS } from './content/icons';
import type { MODES } from './content/modes';
import type { TOPICS } from './content/topics';
import type { PATCH_TAGS } from './content/patches';
import type { PRANKS } from './content/pranks';
import type { ITEMS } from './content/recipes';
import type { SHOP_GOODS } from './content/shop';

// ---------- ключи таблиц ----------
export type Action = keyof typeof ACTIONS;
export type DifficultyKey = keyof typeof DIFFICULTIES;
export type FloorSet = keyof typeof RUN_BOSS_HP; // насколько круто растут этажи забега
export type LegendKey = keyof typeof LEGEND_INTRO_MS;
export type RhythmMode = keyof typeof RHYTHM_MODES;
export type ToolKey = keyof typeof TOOLS;
export type ThemeKey =
  | 'circus'
  | 'city'
  | 'jungle'
  | 'island'
  | 'tower'
  | 'ocean'
  | 'cave'
  | 'castle'
  | 'club'
  | 'arena'
  | 'peak'
  | 'editor'; // цвета в app/canvas/scenery/themes
export type PatchTag = keyof typeof PATCH_TAGS;
export type AchievementId = keyof typeof ACHIEVEMENTS;
export type BossKey = keyof typeof BOSSES;
export type ThrowKind = keyof typeof THROWABLES;
export type TrickKind = ThrowKind | 'swap'; // приём на засечке: те же пакости, что в предметах, и подмена Гада
export type UpgradeId = keyof typeof UPGRADES;
export type RelicId = keyof typeof RELICS;
export type FusionId = keyof typeof FUSIONS;
export type SouvenirId = ToolKey | 'cat';
export type RoomType = keyof typeof ROOMS;
export type RewardKind = keyof typeof DOOR_REWARDS;
export type FloorCurse = keyof typeof FLOOR_CURSES;
export type WorkshopId = keyof typeof WORKSHOP;
export type IconKey = keyof typeof ICONS;
export type ModeKey = keyof typeof MODES;
export type TopicKey = keyof typeof TOPICS;
export type TopicChoice = TopicKey | 'random';
export type PrankKind = keyof typeof PRANKS;
export type IngredientKey = keyof typeof ITEMS;
export type GoodKind = keyof typeof SHOP_GOODS;
export type TrackKey =
  | 'retro'
  | 'jungle'
  | 'sea'
  | 'mine'
  | 'boss'
  | 'rhythm'
  | 'bongos'
  | 'circus'
  | 'tribe'
  | 'shanty'
  | 'anvil'
  | 'drop'
  | 'throne';

// ---------- поле и фигуры ----------
// null, цвет, 'junk', 'water' и другие особые клетки или 'rb' + цвет у радужной; 'gl' + клетка у склеенной кремом, 'pt' + клетка у окаменевшей
export type Cell = string | null;
export type Grid = Cell[][];
export type Point = [x: number, y: number];
export type Matrix = number[][];
export type ElementKind = 'ice' | 'sand' | 'lava';
export type Resource = 'S' | 'I' | 'Y';
export type Cost = Partial<Record<Resource, number>>;

export interface Piece {
  m: Matrix; // 0 пусто, 1 клетка, 2 радужная клетка
  t: number; // номер в SHAPES, −1 у динамита
  s: number; // поворот 0…3
  c: string; // цвет или вид клетки
  x: number;
  y: number;
  mark: number; // какая клетка радужная, −1 если никакая
  el: ElementKind | null;
  tnt?: boolean;
  prank?: PrankKind | null;
  isStone?: boolean; // Гранит: окаменеет, когда ляжет
  isBoxed?: boolean; // Гад: едет в закрытой коробке
}

// ---------- таблицы ----------
export interface Rules {
  name: string;
  icon: IconKey;
  startLevel: number;
  rowsPerLevel: number;
  accel: number;
  boss: {
    hp: number;
    pace: number;
    speed: number;
    notches: number;
    throwMs: number;
    junkMs: [weak: number, strong: number];
  };
  run: { lives: number; garbage: number; rising: number; score: number; floors: FloorSet; bossHp?: number };
  prankPace?: number;
  shop?: number;
  hardJunk?: boolean;
  steal?: boolean;
  cursed?: boolean;
  rage?: boolean;
}

export interface Tool {
  name: string;
  pic: IconKey;
  color?: string;
  cost: Cost;
  runOnly?: boolean; // только сувениром в забеге
}

export type Question = string[]; // вопрос, верный ответ, три неверных
export type Recipe = string[]; // название, ряды сетки, иконка и, если есть, цвет материала

// режим: карточка главного меню
export interface Mode {
  name: string;
  info: string;
  theme: ThemeKey;
  isPure?: boolean; // только фигуры, ряды и уровни: без крафта, взрывов, радуги, комбо и T-spin
  track: TrackKey;
  music: string;
}

// тема вопросов
export interface Topic {
  name: string;
  info: string;
  stars: number;
  theme: ThemeKey;
  track: TrackKey;
  music: string;
  pool: Question[] | Recipe[];
  title: string; // над вопросом
}

export interface Boss {
  name: string;
  theme: ThemeKey;
  track: TrackKey;
  hp: number;
  tricks: TrickKind[]; // чем бьёт на засечках здоровья
  items: ThrowKind[]; // что изредка кидает
  line: string;
  phase: BossPhase;
}
// вторая фаза: новое правило поля
export interface BossPhase {
  name: string;
  rule: string; // что меняется
  help: string; // как с этим жить
  brief?: string; // правило в двух словах, для плашки призрака
  icon: ThrowKind;
}

export interface Throwable {
  name: string;
  text: string;
  wide?: number;
  ms?: number;
}

export type AchievementScope = 'game' | 'fight' | 'shop' | 'total';
export interface Achievement {
  name: string;
  text: string;
  need: number;
  scope: AchievementScope;
  opens: UpgradeId | RelicId;
}

export interface Patch {
  version: string;
  date?: string;
  title: string;
  short?: string[]; // пункты на кнопке в меню
  changes: Partial<Record<PatchTag, string[]>>;
}

export interface Upgrade {
  name: string;
  build?: string;
  icon: IconKey;
  max: number;
  rare?: boolean;
  souvenir?: SouvenirId; // про этот сувенир: без него не выпадает, а взятая спит
  text(level: number): string;
}
export interface Relic {
  name: string;
  build?: string;
  icon: IconKey;
  text: string;
  souvenir?: SouvenirId;
  legendary?: boolean; // дороже и попадается реже остальных редких
}
// две редкие в одной, см. content/fusions
export interface Fusion {
  name: string;
  icon: IconKey;
  parts: [RelicId, RelicId];
  text: string;
}
export interface Good {
  name: string;
  icon: IconKey;
  text: string;
}
export interface Trophy {
  name: string;
  spin: ThrowKind;
  text: string;
}
export interface Room {
  name: string;
  icon: IconKey;
  kind?: string;
  text(floor: number, floors?: FloorSet): string;
}
export interface Prank {
  name: string;
  text: string;
  icon: IconKey;
  pieces: number;
  reward?: number;
}
export interface ClimbStep {
  name: string;
  text: string;
  change(rules: Required<Rules>): void;
}
export interface WorkshopItem {
  name: string;
  icon: IconKey;
  cost: number[];
  text(level: number): string;
}

// ---------- выбор карточки ----------
export interface ChoiceOption {
  icon: IconKey;
  name: string;
  text: string;
  kind?: string;
  note?: string;
  rare?: boolean;
  legendary?: boolean;
  isFusion?: boolean;
  level?: number;
  max?: number;
  price?: number;
  pick(): void;
}
export interface Choice {
  title: string;
  text: string;
  options: ChoiceOption[];
  reroll?(): ChoiceOption[];
  skip?(): void;
  skipText?: string;
}

// UPGRADER: что ставят и что хотят получить
export type UpgradeTarget = { kind: 'card'; id: UpgradeId } | { kind: 'relic'; id: RelicId };
export type Stake = UpgradeTarget | { kind: 'souvenir'; id: SouvenirId };
export interface Attempt {
  stage: 'spin' | 'done';
  chance: number;
  roll: number; // 0…1: место стрелки на круге, до chance удача
  isWon: boolean;
  stakes: Stake[];
  levels: Partial<Record<UpgradeId, number>>; // какими были поставленные причмочки
  resources: number;
  bonus: UpgradeTarget | null; // что выпадет вместе с целью, решено при запуске
}
export type RiskKey = 'calm' | 'bold' | 'allIn';
export interface Risk {
  name: string;
  text: string;
  bonus: UpgradeTarget['kind'] | null;
}
export interface Machine {
  shelf: UpgradeTarget[];
  stakes: Stake[];
  portions: number; // порций ресурсов в ставке
  target: UpgradeTarget | null;
  risk: RiskKey;
  triesLeft: number;
  attempt: Attempt | null;
  leave: () => void; // куда идём из машины
}

// голос босса
export type VoiceMood = 'windup' | 'throw' | 'hurt' | 'laugh';

// ---------- состояние ----------
export type GameState = 'idle' | 'play' | 'quiz' | 'aim' | 'choice' | 'pause' | 'over';

export interface HeldPiece {
  t: number;
  mark: number;
  el: ElementKind | null;
  isStone?: boolean;
}

export interface Game {
  state: GameState;
  mode: ModeKey;
  topic: TopicKey | null; // о чём спрашивают в этой партии; null: вопросов нет
  theme: ThemeKey;
  grid: Grid; // 20 рядов по 10 клеток
  piece: Piece;
  queue: Piece[];
  bag: number[];
  held: HeldPiece | null;
  canHold: boolean;
  holds: number; // сколько раз уже обменяли эту фигуру
  pieces: number;
  rainbowDry: number;
  fallTime: number;
  combo: number; // фигур подряд, которые убрали ряд или взорвали группу
  dryMoves: number;
  cleared: number; // сколько рядов и взрывов принесла последняя фигура
  blasted: boolean; // был ли цветной взрыв
  lastSpin: boolean; // последним был поворот, нужно для T-spin
  score: number;
  lines: number;
  level: number; // уровень скорости, см. rules/difficulty
  baseLevel: number;
  levelFrom: number;
  best: { common: number; classic: number }; // у «Классики» свой рекорд: бонусов в ней нет
}

export interface Landing {
  piece: Piece | null;
  depth: number;
  time: number;
  moves: number;
}

export type CraftCell = IngredientKey | null;
interface CraftBase {
  name: string;
  shape: string;
  pic: IconKey;
  color?: string;
  cells: CraftCell[];
}
// missing: угадать спрятанный ингредиент, full: собрать рецепт целиком
export type Craft =
  | (CraftBase & { mode: 'missing'; gone: IngredientKey; choices: IngredientKey[] })
  | (CraftBase & {
      mode: 'full';
      placed: CraftCell[];
      items: IngredientKey[];
      selected: IngredientKey | null;
    });

export interface Quiz {
  enabled: boolean;
  locked: boolean; // на фигуре замок
  pending: Action | null; // действие, которое ждёт ответа
  deck: (Question | Recipe)[];
  title: string; // над вопросом: тема
  question: string;
  options: string[];
  solution: string | null;
  craft: Craft | null;
  isAsked: boolean; // вопрос для этой фигуры уже выпал
  waited: number; // сколько мс фигура уже ждала ответа на опоре
  dry: number;
  streak: number;
  slowLeft: number; // мс замедления за серию
  missed: boolean; // фигура только что легла с замком, штраф перед новой
  skipsInRow: number; // пропусков подряд, любой ответ обнуляет
  skipped: number; // пропусков за партию
  hasteLeft: number; // мс ускорения за пропуск
}

export interface Tools {
  charges: Partial<Record<SouvenirId, number>>; // БОСС РАШ
  stock: Record<Resource, number>;
  change: number; // накопленная дробная часть дохода, 0…1
  bag: Resource[];
  aim: { x: number; y: number } | null;
}

export interface Rhythm {
  pos: number | null; // что сейчас слышно; null, пока песня не идёт
  bar: number; // с какого такта продолжить
  combo: number;
  misses: number; // промахов подряд
  scored: number | null; // метка, за которую комбо уже выросло
  seen: number; // до какого места удары уже обработаны
  lastFall: number;
  lockAt: number | null; // когда закрепить лежащую фигуру
  mute: number; // до какого места нажатия не считаются
}

export interface BossItem {
  kind: ThrowKind;
  wide: number;
  col: number;
  y: number;
  phase: 'toss' | 'fall' | 'back';
  t: number;
  turn: number;
  from: number; // где стоял босс, когда бросал
  caught: boolean; // щупальце вернёт его само
  side?: number; // куда отбит: −1, 0, 1
  hits?: boolean; // попадёт ли в босса
}
export interface BossNumber {
  text: string;
  color: string;
  t: number; // сколько мс уже видна
  dx: number;
}

// бои с легендарными боссами: свой движок (arena), поэтому game во время них стоит в idle
export interface LegendMatch {
  choice: 'rush' | LegendKey | null; // выбор на экране «Битвы»; null: выбран обычный босс
  isRush: boolean;
  round: number; // какой по счёту в БОСС РАШ
  key: LegendKey | null; // с кем бой; null: боя нет
  logic: Legend | null;
  battle: AnyBattle | null;
  stage: 'intro' | 'fight' | 'outro' | 'over';
  left: number; // мс до конца заставки или концовки
  isPaused: boolean;
  isRun: boolean; // бой на этаже рогалика: есть сердца, после боя забег идёт дальше
  move: LegendMove;
  clock: { now: LegendRecord | null; past: LegendRecord[] }; // снимки для «Часов»: now этого хода, past прошлых
}

// что уже случилось за этот ход, для причмочек
export interface LegendMove {
  hasHit: boolean; // боссу досталось
  lines: number; // сколько рядов собрано последней очисткой
  rainbows: string[]; // радужные клетки из собранных рядов: какой цвет унесут, пусто: самый частый
  isTwist: boolean; // T-spin
  isStick: boolean; // легла палка
  isSaved: boolean; // снимок этого хода уже в прошлом
}

// бой и всё, что ход меняет в забеге
export interface LegendRecord {
  battle: BattleSnapshot;
  game: Pick<Game, 'combo' | 'dryMoves' | 'lines' | 'rainbowDry'>;
  run: Pick<Run, 'hasHit' | 'quietPieces' | 'made' | 'fury' | 'furyLeft' | 'furyBlasts'>;
}

export interface BossFight {
  key: BossKey | null; // кто сейчас дерётся, null вне боя
  mode: 'campaign' | 'run' | BossKey;
  round: number; // какой по счёту в БОСС РАШ
  hp: number;
  maxHp: number;
  timer: number; // мс до броска
  items: BossItem[];
  lastItem: ThrowKind | null;
  lastCol: number;
  curses: Partial<Record<ThrowKind, number>>; // пакости на время: вид → сколько мс осталось
  slippery: number; // сколько фигур ещё скользят
  bombLeft: number; // сколько фигур до взрыва
  numbers: BossNumber[]; // всплывающие цифры урона
  x: number; // где стоит: −1 слева, 0 по центру, 1 справа
  lane: number; // куда идёт
  laneLeft: number;
  shake: number;
  springReady: boolean;
  dying: boolean;
  finished: boolean;
  extra: TrickKind | null; // чужой приём в «Сговоре»
  thrown: number; // сколько предметов бросил за бой
  missed: boolean; // упал ли на поле хоть один предмет
  junkLeft: number; // мс до мусорного ряда снизу
  pieceMs: number; // сколько уже в игре текущая фигура, обмен через Hold счёт не сбрасывает
  pieceSeen: number; // game.pieces, для которой идёт счёт
  stallTold: boolean; // уже предупредили, что тянуть невыгодно
  notchesPassed: number; // сколько засечек здоровья уже пройдено
  tricksDue: number; // сколько приёмов ждут очереди
  trick: { kind: TrickKind; left: number } | null; // что готовит и сколько мс осталось
  trickRest: number; // мс до следующей подготовки
  lastTrick: TrickKind | null;
  isSecondPhase: boolean;
  summon: Summon | null; // Король: чей призрак сейчас на поле
  summonRest: number; // мс до следующего
  summoned: BossKey[]; // кто уже приходил, по порядку
  root: Root | null;
  rootRest: number; // мс до следующего корня
  lastRoot: number; // в каком столбце был прошлый
  theft: Theft | null;
  theftRest: number; // мс до следующей кражи
  grab: Tentacle | null;
  grabRest: number; // мс до следующего захвата
  lastGrab: number; // какой столбец хватал в прошлый раз
  boxIn: number; // Гад: через сколько новых фигур в «Дальше» придёт коробка
  lastQueued: Piece | null; // последняя в «Дальше»: сменилась, значит пришла новая
  isBoxSeen: boolean; // коробка в этом бою уже открывалась
  shorted: Partial<Record<ToolKey | 'hold', number>>; // Вольт: что отключено и на сколько мс
  swap: { piece: Piece; left: number; isDone: boolean } | null; // Гад: фигура в очереди, помеченная или уже подменённая
}

// призрак павшего босса: пришёл, его правило работает, тает
export interface Summon {
  key: BossKey;
  stage: 'wait' | 'active' | 'fade';
  left: number; // мс до конца стадии
}
// корень Баобабыча: cells клеток уже выросло, следующая через left мс
export interface Root {
  col: number;
  cells: number;
  left: number;
}
// кража Бабиздюли: warn тянется к Hold, away держит фигуру у себя
export interface Theft {
  stage: 'warn' | 'away';
  left: number; // мс до кражи или до возврата
  rows: number; // сколько рядов убрано с кражи
  piece: HeldPiece | null;
}
// щупальце Спрута: готовится, держит столбец, уползает
export interface Tentacle {
  col: number;
  stage: 'warn' | 'hold' | 'leave';
  left: number; // мс до следующей стадии
  damage: number; // сколько урона получил босс за этот захват
  holdMs: number; // на сколько хватает
}

export interface Goal {
  label: string;
  need: number;
  left?: number; // «Осада»: сколько мс осталось
  done?: number; // «Разминка»: сколько особых ходов сделано
}
export type ShelfItem = { price: number } & (
  { kind: 'card'; id: UpgradeId } | { kind: 'relic'; id: RelicId } | { kind: GoodKind }
);
export interface Snapshot {
  grid: Grid;
  t: number;
  mark: number;
  element: ElementKind | null;
  score: number;
  lines: number;
  room: number;
}

export interface Run {
  active: boolean;
  floor: number;
  room: number;
  level: DifficultyKey;
  phase: 'start' | 'room' | 'done' | 'boss';
  type: RoomType | null;
  goal: Goal | null;
  reward: RewardKind | null;
  lives: number;
  bosses: BossKey[];
  legends: LegendKey[]; // этажи после Короля; пусто, пока до них не дошли
  cards: Partial<Record<UpgradeId, number>>; // причмочка → уровень
  souvenirs: SouvenirId[]; // предметы крафта и кот
  relics: RelicId[];
  fusions: FusionId[]; // какие пары из relics сплавлены
  trophies: BossKey[];
  curse: FloorCurse | null;
  crafted: number; // сколько предметов потрачено, для кузни
  made: number; // сколько фигур выдано, для заначки палок
  umbrellaUsed: boolean;
  loopUsed: boolean; // «Петля» уже отмотала в этой комнате
  isRewound: boolean; // фигура после отмотки ещё не легла, для «Дежавю»
  hasHit: boolean; // босса в этом бою уже били, для «С ноги»
  quietPieces: number; // фигур подряд без урона, для «Злопамятности»; −1: урон был, а фигура ещё не легла
  calmLeft: number; // «Отдышаться»: сколько мс ещё падать медленнее
  shelf: ShelfItem[]; // товары в открытой лавке
  shopDry: number; // этажей подряд без лавки
  heartsBought: number;
  sawUpgrader: boolean; // дверь с машиной уже предлагали
  climb: boolean; // забег в «Подъёме»
  step: number;
  rules: Required<Rules> | null; // правила ступени вместо DIFFICULTIES
  shards: number; // заработано за этот забег
  freeRolls: number; // бесплатных замен на этаже
  breathUsed: boolean;
  siege: number;
  risingLeft: number;
  linesAt: number;
  smashed: number; // клеток разбито взрывами в этой комнате
  history: Snapshot[]; // снимки для часов
  acornAt?: number; // с какого ряда жёлудь считает следующие 8
  fury: number; // 0…100
  furyLeft: number;
  furyBlasts: number; // сколько фигур ещё взорвётся
  junkRaised: number; // мусорных рядов поднято, для «Моли»
  hardJunkRaised: number; // то же для «Крепкого мусора»
  startedAt: number;
  workshop: Climb['levels'] | null; // мастерская на начало забега: купленное потом ждёт следующего
  checkpoint: Checkpoint | null; // null, пока забег ни разу не сохранён
}

// что уже случилось на этом этаже и не должно повториться после загрузки
export interface Checkpoint {
  paid: number; // до какого run.shards осколки уже выданы
  claimed: string[]; // что уже засчитано в достижения
  rolls: Record<string, number[]>; // какие случайные числа выпали наградам
}

// забег на начало этажа, см. mechanics/run/run-save
export interface SavedRun {
  version: number;
  run: Omit<Run, LiveRunKey>;
  game: Pick<Game, SavedGameKey>;
  tools: Pick<Tools, 'stock' | 'change' | 'bag'>;
  cat: Cat;
  spins: number; // T-spin за партию, для достижения
  elapsedMs: number;
  checkpoint: Checkpoint;
}
// живёт только внутри комнаты или восстанавливается само
export type LiveRunKey =
  | 'active'
  | 'phase'
  | 'type'
  | 'goal'
  | 'reward'
  | 'shelf'
  | 'history'
  | 'rules'
  | 'startedAt'
  | 'checkpoint';
export type SavedGameKey =
  'score' | 'lines' | 'pieces' | 'piece' | 'queue' | 'bag' | 'held' | 'rainbowDry' | 'combo' | 'dryMoves';

export interface Cat {
  x: number;
  dir: number;
  mood: 'walk' | 'sit' | 'eat';
  moodLeft: number;
  step: number;
  mischief: number;
  fish: number;
  linesAt: number;
}

export interface PrankState {
  next: PrankKind | null; // next и warn это предупреждение
  warn: number;
  kind: PrankKind | null;
  left: number; // сколько фигур осталось
  wait: number;
  sway: number;
  steps: number;
}

export interface Progress {
  done: Partial<Record<AchievementId, boolean>>;
  count: Partial<Record<AchievementId, number>>;
  phases: BossKey[]; // чью вторую фазу уже видел: объяснение только в первый раз
  fusions: FusionId[]; // какие сплавы уже собирал: рецепт виден в обучении
}

export interface Climb {
  shards: number;
  open: number;
  step: number;
  best: number;
  levels: Partial<Record<WorkshopId, number>>;
}

export interface Input {
  dirs: Action[];
  dasTime: number;
  shifts: number;
  dasPause: number;
  soft: boolean;
  softTime: number;
  waitingFor: Action | null;
}

export type Binds = Record<Action, string[]>;
export interface Settings {
  music: boolean;
  sounds: boolean;
  musicVolume: number;
  audioShift: number;
  rhythmMode: RhythmMode;
  das: number;
  arr: number;
  sdf: number;
  dcd: number;
  binds: Binds;
  quizTopic: TopicChoice; // тема «Вопросов»
  quizLevel: DifficultyKey; // сложность «Вопросов»
  bossLevel: DifficultyKey; // сложность битв
  runLevel: DifficultyKey; // сложность рогалика
  bossWins: Partial<Record<BossKey, number>>; // побеждённые по отдельности: ключ → номер сложности
}
