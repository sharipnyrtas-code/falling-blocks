/** Хранитель времени: легендарный босс, пока только на стенде /bosses.html */
import { PIECE } from '../shared/piece-shapes';

export const KEEPER = {
  hp: 360,
  field: { width: 10, height: 20 },
  fallMs: [500, 380], // пауза падения на клетку, по фазам
  dialMoves: 4, // делений на циферблате; число есть и в тексте фаз, рисунок рассчитан на четыре
  ghostHealthShare: 0.5, // с какой доли здоровья из часов выходит призрак
  echoPrepMoves: 2, // ходов от боя часов до падения эха; число есть и в тексте фазы
  ghostRestMoves: 4, // передышка: столько ходов часы не пишут после круга призрака; число есть и в тексте фазы
  replayPause: { minMs: 110, maxMs: 420 }, // повтор хода: пауза между движениями
  // столько бой ждёт анимацию
  strikeMs: 1500, // бой часов: выбор эха
  rewindMs: 1100, // стрелки отматываются перед повтором
  openMs: 2400, // корпус раскрывается: вторая фаза
  copy: {
    look: '#a9cfc6', // выцветший цвет: видно, какие блоки поставило прошлое
    hardenMs: 380,
    fallMs: 260,
    breakMs: 460,
    damageShare: 2, // во сколько раз ряды копии бьют сильнее обычных; в тексте фазы «вдвойне»
  },
};

// ---------- готовые ситуации стенда ----------
// ход для записи: фигура, сколько раз повёрнута по часовой и её самый левый столбец
export interface SampleMove {
  t: number;
  turns: number;
  column: number;
}
const stick: SampleMove = { t: PIECE.I, turns: 1, column: 9 },
  square: SampleMove = { t: PIECE.O, turns: 0, column: 0 },
  corner: SampleMove = { t: PIECE.L, turns: 3, column: 5 },
  hill: SampleMove = { t: PIECE.T, turns: 0, column: 3 };

const repeat = (row: string, rows: number) => Array<string>(rows).fill(row);

// Поле рисуется снизу, буквы это цвета фигур, # мусор. turn: который ход уже повторяет призрак
export const KEEPER_SCENES = {
  well: {
    rows: ['OOTT..JJL.', 'OOST..JLL.', 'ZSSLLLIIO.', 'ZZSLTTTOO.'],
    moves: [hill, square, stick, corner],
    chosen: 2,
    queue: [PIECE.O, PIECE.T],
  },
  outplay: {
    rows: [
      ...repeat('........JJ', 6),
      ...repeat('........LL', 7),
      '..TTTZZSJJ',
      '..LTZZSSJJ',
      '..LLLOOTII',
      '..IIIOOTTI',
    ],
    moves: [square, stick, hill, corner],
    turn: 0,
    queue: [PIECE.O, PIECE.O, PIECE.L],
  },
  tower: {
    rows: [
      ...repeat('OO........', 5),
      ...repeat('LL........', 6),
      'TTTJJ.LLZZ',
      'STJJJ.LZZO',
      'SSIII.LSSO',
      'ZSOOT.TTSS',
    ],
    moves: [hill, corner, square, { t: PIECE.S, turns: 0, column: 6 }],
    queue: [PIECE.I, PIECE.T],
  },
  forecast: {
    rows: ['J.......LL', 'JJJ....SSL'],
    moves: [hill, { t: PIECE.O, turns: 0, column: 1 }, stick, corner],
    turn: 1,
    queue: [PIECE.I, PIECE.T],
  },
  cramped: {
    rows: [...repeat('ZZ........', 15), 'ZZT....JJJ', 'ZZTT..OOLJ', 'ZZTSS.OOLL', 'ZZSS.IIITT'],
    moves: [hill, square, stick, corner],
    chosen: 1,
    queue: [PIECE.T, PIECE.L],
  },
  swap: {
    rows: ['JJ......LL', 'JOO.TTTLLL'],
    moves: [hill],
    queue: [PIECE.S, PIECE.O],
  },
};

// вкладка «Облик»
export const KEEPER_SHOWCASE = [
  {
    rows: ['.......J..', 'OO.....JJJ', 'OOT..SSLL.', 'ZTTTSSZZL.', 'ZZLLLOOIL.', 'JZLTTOOII.'],
    moves: [hill, corner, stick, square],
    chosen: 2,
    queue: [PIECE.T, PIECE.O, PIECE.S],
  },
  {
    rows: ['T.......SS', 'TT.....SSL', 'TZZ..JLLLL', '.OOZZJJJII', '.OOLLLTTTI', '.SSLZZJTOO'],
    moves: [square, { t: PIECE.J, turns: 1, column: 3 }, stick, hill],
    turn: 1,
    queue: [PIECE.L, PIECE.I, PIECE.S],
  },
];
