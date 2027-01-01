/** Баланс забега: доход, «Трофеи взрыва», сувениры и причмочки, которым они нужны. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { keys } from '../src/domain/common/utils';
import { RESOURCE_INCOME } from '../src/domain/config/shared/resource-income';
import { CAT_FISH } from '../src/domain/config/modes/rogue-cat';
import { WORKSHOP_POWER } from '../src/domain/config/modes/climb-workshop';
import { RUN_INCOME_SHARE } from '../src/domain/config/modes/rogue-resource-income';
import { START_SOUVENIRS } from '../src/domain/config/modes/rogue-rewards';
import { UPGRADES_POWER } from '../src/domain/config/modes/rogue-upgrades';
import { SOUVENIRS, UPGRADES } from '../src/domain/content/cards';
import { stage } from '../src/domain/ports/ports';
import { boss, cat, choice, climb, game, run, tools } from '../src/domain/state/state';
import { chargeCount, hasCat, toolCost, toolKeys } from '../src/domain/rules/perks';
import { tntPiece } from '../src/domain/engine/pieces';
import { hooks } from '../src/domain/engine/hooks';
import { damageBoss } from '../src/domain/mechanics/bosses/boss';
import { feedCat } from '../src/domain/mechanics/field/cat';
import { continueGame, gameOver, resetGame, togglePause } from '../src/domain/mechanics/match/match';
import { confirmAim, moveAim } from '../src/domain/mechanics/tools/tools';
import { performAction } from '../src/domain/mechanics/match/actions';
import { pickChoice } from '../src/domain/mechanics/rewards/choice';
import { freeRelics, openUpgrades } from '../src/domain/mechanics/rewards/rewards';
import { openShop } from '../src/domain/mechanics/rewards/shop';
import { offerSouvenirs, takeSouvenir } from '../src/domain/mechanics/rewards/souvenirs';
import { beginRun } from '../src/domain/mechanics/run/run';
import { finishRunBoss } from '../src/domain/mechanics/run/run-boss';
import { explodeTnt } from '../src/domain/mechanics/tools/bonuses';
import { gainResources, stockTotal } from '../src/domain/mechanics/tools/stock';
import { setField, startMatch } from './helpers';

const income = () => stockTotal() + tools.change;
const lastCue = () => vi.mocked(stage.play).mock.calls.at(-1)!;
const names = () => choice.open!.options.map(o => o.name);

beforeEach(() => {
  Object.assign(climb, { step: 1, levels: {} });
  startMatch('rogue');
});

describe('доход забега', () => {
  it('в остальных режимах ряд даёт три ресурса, как раньше', () => {
    startMatch('quiz');
    hooks.rowsCleared(2, 0, 1);
    expect(stockTotal()).toBe(6);
    expect(tools.change).toBe(0);
  });

  it.each(['rogue', 'climb'] as const)('в %s копится седьмая часть обычного дохода', mode => {
    startMatch(mode);
    for (let i = 0; i < 7; i++) gainResources(1);
    expect(stockTotal()).toBe(1);
    expect(tools.change).toBeCloseTo(0);
    hooks.rowsCleared(1, 0, 1);
    expect(income()).toBeCloseTo(1 + RESOURCE_INCOME.perRow / 7);
  });

  it('остаток не переходит в новую партию', () => {
    gainResources(1);
    expect(tools.change).toBeGreaterThan(0);
    startMatch('rogue');
    expect(tools.change).toBe(0);
  });

  it('«Глубокие карманы» добавляют своё целиком', () => {
    run.cards = { pockets: 3 };
    hooks.rowsCleared(4, 0, 1);
    expect(income()).toBeCloseTo(4 * (3 * RUN_INCOME_SHARE + 0.375));
  });
});

describe('«Трофеи взрыва»', () => {
  // динамит падает в нижний ряд, где лежит столько блоков
  function blast(blocks: number) {
    setField('...' + '#'.repeat(blocks).padEnd(3, '.') + '....', '...###....');
    game.piece = tntPiece(4, 17);
    explodeTnt();
  }

  it('за пустое место и пару блоков не платят, за четыре платят', () => {
    run.cards = { fuse: 3 };
    setField();
    game.piece = tntPiece(4, 18);
    explodeTnt();
    blast(0);
    expect(income()).toBe(0);
    blast(1);
    expect(income()).toBe(0.5);
  });

  it('на динамите нельзя заработать даже с самым дешёвым порохом', () => {
    takeSouvenir('tnt');
    run.cards = { powder: 2, fuse: 3 };
    const cost = Object.values(toolCost('tnt')).reduce((a, b) => a + b, 0);
    expect(Math.max(...UPGRADES_POWER.fuse.resources)).toBeLessThanOrEqual(cost);
  });
});

describe('сувениры', () => {
  const start = (mode: 'rogue' | 'climb' = 'rogue') => {
    startMatch(mode);
    beginRun();
  };

  it.each(['rogue', 'climb'] as const)('в %s игрок выбирает один из трёх разных основных сувениров', mode => {
    start(mode);
    expect(choice.open?.title).toBe('Выбери стартовый сувенир');
    expect(run.souvenirs).toEqual([]);
    const options = names();
    expect(new Set(options).size).toBe(3);
    const pool = START_SOUVENIRS.filter(id => options.includes(SOUVENIRS[id].name));
    expect(pool).toHaveLength(3);
    const picked = pool.find(id => SOUVENIRS[id].name === options[1]);
    pickChoice(1);
    expect(run.souvenirs).toEqual([picked]);
    expect(choice.open?.title).toBe('С чего начнём?');
  });

  it('без сувенира предмета нет, вне забега все прежние', () => {
    tools.stock = { S: 9, I: 9, Y: 9 };
    performAction('tnt');
    expect(game.piece.tnt).toBeUndefined();
    takeSouvenir('tnt');
    expect(toolKeys()).toEqual(['tnt']);
    performAction('tnt');
    expect(game.piece.tnt).toBe(true);
    startMatch('quiz');
    expect(toolKeys()).toEqual(['tnt', 'pick', 'bucket']);
  });

  it('босс предлагает три недостающих, а когда собраны все, выбора нет', () => {
    takeSouvenir('tnt');
    const next = vi.fn();
    offerSouvenirs('Сувенир с босса', next);
    expect(names()).toHaveLength(3);
    expect(names()).not.toContain('Динамит');
    pickChoice(0);
    expect(run.souvenirs).toHaveLength(2);
    expect(next).toHaveBeenCalledTimes(1);
    run.souvenirs = keys(SOUVENIRS);
    offerSouvenirs('Сувенир с босса', next);
    expect(choice.open).toBeNull();
    expect(next).toHaveBeenCalledTimes(2);
  });

  it.each([
    [1, 'Добыча с босса'],
    [2, 'Сувенир с босса'],
    [3, 'Добыча с босса'],
    [4, 'Сувенир с босса'],
    [5, 'Добыча с босса'],
  ])('этаж %i, после босса: %s', (floor, title) => {
    Object.assign(run, { floor });
    Object.assign(boss, { key: run.bosses[floor - 1] });
    finishRunBoss();
    expect(choice.open?.title).toBe(title);
    if (floor % 2) return;
    pickChoice(0);
    expect(choice.open?.title).toBe('Что прокачать сразу?');
    expect(names()).toHaveLength(3);
    pickChoice(0);
    expect(Object.values(run.cards)).toEqual([1]);
    expect(choice.open?.title).toBe('Добыча с босса'); // после сувенира ещё и редкая причмочка
  });

  it('кот приносит рыбу с собой, а ряды до него не считаются', () => {
    game.lines = 23;
    hooks.rowsCleared(3, 0, 1);
    expect(cat.fish).toBe(0);
    takeSouvenir('cat');
    expect(cat).toMatchObject({ fish: CAT_FISH.start, linesAt: 23 });
  });

  it('рыба в лавке только для кота', () => {
    openShop(() => {});
    expect(names()).not.toContain('Связка рыбы');
    takeSouvenir('cat');
    openShop(() => {});
    expect(names()).toContain('Связка рыбы');
  });

  it('покупки мастерской дают второй сувенир и рыбу', () => {
    climb.levels = { plan: 1, fed: 1 };
    start('climb');
    const selected = names()[0];
    pickChoice(0);
    expect(new Set(run.souvenirs).size).toBe(2);
    expect(SOUVENIRS[run.souvenirs[0]].name).toBe(selected);
    const [cue, next] = lastCue();
    expect(cue).toMatchObject({ kind: 'banner', title: 'СТАРЫЙ ЧЕРТЁЖ' });
    next!();
    expect(choice.open?.title).toBe('С чего начнём?');
    if (!run.souvenirs.includes('cat')) takeSouvenir('cat');
    expect(cat.fish).toBe(WORKSHOP_POWER.fed.fish);
  });
});

describe('кирка', () => {
  beforeEach(() => {
    takeSouvenir('pick');
    Object.assign(tools.stock, toolCost('pick'));
  });

  it('ломает все девять блоков в выбранном квадрате за одно применение', () => {
    setField('...###....', '..#####...', '...###....');
    performAction('pick');
    moveAim(4 - tools.aim!.x, 18 - tools.aim!.y);
    confirmAim();
    const [cue, hit] = lastCue();
    expect(cue).toMatchObject({ kind: 'pickaxe', x: 4, y: 18 });
    expect(stockTotal()).toBe(0);
    hit!();
    expect(game.grid.flat().filter(Boolean)).toHaveLength(2);
    expect(game.grid[18][2]).toBe('junk');
    expect(game.grid[18][6]).toBe('junk');
  });

  it('пустая область бесплатна, а у края можно ударить с пустым центром', () => {
    setField('##........', '.##.......');
    const stock = stockTotal();
    performAction('pick');
    moveAim(10, -20);
    confirmAim();
    expect(game.state).toBe('aim');
    expect(stockTotal()).toBe(stock);
    moveAim(-10, 20);
    confirmAim();
    lastCue()[1]!();
    expect(game.grid.flat().filter(Boolean)).toHaveLength(1);
    expect(game.grid[19][2]).toBe('junk');
  });
});

describe('сувениры в боях', () => {
  function winRound() {
    damageBoss(boss.hp);
    const [cue, finish] = lastCue();
    expect(cue.kind).toBe('bossDeath');
    finish!();
  }

  beforeEach(() => startMatch('boss'));

  it('отдельный бой без сувениров даже при запасе ресурсов', () => {
    boss.mode = 'king';
    resetGame();
    hooks.rowsCleared(1, 0, 1);
    expect(income()).toBe(0);
    tools.stock = { S: 9, I: 9, Y: 9 };
    performAction('tnt');
    expect(game.piece.tnt).toBeFalsy();
    expect(toolKeys()).toEqual([]);
    expect(hasCat()).toBe(false);
  });

  it('в БОСС РАШ за каждую пару побед прибавляется заряд всех семи сувениров', () => {
    const ids = keys(SOUVENIRS);
    for (let won = 0; won <= 6; won++) {
      if (won) winRound();
      expect(ids.map(chargeCount)).toEqual(Array(7).fill(Math.floor(won / 2)));
      hooks.rowsCleared(1, 0, 1);
      expect(income()).toBe(0);
    }
    expect(boss.key).toBe('king');
    winRound();
    expect(boss.finished).toBe(true);
  });

  it('пустое поле не расходует заряд, кирка и кот тратят каждый свой', () => {
    winRound();
    winRound();
    feedCat();
    performAction('pick');
    expect(tools.charges).toMatchObject({ pick: 1, cat: 1 });
    setField('###.......');
    performAction('pick');
    confirmAim();
    expect(tools.charges).toMatchObject({ pick: 0, cat: 1 });
    performAction('pick');
    expect(game.state).toBe('play');
    feedCat();
    expect(tools.charges.cat).toBe(0);
    game.lines = 20;
    hooks.moveFinished(false);
    expect(cat.fish).toBe(0);
    for (let i = 0; i < 4; i++) winRound();
    expect(tools.charges).toMatchObject({ pick: 2, cat: 2, tnt: 3 });
  });

  it('часы отматывают ход только в текущем бою', () => {
    winRound();
    performAction('drop');
    winRound();
    performAction('rewind');
    expect(tools.charges.rewind).toBe(1);
    performAction('drop');
    expect(game.grid.flat().some(Boolean)).toBe(true);
    performAction('rewind');
    expect(game.grid.flat().some(Boolean)).toBe(false);
    expect(tools.charges.rewind).toBe(0);
  });

  it('пауза сохраняет бой и заряды, после поражения снова первый босс без зарядов', () => {
    winRound();
    winRound();
    togglePause();
    continueGame();
    expect(boss.round).toBe(2);
    expect(tools.charges.cart).toBe(1);
    gameOver();
    expect(game.state).toBe('over');
    continueGame();
    expect(boss).toMatchObject({ round: 0, key: 'clown' });
    expect(tools.charges).toEqual({});
    expect(hasCat()).toBe(false);
  });
});

describe('причмочки', () => {
  it('без нужного сувенира не выпадают', () => {
    climb.levels = {};
    const upgrades = () => new Set(Array.from({ length: 30 }, openUpgrades).flat());
    expect([...upgrades()]).not.toEqual(expect.arrayContaining(['powder']));
    expect([...upgrades()]).not.toEqual(expect.arrayContaining(['fishing']));
    for (const id of ['shrapnel', 'gourmet', 'forge'] as const) expect(freeRelics()).not.toContain(id);
    takeSouvenir('tnt');
    takeSouvenir('cat');
    expect([...upgrades()]).toEqual(expect.arrayContaining(['powder', 'fishing']));
  });

  it('описание обещает ту же силу, что в правилах', () => {
    expect([1, 2, 3].map(n => UPGRADES.temper.text(n).match(/\d+/)![0])).toEqual(['20', '40', '60']);
    expect([1, 2, 3].map(n => UPGRADES.heavy.text(n).match(/\+(\d+)/)![1])).toEqual(['10', '15', '25']);
    expect(UPGRADES.pockets.text(1)).toBe('Каждый ряд даёт ещё 0,125 ресурса');
  });
});
