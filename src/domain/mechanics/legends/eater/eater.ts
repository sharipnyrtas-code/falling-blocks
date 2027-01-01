/** Пожиратель фигур: сидит в поле, требует фигуры и попадается в ловушку. Договор босса */
import { EATER } from '../../../config/modes/legend-eater';
import { LEGEND_NAMES } from '../../../content/legends';
import { plural } from '../../../common/utils';
import type { Legend } from '../../../arena/legend';
import { standBody } from '../../../arena/mechanics/body-in-field';
import { eaterScenes, eaterShowcase } from './eater-scenes';
import { EATER_SOUVENIRS } from './eater-souvenirs';
import { type EaterBattle, freshEater } from './eater-state';
import { eaterTricks } from './eater-tricks';
import { enterEaterPhase, orderIfHungry, resolveEater } from './eater-turn';

const { order, bite, damage, digestMoves, last } = EATER;
const term = plural(order.moves, 'ход', 'хода', 'ходов'),
  bitten = plural(bite.cells, 'ближайший блок', 'ближайших блока', 'ближайших блоков');

export const eater: Legend<EaterBattle> = {
  key: 'eater',
  name: LEGEND_NAMES.eater,
  line: 'Ммм… палочка. Дай сюда, пока я не взялся за стакан!',
  hp: EATER.hp,
  size: EATER.field,
  phases: [
    {
      name: 'Заказ',
      from: 1,
      rule: `Сидит прямо в стакане и просит фигуру. Не дашь за ${term}: откусит ${bitten} и выплюнет мусором в отмеченные столбцы. Чужая фигура урона не даёт, а он отращивает клетку на боку.`,
      help: `Заведи нужную фигуру в пасть хотя бы одной клеткой: −${damage.feed}. Закрой блоками метки у всех четырёх боков, пол и стена тоже считаются: пойман, −${damage.trap}, и фигуры над ним разлетятся.`,
    },
    {
      name: 'Несварение',
      from: EATER.secondPhaseFrom,
      rule: `Всё, что съел, через ${plural(digestMoves, 'ход', 'хода', 'ходов')} возвращается по кускам: квадрат четырьмя блоками, палка двумя короткими, уголок зеркальным. Куда упадёт, видно заранее.`,
      help: 'Корми по-прежнему, а выплюнутыми кусками закрывай ряды и последнюю метку ловушки.',
    },
    {
      name: 'Последний кусок',
      from: last.from,
      rule: `Трещит по швам, а пасть больше не закрывается. На заказ ${plural(last.order.moves, 'ход', 'хода', 'ходов')}, после кормления сразу прыгает, а съеденное вылетает уже на следующем ходу. Чужая фигура его лечит: +${last.heal}.`,
      help: `Корми без передышки. А если закроешь три метки и дашь верную фигуру, он ею подавится и попадётся: −${damage.feed} и следом −${damage.trap}.`,
    },
  ],
  extra: freshEater,
  setup: battle => standBody(battle.field, battle.body),
  fallMs: battle => EATER.fallMs[battle.phase],
  beforeSpawn: orderIfHungry,
  resolve: resolveEater,
  enterPhase: enterEaterPhase,
  souvenirs: EATER_SOUVENIRS,
  showcase: eaterShowcase,
  tricks: eaterTricks,
  scenes: eaterScenes,
};
