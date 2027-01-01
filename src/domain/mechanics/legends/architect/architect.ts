/** Архитектор: опоры и секции поля; сборка боя из механик */
import {
  ARCHITECT,
  DECK,
  FIRST_DEMOLISH_LOCKS,
  REBUILD_MS,
  SECTION,
} from '../../../config/modes/legend-architect';
import { LEGEND_NAMES } from '../../../content/legends';
import { plural } from '../../../common/utils';
import { after } from '../../../arena/battle';
import type { Legend } from '../../../arena/legend';
import { addLedges, deckCells } from '../../../arena/mechanics/ledges';
import { countLock, planWork } from '../../../arena/mechanics/work-plan';
import { architectScenes, architectTricks, buildShowcase } from './architect-scenes';
import { ARCHITECT_SOUVENIRS } from './architect-souvenirs';
import { type ArchitectBattle, draftWorks, performWorks, settleTurn } from './architect-works';

export const architect: Legend<ArchitectBattle> = {
  key: 'architect',
  name: LEGEND_NAMES.architect,
  line: 'Кто вам это так построил? Сейчас переделаем.',
  hp: ARCHITECT.hp,
  size: ARCHITECT.field,
  phases: [
    {
      name: 'Стройка',
      from: 1,
      rule:
        `Ставит посреди поля опоры, двигает их на ${plural(DECK.slideCells, 'клетку', 'клетки', 'клеток')} ` +
        'и сносит. Что и когда случится, видно на чертеже заранее. Без опоры постройка падает.',
      help:
        'Оставь внизу дыру, а над ней на опоре держи фигуру под эту дыру. Опора уйдёт, фигура закроет ряды, ' +
        'и достанется самому Архитектору.',
    },
    {
      name: 'Перепланировка',
      from: ARCHITECT.rebuildFrom,
      rule:
        `Сдвигает вбок полосу в ${plural(SECTION.rows, 'ряд', 'ряда', 'рядов')} вместе с блоками. Крайний столбец ` +
        'переезжает на другой край, а фигуры на границе режет. Между сдвигами сносит опоры.',
      help: 'Смотри, куда встанет дыра после сдвига, и заранее поставь над этим местом фигуру.',
    },
  ],
  powers: { power: 'Рентген чертежа: показать, где всё окажется после ближайшего приёма' },
  extra: () => ({ deck: [], plan: [], cycle: 0, isXray: false }),
  setup(battle) {
    const { x, row, width } = DECK.first;
    battle.deck = addLedges(battle.field, deckCells(x, row, width));
    battle.plan = [planWork({ kind: 'demolish', cells: battle.deck }, FIRST_DEMOLISH_LOCKS)];
  },
  fallMs: battle => ARCHITECT.fallMs[battle.phase],
  act(battle, action, isRepeat) {
    if (action !== 'power') return false;
    if (!isRepeat) battle.isXray = !battle.isXray;
    return true;
  },
  resolve(battle) {
    settleTurn(battle, 'rows', () => {
      const { due, waiting } = countLock(battle.plan);
      battle.plan = waiting;
      performWorks(battle, due);
    });
  },
  beforeSpawn(battle) {
    if (!battle.plan.length) draftWorks(battle);
  },
  enterPhase(battle) {
    Object.assign(battle, { plan: [], cycle: 0 });
    after(battle, REBUILD_MS);
  },
  souvenirs: ARCHITECT_SOUVENIRS,
  showcase: buildShowcase,
  tricks: architectTricks,
  scenes: architectScenes,
};
