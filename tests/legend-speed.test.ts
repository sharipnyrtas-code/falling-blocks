// Скорость падения у легендарных боссов: сразу быстрая и растёт с каждой фазой.
import { describe, expect, it } from 'vitest';
import { TWINS } from '../src/domain/config/modes/legend-twins';
import { FALL_PAUSE } from '../src/domain/config/shared/piece-speed';
import { act, tickBattle } from '../src/domain/arena/legend';
import { LEGENDS, LEGEND_ORDER } from '../src/domain/mechanics/legends/legend-list';
import { twins } from '../src/domain/mechanics/legends/twins/twins';
import { TWINS_PHASE } from '../src/domain/mechanics/legends/twins/twins-battle';
import { settle, startBattle } from './arena-helpers';

const STEP_MS = 10;

// Близнецы держат фигуру в центре, у них свои правила
describe.each(LEGEND_ORDER.filter(key => key !== 'twins'))('%s', key => {
  const legend = LEGENDS[key];

  // сколько на самом деле проходит до первого шага фигуры
  function measure(phase: number) {
    const battle = startBattle(legend, { phase }),
      { x, y } = battle.flyer!;
    expect(battle.phase).toBe(phase);
    for (let ms = STEP_MS; ms <= FALL_PAUSE.firstLevelMs; ms += STEP_MS) {
      tickBattle(legend, battle, STEP_MS);
      if (battle.flyer!.x !== x || battle.flyer!.y !== y) return ms;
    }
    throw new Error('Фигура не сдвинулась');
  }

  it('каждая фаза быстрее прошлой, а первая быстрее обычного старта', () => {
    const pauses = [FALL_PAUSE.firstLevelMs, ...legend.phases.map((_, phase) => measure(phase))];
    for (let i = 1; i < pauses.length; i++) expect(pauses[i]).toBeLessThan(pauses[i - 1]);
  });
});

describe('Близнецы', () => {
  it('во второй фазе на выбор глаза меньше времени', () => {
    const limits = [TWINS_PHASE.choice, TWINS_PHASE.unison].map(phase => {
      const battle = startBattle(twins, { phase });
      // вторая фаза начинается с пар, одиночные ходы после них
      for (let i = 0; !battle.wait && i < TWINS.pairMoves; i++) {
        act(twins, battle, 'drop');
        settle(twins, battle);
      }
      return battle.wait!.limit;
    });
    expect(limits).toEqual(TWINS.waitMs);
    expect(limits[1]).toBeLessThan(limits[0]);
  });

  it('в ярости фигура летит сразу и быстрее, чем в паре', () => {
    const battle = startBattle(twins, { phase: TWINS_PHASE.rage });
    expect(battle.wait).toBeNull();
    expect(twins.fallMs!(battle)).toBe(TWINS.rageFallMs);
    expect(TWINS.rageFallMs).toBeLessThan(TWINS.pairFallMs);
  });
});
