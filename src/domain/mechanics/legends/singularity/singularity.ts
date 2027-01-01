/** Сингулярность: правила боя, собранные из механик арены */
import type { Point } from '../../../types';
import { SINGULARITY } from '../../../config/modes/legend-singularity';
import { LEGEND_NAMES } from '../../../content/legends';
import { after, emit } from '../../../arena/battle';
import { canAdvance } from '../../../arena/flight';
import { type Legend, phaseByHealth } from '../../../arena/legend';
import type { QueuedPiece } from '../../../arena/piece-queue';
import { placeCore } from '../../../arena/mechanics/core-body';
import { circleEntry, randomEntry } from '../../../arena/mechanics/entry-order';
import { openRescue, tickRescue } from '../../../arena/mechanics/entry-rescue';
import { isFlyBy } from '../../../arena/mechanics/fly-by';
import { driftToAxis } from '../../../arena/mechanics/pull-in';
import { settle } from './singularity-damage';
import { playerAct } from './singularity-player';
import { SCENES } from './singularity-scenes';
import { showcase } from './singularity-showcase';
import { SINGULARITY_SOUVENIRS } from './singularity-souvenirs';
import type { SingularityBattle } from './singularity-state';
import {
  LAST_PHASE,
  blink,
  dropThreat,
  grow,
  planThreat,
  stageOf,
  swallowFlyBy,
  takeTurn,
} from './singularity-threats';
import { TRICKS } from './singularity-tricks';

const { phases, extras, ms, damage, maxRepeats, knownEntries } = SINGULARITY;

const PHASE_TEXTS = [
  {
    name: 'Притяжение',
    rule: 'Фигуры летят к кубу по кругу: сверху, справа, снизу, слева.',
    help: `Заполни грань и жми F: ${damage.face} урона. А закроешь весь контур с углами, он рванёт сам, и это уже ${damage.shell}.`,
  },
  {
    name: 'Вдох',
    rule: 'Обход то и дело разворачивается. Набрав воздуха, куб сдвигает все блоки к себе.',
    help: 'Перед вдохом фигуру сносит к середине: бросай сразу. Сдвиг может сам закрыть дыру.',
  },
  {
    name: 'Голод',
    rule: 'Стороны случайны, видны три ближайшие. Куб ест блоки с одной грани и лечится.',
    help: 'Дострой грань, где раскрылась пасть, и он подавится. Не успеваешь: разряди её или оставь пустой.',
  },
  {
    name: 'Вращение',
    rule: 'Куб поворачивается на четверть вместе со всей постройкой. Входы остаются на месте.',
    help: 'Стрелки предупреждают за две фигуры. Представь, что окажется у входа после поворота.',
  },
  {
    name: 'Горизонт',
    rule: 'Куб вырос, до края стало на клетку меньше, и вдыхает он чаще.',
    help: 'Высоко не строй. Береги заряд: Q или E спасут, когда вход занят.',
  },
];

// сторона входа новой фигуры в «Дальше»
function dress(battle: SingularityBattle, piece: QueuedPiece) {
  const { order, reverseEvery } = stageOf(battle),
    { course } = battle;
  if (order === 'random') {
    piece.dir = randomEntry(course, maxRepeats);
    piece.isDirHidden = true;
    return;
  }
  const { dir, isReversed } = circleEntry(course, reverseEvery);
  piece.dir = dir;
  if (isReversed) emit(battle, { kind: 'courseReversed', step: course.step, pieceId: piece.id });
}

function resolve(battle: SingularityBattle, placed: Point[]) {
  if (!extras.flyBy || battle.fed > 0 || !isFlyBy(battle.field, placed)) {
    settle(battle, placed, () => takeTurn(battle));
    return;
  }
  swallowFlyBy(battle, placed, () => takeTurn(battle));
}

// Последняя стадия начинается не по здоровью, а когда кончится отсчёт до роста
function duePhase(battle: SingularityBattle) {
  const { threat } = battle;
  if (threat?.kind === 'grow' && threat.left <= 0) return LAST_PHASE;
  return Math.min(LAST_PHASE - 1, phaseByHealth(singularity.phases, battle));
}

function enterPhase(battle: SingularityBattle) {
  Object.assign(battle, { threatStep: 0, rest: stageOf(battle).firstCalmMoves });
  battle.course.made = 0;
  if (battle.phase === LAST_PHASE) {
    grow(battle);
    return;
  }
  dropThreat(battle);
  after(battle, ms.phase);
}

function beforeSpawn(battle: SingularityBattle) {
  // после динамита глаз и угроза ждут дальше: ход был не их
  if (!battle.isFree) {
    blink(battle);
    planThreat(battle);
  }
  if (!battle.charge || !openRescue(battle, ms.rescue)) return;
  emit(battle, { kind: 'rescueOpened', piece: battle.queue.next[0], dirs: battle.rescue!.dirs });
}

function tick(battle: SingularityBattle, dt: number) {
  if (tickRescue(battle, dt)) emit(battle, { kind: 'rescueClosed', isSaved: false });
  const { flyer, field, core, threat } = battle;
  if (!flyer || threat?.kind !== 'inhale' || !extras.drift || !canAdvance(field, flyer)) return;
  battle.driftTime += dt;
  if (battle.driftTime < SINGULARITY.driftPauseMs) return;
  battle.driftTime = 0;
  const from = { ...flyer };
  if (driftToAxis(field, core, flyer)) emit(battle, { kind: 'drifted', from, to: { ...flyer } });
}

export const singularity: Legend<SingularityBattle> = {
  key: 'singularity',
  name: LEGEND_NAMES.singularity,
  line: 'Всё возвращается ко мне.',
  hp: SINGULARITY.hp,
  size: SINGULARITY.field,
  phases: PHASE_TEXTS.map((texts, i) => ({ ...texts, from: phases[i] })),
  steering:
    'Стрелки поперёк полёта двигают, по полёту ускоряют, навстречу поворачивают. Фигуру, пущенную мимо, куб втянет, подлечится и дёрнет к себе все блоки. Потом он ненадолго сыт.',
  powers: {
    power: `разрядить готовые грани, по ${damage.face} урона за каждую`,
    powerLeft: 'впустить фигуру с соседнего края против часовой, нужен заряд',
    powerRight: 'то же по часовой',
  },
  extra: () => ({
    core: SINGULARITY.core,
    course: { step: 1, last: 'right', repeats: 0, made: 0 },
    eye: null,
    eyeRest: SINGULARITY.eye.restMoves,
    charge: 0,
    marks: 0,
    threat: null,
    threatStep: 0,
    rest: 0,
    rescue: null,
    driftTime: 0,
    fed: 0,
  }),
  setup: battle => placeCore(battle.field, battle.core),
  dress,
  fallMs: battle => SINGULARITY.fallMs[battle.phase],
  act: playerAct,
  tick,
  spawned(battle) {
    battle.driftTime = 0;
    for (const piece of battle.queue.next.slice(0, knownEntries)) piece.isDirHidden = false;
  },
  resolve,
  beforeSpawn,
  duePhase,
  enterPhase,
  souvenirs: SINGULARITY_SOUVENIRS,
  showcase,
  tricks: TRICKS,
  scenes: SCENES,
};
