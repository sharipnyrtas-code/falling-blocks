// Сохранение забега: «Продолжить» возвращает к началу этажа и ничего не даёт дважды.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ModeKey } from '../src/domain/types';
import { seededRandom, setRandomSource } from '../src/domain/common/random';
import { RUN_FLOORS } from '../src/domain/config/modes/rogue-floors';
import { stage, storage } from '../src/domain/ports/ports';
import { CLIMB_FLOORS, ROGUE_FLOORS, runFloors } from '../src/domain/rules/run-floors';
import {
  boss,
  cat,
  choice,
  climb,
  game,
  legend,
  progress,
  run,
  tools,
  upgrader,
} from '../src/domain/state/state';
import { keys } from '../src/domain/common/utils';
import { RELICS, UPGRADES } from '../src/domain/content/cards';
import { hasRelic, perk, toolCost } from '../src/domain/rules/perks';
import { workshop } from '../src/domain/rules/climb';
import { continueRun, gameOver, openMenu, startGame } from '../src/domain/mechanics/match/match';
import { pickChoice, rerollChoice } from '../src/domain/mechanics/rewards/choice';
import { PEACEFUL, pullLever } from '../src/domain/mechanics/run/doors';
import { finishRoom } from '../src/domain/mechanics/run/run';
import {
  finishRunBoss,
  finishRunLegend,
  nextFloor,
  startRunBoss,
} from '../src/domain/mechanics/run/run-boss';
import { savedRun } from '../src/domain/mechanics/run/run-save';

const disk = new Map<string, string>();

beforeEach(() => {
  vi.clearAllMocks();
  disk.clear();
  vi.mocked(storage.load).mockImplementation(key => disk.get(key) ?? null);
  vi.mocked(storage.save).mockImplementation((key, value) => void disk.set(key, value));
  vi.mocked(stage.play).mockImplementation((_cue, next) => next?.());
  setRandomSource(seededRandom(7));
  Object.assign(climb, { shards: 0, open: 3, step: 2, best: 2, levels: {} });
  Object.assign(progress, { done: {}, count: {} });
  Object.assign(boss, { key: null, mode: 'campaign' });
});

// новый забег до первой комнаты: везде берём первую карточку
function begin(mode: ModeKey = 'rogue') {
  Object.assign(game, { mode, state: 'idle' });
  startGame();
  while (choice.open) pickChoice(0);
}

// вкладку закрыли и открыли; случайность уже другая
let reloads = 0;
function reload() {
  openMenu();
  Object.assign(run, { cards: {}, relics: [], souvenirs: [], bosses: [], checkpoint: null });
  setRandomSource(seededRandom(1000 + ++reloads));
  continueRun();
}

const names = () => choice.open!.options.map(o => [o.name, o.note, o.price]);
const snapshot = () =>
  structuredClone({
    run: { ...run, startedAt: 0, rules: null, siege: 0 },
    score: game.score,
    lines: game.lines,
    queue: game.queue.map(({ t, mark, el }) => [t, mark, el]),
    held: game.held && [game.held.t, game.held.mark, game.held.el],
    tools,
    cat,
  });

describe.each(['rogue', 'climb'] as const)('сохранение забега: %s', mode => {
  it('«Продолжить» возвращает к началу этажа со всем, что было', () => {
    begin(mode);
    Object.assign(game, { score: 1234, lines: 17, held: { t: 2, mark: -1, el: null } });
    Object.assign(tools.stock, { S: 3, I: 1, Y: 2 });
    run.lives = 2;
    nextFloor();
    const before = snapshot();
    // на этаже всё успело поменяться
    Object.assign(game, { score: 9999, lines: 40, held: null });
    tools.stock.S = 0;
    run.lives = 1;
    run.cards = {};
    reload();
    expect(game.state).toBe('play');
    expect(run).toMatchObject({ active: true, floor: 2, room: 0, phase: 'room' });
    expect(snapshot()).toEqual(before);
    expect(game.grid.flat().every(c => c === null)).toBe(true);
  });

  it('первый этаж сохраняется после стартовых наград', () => {
    Object.assign(game, { mode, state: 'idle' });
    startGame();
    expect(savedRun(mode)).toBeNull();
    while (choice.open) pickChoice(0);
    const { souvenirs, cards } = structuredClone({ souvenirs: run.souvenirs, cards: run.cards });
    expect(souvenirs).toHaveLength(1);
    reload();
    expect(run).toMatchObject({ floor: 1, souvenirs, cards });
  });

  it('конец забега стирает сохранение, а второй режим его не трогает', () => {
    begin(mode);
    const other = mode === 'rogue' ? 'climb' : 'rogue';
    disk.set('run-' + other, 'чужое');
    run.lives = 1;
    gameOver();
    expect(game.state).toBe('over');
    expect(savedRun(mode)).toBeNull();
    expect(disk.get('run-' + other)).toBe('чужое');
  });
});

// так «Подъём» сохранялся, пока в нём было шесть этажей
function beginShortClimb(floor: number) {
  begin('climb');
  while (run.floor < floor) nextFloor();
  const old = JSON.parse(disk.get('run-climb')!);
  old.run.bosses.splice(2, 1);
  disk.set('run-climb', JSON.stringify(old));
}

it('старый «Подъём» на шесть этажей доигрывается до Короля, и победа засчитана', () => {
  beginShortClimb(RUN_FLOORS);
  expect(runFloors(savedRun('climb')!.run)).toBe(RUN_FLOORS);
  reload();
  expect([run.floor, run.bosses.at(-1), runFloors()]).toEqual([6, 'king', 6]);
  startRunBoss();
  finishRunBoss();
  expect([game.state, run.legends, savedRun('climb')]).toEqual(['over', [], null]);
  expect(climb).toMatchObject({ best: 2, open: 3 });

  begin('climb');
  expect(runFloors()).toBe(CLIMB_FLOORS);
});

it('старый «Подъём» с чужим этажом сломан', () => {
  beginShortClimb(RUN_FLOORS + 1);
  expect(savedRun('climb')).toBeNull();
});

it.each(['rogue', 'climb'] as const)('%s: сохраняется и продолжается каждый этаж', mode => {
  begin(mode);
  const last = mode === 'climb' ? CLIMB_FLOORS : ROGUE_FLOORS;
  for (let floor = 2; floor <= last; floor++) {
    nextFloor();
    const { bosses, legends } = structuredClone({ bosses: run.bosses, legends: run.legends });
    expect(savedRun(mode)?.run.floor).toBe(floor);
    reload();
    expect(run).toMatchObject({ floor, bosses, legends });
  }
});

it('осколки за легенду после загрузки второй раз не платят', () => {
  begin('climb');
  while (run.floor < CLIMB_FLOORS - 1) nextFloor();
  finishRunLegend(true);
  const paid = climb.shards;
  reload();
  expect(run.floor).toBe(CLIMB_FLOORS - 1);
  finishRunLegend(true);
  expect(climb.shards).toBe(paid);
});

it('победа над Сингулярностью стирает сохранение', () => {
  begin('rogue');
  while (run.floor < ROGUE_FLOORS) nextFloor();
  expect(savedRun('rogue')?.run.floor).toBe(ROGUE_FLOORS);
  finishRunLegend(true);
  expect(game.state).toBe('over');
  expect(savedRun('rogue')).toBeNull();
});

describe.each([7, 8])('этаж легенды: %i', floor => {
  it('после загрузки те же легенды, причмочки, лавка, машина и добыча', () => {
    begin();
    while (run.floor < floor) nextFloor();
    const visit = (door: number) => {
      const seen: unknown[] = [[...run.legends], names()];
      rerollChoice();
      seen.push(names());
      pickChoice(0);
      seen.push(names());
      pickChoice(door);
      seen.push(door ? upgrader.open!.shelf : names());
      startRunBoss();
      finishRunLegend(true);
      seen.push(names());
      return seen;
    };
    for (const door of [0, 1]) {
      reload();
      tools.stock.S = 50;
      expect(run.floor).toBe(floor);
      const seen = visit(door);
      reload();
      tools.stock.S = 50;
      expect(visit(door)).toEqual(seen);
    }
  });

  it('вышел посреди боя с легендой: снова начало этажа с прежними сердцами', () => {
    begin();
    run.lives = 3;
    while (run.floor < floor) nextFloor();
    startRunBoss();
    expect(legend.isRun).toBe(true);
    run.lives = 1;
    reload();
    expect(legend.isRun).toBe(false);
    expect(run).toMatchObject({ floor, lives: 3 });
    expect(choice.open?.title).toBe('Выбери причмочку');
  });
});

it('новый забег заменяет старый только с первой комнаты', () => {
  begin();
  nextFloor();
  openMenu();
  startGame();
  expect(savedRun('rogue')?.run.floor).toBe(2);
  while (choice.open) pickChoice(0);
  expect(savedRun('rogue')?.run.floor).toBe(1);
});

it('осколки за пройденное до загрузки второй раз не дают, за новое дают', () => {
  begin('climb');
  finishRoom();
  const forRoom = climb.shards;
  expect(forRoom).toBeGreaterThan(0);
  reload();
  finishRoom();
  expect(climb.shards).toBe(forRoom);
  expect(run.shards).toBe(forRoom);
  reload();
  reload();
  finishRoom();
  expect(climb.shards).toBe(forRoom);
  finishRoom();
  expect(climb.shards).toBe(2 * forRoom);
});

it('«Раскопки» в счёт достижения идут один раз, сколько ни загружай', () => {
  begin();
  run.type = 'dig';
  finishRoom();
  reload();
  run.type = 'dig';
  finishRoom();
  expect(progress.count.digger).toBe(1);
});

it('T-spin до загрузки остаются в счёте партии', () => {
  begin();
  progress.count.spin = 2;
  nextFloor();
  progress.count.spin = 3;
  reload();
  expect(progress.count.spin).toBe(2);
});

it('причмочки, «Сменить» и двери после загрузки те же', () => {
  begin();
  tools.stock.S = 50;
  nextFloor();
  const first = run.type;
  const look = () => {
    finishRoom();
    const seen = [names()];
    rerollChoice();
    seen.push(names());
    rerollChoice();
    seen.push(names());
    pickChoice(0);
    seen.push(names());
    return seen;
  };
  const seen = look();
  expect(new Set(seen.map(s => JSON.stringify(s))).size).toBe(4);
  for (let i = 0; i < 3; i++) {
    reload();
    expect(run.type).toBe(first);
    expect(look()).toEqual(seen);
  }
});

it('прокачка сувениров переживает загрузку: уровни, цены и «Петля» снова свежая', () => {
  begin();
  run.souvenirs = ['tnt', 'pick', 'bucket', 'cart', 'magnet', 'rewind', 'cat'];
  const own = keys(UPGRADES).filter(id => UPGRADES[id].souvenir);
  run.cards = Object.fromEntries(own.map(id => [id, UPGRADES[id].max]));
  run.relics = keys(RELICS).filter(id => RELICS[id].souvenir);
  expect(own.length).toBeGreaterThan(5);
  expect(run.relics).toContain('loop');
  run.loopUsed = true; // потратил в бою перед самым сохранением
  nextFloor();
  const look = () => [own.map(perk), run.relics.map(hasRelic), toolCost('tnt'), toolCost('rewind')];
  const before = look();
  reload();
  expect(look()).toEqual(before);
  expect(own.map(perk)).toEqual(own.map(id => UPGRADES[id].max));
  expect(run).toMatchObject({ loopUsed: false, isRewound: false });
});

it('добыча с босса и сувенир после загрузки те же', () => {
  begin();
  nextFloor(); // на втором этаже босс даёт и сувенир
  const look = () => {
    startRunBoss();
    finishRunBoss();
    const seen = [names()]; // сувенир, его прокачка, редкая
    while (seen.length < 3) {
      pickChoice(0);
      seen.push(names());
    }
    return seen;
  };
  const seen = look();
  reload();
  expect(look()).toEqual(seen);
});

it.each(['chest', 'shop'] as const)('%s после загрузки с тем же товаром', room => {
  begin();
  nextFloor();
  PEACEFUL[room]!();
  const seen = [names(), run.curse];
  reload();
  PEACEFUL[room]!();
  expect([names(), run.curse]).toEqual(seen);
});

it('UPGRADER: полка и место стрелки после загрузки те же', () => {
  begin();
  tools.stock.S = 50;
  nextFloor();
  const spin = () => {
    PEACEFUL.upgrader!();
    const { shelf } = upgrader.open!;
    Object.assign(upgrader.open!, { portions: 1, target: shelf[0] });
    pullLever();
    return [shelf, upgrader.open!.attempt!.roll];
  };
  const seen = spin();
  reload();
  expect(spin()).toEqual(seen);
});

it('купленное в мастерской посреди забега ждёт следующего', () => {
  climb.levels = { slot: 1 };
  begin('climb');
  climb.levels = { slot: 1, friend: 1 };
  reload();
  expect([workshop('slot'), workshop('friend')]).toEqual([1, 0]);
  begin('climb');
  expect(workshop('friend')).toBe(1);
});

it('ступень берётся из забега, а не из выбранной сейчас', () => {
  begin('climb');
  const rules = structuredClone(run.rules);
  climb.step = 1;
  reload();
  expect(run.step).toBe(2);
  expect(run.rules).toEqual(rules);
});

describe('негодное сохранение пропадает молча', () => {
  const spoil = (change: (saved: any) => void) => {
    begin();
    const saved = JSON.parse(disk.get('run-rogue')!);
    change(saved);
    disk.set('run-rogue', JSON.stringify(saved));
    return savedRun('rogue');
  };
  it('целое читается', () => expect(spoil(() => {})).not.toBeNull());
  it.each<[string, (saved: any) => void]>([
    ['другая версия', s => (s.version = 0)],
    ['нет поля', s => delete s.run.shopDry],
    ['неизвестная причмочка', s => (s.run.cards.nope = 1)],
    ['неизвестный босс', s => (s.run.bosses[0] = 'nope')],
    ['другое число этажей', s => s.run.bosses.pop()],
    ['этаж за пределом', s => (s.run.floor = 99)],
    ['этаж легенды без легенд', s => (s.run.floor = 7)],
    ['неизвестная легенда', s => (s.run.legends = ['nope'])],
    ['сломана фигура', s => (s.game.queue[0] = { t: 99 })],
    ['нет ресурсов', s => delete s.tools.stock],
    ['нет отметок этажа', s => delete s.checkpoint],
    ['забег другого режима', s => (s.run.climb = true)],
  ])('%s', (_name, change) => expect(spoil(change)).toBeNull());

  it('обрывок вместо сохранения: «Продолжить» начинает новый забег', () => {
    disk.set('run-rogue', '{"version":1,"run"');
    Object.assign(game, { mode: 'rogue', state: 'idle' });
    continueRun();
    expect(choice.open?.title).toBe('Выбери стартовый сувенир');
  });
});
