/** Магнитуда: босс, который переворачивает гравитацию */
import { MAGNITUDE, MAGNITUDE_LOOKS, MAGNITUDE_MS as MS } from '../../../config/modes/legend-magnitude';
import { LEGEND_NAMES } from '../../../content/legends';
import { plural } from '../../../common/utils';
import { after, emit } from '../../../arena/battle';
import { opposite } from '../../../arena/direction';
import type { Legend } from '../../../arena/legend';
import { clearRowsWithStrips } from '../../../arena/mechanics/gray-strip';
import { swingPickaxe } from '../../../arena/mechanics/pickaxe';
import { aimQueue, createSchedule, setPace } from '../../../arena/mechanics/turn-schedule';
import { MAGNITUDE_SOUVENIRS } from './magnitude-souvenirs';
import { magnitudeScenes, showcase } from './magnitude-scenes';
import { magnitudeTricks } from './magnitude-tricks';
import {
  type MagnitudeBattle,
  finishMove,
  isWarning,
  refreshHoles,
  refreshThreat,
  releasePin,
} from './turn-poles';

export type { MagnitudeBattle, MagnitudeEvent } from './turn-poles';

const [calm, sticky] = MAGNITUDE.phases;
const everyPieces = (count: number) => plural(count, 'фигуру', 'фигуры', 'фигур');

function usePickaxe(battle: MagnitudeBattle) {
  if (!battle.pickaxes || !battle.flyer) return;
  // с сувениром удар шире, а лишнее бьёт босса «Заточкой»
  const reach = battle.perks?.pickaxeReach() ?? undefined,
    broken = swingPickaxe(battle.field, battle.flyer, reach);
  if (!broken.length) return;
  battle.pickaxes--;
  for (const block of broken) emit(battle, { kind: 'picked', block });
  battle.perks?.picked(battle, broken);
  if (battle.status !== 'play') return;
  refreshThreat(battle, true);
  after(battle, MS.pickaxe);
}

export const magnitude: Legend<MagnitudeBattle> = {
  key: 'magnitude',
  name: LEGEND_NAMES.magnitude,
  line: 'Вверх, вниз… Мне всё равно. А тебе?',
  hp: MAGNITUDE.hp,
  size: MAGNITUDE.field,
  phases: [
    {
      name: 'Два полюса',
      from: calm.from,
      rule: `Через ${everyPieces(calm.piecesPerTurn)} полюса меняются: вся постройка улетает к другой стене, и фигуры летят в другую сторону. Перед этим каждая дырка под блоком забивается мусором.`,
      help: 'В дырках копятся опилки, за две фигуры до смены они задрожат. Открой дырки или закрой ряд, а верх держи ровным. Серая полоса сама не исчезнет: собери ряд рядом с ней, и она треснет.',
    },
    {
      name: 'Залипание',
      from: sticky.from,
      rule: `Полюса меняются через ${everyPieces(sticky.piecesPerTurn)}. Отмеченный блок залипает и остаётся у стены, а постройка улетает без него.`,
      help: 'После первой же фигуры он отлипнет и полетит за постройкой по своему столбцу. Оставь ему место в ряду, и он сам его закроет.',
    },
  ],
  steering:
    '← и → двигают. Фигура летит вниз: ↓ ускоряет, ↑ поворачивает. Летит вверх: наоборот, ↑ ускоряет, ↓ поворачивает.',
  powers: { power: `кирка разбивает ближайший блок на пути фигуры, на бой их ${MAGNITUDE.pickaxes}` },
  extra: () => ({
    schedule: createSchedule('down', calm.piecesPerTurn, opposite),
    holeKind: MAGNITUDE.holes,
    holes: [],
    pin: null,
    pickaxes: MAGNITUDE.pickaxes,
  }),
  fallMs: battle => MAGNITUDE.fallMs[battle.phase],
  act(battle, action, isRepeat) {
    if (action !== 'power') return false;
    if (!isRepeat) usePickaxe(battle);
    return true;
  },
  // после обмена с Hold стрелки у очереди другие
  tick: battle => aimQueue(battle.queue, battle.schedule, true),
  resolve(battle) {
    refreshHoles(battle); // пока горят ряды, опилки уже на новых местах
    releasePin(battle);
    clearRowsWithStrips(battle, {
      look: MAGNITUDE_LOOKS.strip,
      crackMs: MS.crack,
      dir: battle.schedule.dir,
      done: () => finishMove(battle),
    });
  },
  beforeSpawn(battle) {
    refreshThreat(battle);
    const { left, dir, turn } = battle.schedule;
    if (isWarning(battle) && !battle.isFree) emit(battle, { kind: 'warned', left, to: turn(dir) });
  },
  enterPhase(battle) {
    setPace(battle.schedule, MAGNITUDE.phases[battle.phase].piecesPerTurn);
    after(battle, MS.phase);
  },
  souvenirs: MAGNITUDE_SOUVENIRS,
  showcase,
  tricks: magnitudeTricks,
  scenes: magnitudeScenes,
};
