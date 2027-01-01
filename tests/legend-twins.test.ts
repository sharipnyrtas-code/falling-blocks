// Близнецы: выбор глаза, зеркальные пары, толчки, порядок фаз.
import { describe, expect, it } from 'vitest';
import { TWINS } from '../src/domain/config/modes/legend-twins';
import { PIECE } from '../src/domain/config/shared/piece-shapes';
import { drainEvents } from '../src/domain/arena/battle';
import { blockAt, putBlock } from '../src/domain/arena/field';
import { flyerCells } from '../src/domain/arena/flight';
import { type ArenaAction, act, createBattle, jumpToPhase, tickBattle } from '../src/domain/arena/legend';
import { twins } from '../src/domain/mechanics/legends/twins/twins';
import { wound } from '../src/domain/mechanics/legends/twins/twins-attacks';
import { TWINS_PHASE, type TwinsBattle } from '../src/domain/mechanics/legends/twins/twins-battle';
import { drawnField, settle, startBattle } from './arena-helpers';

const EYE = TWINS.hp / 2,
  EMPTY = '..........';
const press = (battle: TwinsBattle, ...actions: ArenaAction[]) =>
  actions.forEach(action => act(twins, battle, action));
const move = (battle: TwinsBattle, ...actions: ArenaAction[]) => {
  press(battle, ...actions);
  return settle(twins, battle);
};
const wait = (battle: TwinsBattle, ms: number) => {
  for (let t = 0; t < ms; t += 10) tickBattle(twins, battle, 10);
};
const kindsOf = (battle: TwinsBattle) => drainEvents(battle).map(e => e.kind);

function openScene(id: string) {
  const scene = twins.scenes.find(s => s.id === id)!,
    battle = createBattle(twins);
  if (scene.phase) jumpToPhase(twins, battle, scene.phase);
  battle.steps = [];
  scene.set(battle);
  return settle(twins, battle);
}

describe('Кому достанется', () => {
  it('фигура ждёт в центре, стрелка отправляет её к глазу, назад она не возвращается', () => {
    const battle = startBattle(twins);
    wait(battle, 3000);
    expect(battle.wait!.left).toBeLessThan(TWINS.waitMs[0]);
    const { y } = battle.flyer!;
    act(twins, battle, 'up', true); // стрелку держат с прошлого хода
    expect([battle.flyer!.y, !!battle.wait]).toEqual([y, true]);
    press(battle, 'up');
    expect([battle.flyer!.dir, battle.wait]).toEqual(['up', null]);
    press(battle, 'down');
    expect(battle.flyer!.dir).toBe('up');
    wait(battle, TWINS.sentFallMs + 50);
    expect(battle.flyer!.y).toBeLessThan(y);
  });

  it('время вышло: фигура летит к глазу, которого обходили', () => {
    const battle = startBattle(twins);
    move(battle, 'up', 'drop');
    wait(battle, TWINS.waitMs[0] + 50);
    expect([battle.wait, battle.flyer!.dir]).toEqual([null, 'down']);
  });

  it('пробел сбрасывает к тому, кто ближе к толчку, и удержание ничего не делает', () => {
    const battle = startBattle(twins);
    move(battle, 'up', 'drop');
    act(twins, battle, 'drop', true);
    expect(battle.moves).toBe(1);
    move(battle, 'drop');
    expect(battle.neglect).toEqual({ up: 1, down: 0 });
    expect(drawnField(battle.field).at(-1)).not.toBe(EMPTY);
  });

  it('четыре хода без внимания: глаз толкает свою постройку, чужая на месте', () => {
    const battle = startBattle(twins);
    putBlock(battle.field, [0, 0], 'junk');
    battle.queue.next = battle.queue.next.map(piece => ({ ...piece, t: PIECE.O }));
    battle.flyer = null;
    battle.stage = 'resolve';
    settle(twins, battle);
    for (const steps of [4, 2, 0]) move(battle, ...Array<ArenaAction>(steps).fill('left'), 'down', 'drop');
    expect(battle.neglect.up).toBe(3);
    drainEvents(battle);
    const [top, second] = drawnField(battle.field);
    expect([top[0], second]).toEqual(['#', EMPTY]);
    move(battle, 'right', 'right', 'down', 'drop');
    const after = drawnField(battle.field);
    expect(after[1]).toBe('#.........');
    expect([...after[0]].filter(sign => sign === '.')).toHaveLength(1);
    expect(after[21]).toBe('########..');
    expect(kindsOf(battle)).toEqual(expect.arrayContaining(['squint', 'pushed']));
    expect(battle.neglect).toEqual({ up: 0, down: 0 });
  });

  it('постройка дошла до середины: толкать некуда, бой проигран', () => {
    const battle = startBattle(twins);
    for (let y = 0; y < 11; y++) putBlock(battle.field, [0, y], 'junk');
    battle.neglect.up = 3;
    move(battle, 'down', 'drop');
    expect(battle.status).toBe('lost');
  });

  it('место появления занято: бой проигран, а с бессмертием продолжается', () => {
    for (const isImmortal of [false, true]) {
      const battle = startBattle(twins);
      battle.isImmortal = isImmortal;
      for (let x = 3; x < 7; x++) putBlock(battle.field, [x, 10], 'junk');
      battle.flyer!.x = 0;
      move(battle, 'down', 'drop');
      expect(battle.status).toBe(isImmortal ? 'play' : 'lost');
    }
  });

  it('готовая ситуация: ряды наверху ранят только верхний глаз', () => {
    const battle = openScene('choice');
    // из стоячей палки в центре: до стены четыре-пять шагов
    move(battle, 'cw', ...Array<ArenaAction>(6).fill('left'), 'up', 'drop');
    expect(battle.eyes.up.hp).toBeLessThan(EYE);
    expect(battle.eyes.down.hp).toBe(EYE);
    expect(battle.hp).toBe(battle.eyes.up.hp + EYE);
    expect(battle.neglect).toEqual({ up: 0, down: 1 });
  });
});

describe('В один голос', () => {
  it('три пары, потом два обычных хода, и круг начинается заново', () => {
    const battle = startBattle(twins, { phase: TWINS_PHASE.unison });
    const turns: boolean[] = [];
    battle.isImmortal = true;
    for (let i = 0; i < 7; i++) {
      turns.push(battle.isPair);
      expect(!!battle.partner).toBe(battle.isPair);
      expect(!!battle.wait).toBe(!battle.isPair);
      move(battle, 'drop');
    }
    expect(turns).toEqual([true, true, true, false, false, true, true]);
  });

  it('пример из заметки: палка наверху слева, потом нижняя копия уходит вправо', () => {
    const battle = openScene('sticks');
    const hp = battle.hp;
    press(battle, 'cw', ...Array<ArenaAction>(6).fill('left'));
    expect(battle.flyer!.x).toBe(battle.partner!.flyer.x);
    while (battle.partner) {
      press(battle, 'up');
      wait(battle, 50);
    }
    // места для манёвра хватает: нижняя ещё не на чужой постройке
    const left = 21 - Math.max(...flyerCells(battle.flyer!).map(([, y]) => y));
    expect(left).toBeGreaterThan(4);
    press(battle, ...Array<ArenaAction>(10).fill('right'));
    move(battle, 'drop');
    expect(hp - battle.hp).toBe(140);
    expect(drawnField(battle.field).slice(3, 22).join('')).toBe(EMPTY.repeat(19));
  });

  it('нижняя легла первой: верхняя летит дальше и слушается', () => {
    const battle = startBattle(twins, { phase: TWINS_PHASE.unison });
    while (battle.partner) {
      press(battle, 'down');
      wait(battle, 20);
    }
    expect([battle.stage, battle.flyer!.dir]).toEqual(['flight', 'up']);
    const { x } = battle.flyer!;
    press(battle, 'left');
    expect(battle.flyer!.x).toBe(x - 1);
    press(battle, 'hold'); // менять фигуру посреди пары поздно
    expect(battle.queue.held).toBeNull();
  });

  it('пара у стены: верхней мешает башня, после её посадки нижняя закрывает ряды', () => {
    const battle = openScene('wall');
    drainEvents(battle);
    press(battle, 'right', 'right');
    expect(battle.flyer!.x).toBe(5);
    expect(drainEvents(battle)).toContainEqual({ kind: 'blocked', sides: ['up'], step: 1 });
    while (battle.partner) {
      press(battle, 'up');
      wait(battle, 50);
    }
    const { up, down } = battle.eyes,
      before = [up.hp, down.hp];
    move(battle, 'right', 'right', 'right', 'right', 'drop');
    expect([up.hp, down.hp]).toEqual([before[0], before[1] - 24]);
  });

  it('стрелка на опоре укладывает одну из пары сразу, вторая тут же свободна', () => {
    const battle = startBattle(twins, { phase: TWINS_PHASE.unison });
    for (let i = 0; i < 12 && battle.partner; i++) press(battle, 'up');
    expect(battle.partner).toBeNull();
    const { x } = battle.flyer!;
    press(battle, 'up', 'right'); // лишнее нажатие вверх нижней не мешает
    expect([battle.flyer!.dir, battle.flyer!.x]).toEqual(['down', x + 1]);
  });

  it('Hold меняет обе фигуры пары', () => {
    const battle = startBattle(twins, { phase: TWINS_PHASE.unison });
    const id = battle.flyer!.id;
    move(battle, 'hold');
    expect(battle.queue.held!.id).toBe(id);
    expect(battle.partner!.flyer.id).toBe(battle.flyer!.id);
  });

  it('верхней из пары некуда появиться: бой проигран', () => {
    const battle = startBattle(twins, { phase: TWINS_PHASE.unison });
    for (let x = 3; x < 7; x++) putBlock(battle.field, [x, 9], 'junk');
    battle.partner = null;
    Object.assign(battle.flyer!, { x: 0 });
    battle.isPair = true;
    move(battle, 'drop');
    expect(battle.status).toBe('lost');
  });
});

describe('Ярость', () => {
  it('лишний урон второму глазу не достаётся, бой идёт до второго', () => {
    const battle = startBattle(twins);
    putBlock(battle.field, [0, 0], 'junk');
    putBlock(battle.field, [0, 21], 'junk');
    wound(battle, 'up', 10_000);
    expect(battle.eyes).toMatchObject({ up: { hp: 0 }, down: { hp: EYE } });
    expect([battle.status, battle.hp]).toEqual(['play', EYE]);
    // постройка закрытого глаза рассыпалась, чужая осталась
    expect([blockAt(battle.field, 0, 0), !!blockAt(battle.field, 0, 21)]).toEqual([null, true]);
    wound(battle, 'up', 10);
    expect(battle.hp).toBe(EYE);
    wound(battle, 'down', EYE);
    expect(battle.status).toBe('won');
  });

  it('последняя фаза наступает и минуя вторую: пар нет, всё летит к выжившему', () => {
    const battle = openScene('closing');
    drainEvents(battle);
    move(battle, 'cw', ...Array<ArenaAction>(6).fill('left'), 'up', 'drop');
    expect(battle.phase).toBe(TWINS_PHASE.rage);
    const kinds = kindsOf(battle);
    expect(kinds).toEqual(expect.arrayContaining(['closed', 'enraged']));
    expect(kinds).not.toContain('grown');
    expect(kinds).not.toContain('unison');
    expect([battle.flyer!.dir, battle.wait, battle.partner]).toEqual(['down', null, null]);
    expect(battle.queue.next.every(piece => piece.dir === 'down' && !piece.isDirHidden)).toBe(true);
  });

  it('вторая фаза оборвана посреди круга: пар больше нет', () => {
    const battle = startBattle(twins, { phase: TWINS_PHASE.unison });
    wound(battle, 'down', EYE);
    settle(twins, battle); // глаз закрывается
    move(battle, 'drop');
    expect([battle.phase, battle.partner, battle.flyer!.dir]).toEqual([TWINS_PHASE.rage, null, 'up']);
  });

  it('выживший толкает постройку каждые три хода, хотя все фигуры его', () => {
    const battle = startBattle(twins, { phase: TWINS_PHASE.rage });
    drainEvents(battle);
    const pushes: boolean[] = [];
    for (let i = 0; i < 6; i++) {
      move(battle, ...Array<ArenaAction>(5).fill(i % 2 ? 'left' : 'right'), 'drop');
      pushes.push(kindsOf(battle).includes('pushed'));
    }
    expect(pushes).toEqual([false, false, true, false, false, true]);
  });

  it('впадая в ярость, выживший роняет ряды у края, остальное садится на их место', () => {
    const battle = startBattle(twins);
    for (let y = 0; y < 5; y++) putBlock(battle.field, [y, 21 - y], 'junk');
    battle.flyer!.x = 7;
    wound(battle, 'up', EYE);
    settle(twins, battle); // глаз закрывается
    battle.flyer = null;
    battle.stage = 'resolve';
    settle(twins, battle);
    expect(battle.phase).toBe(TWINS_PHASE.rage);
    expect(drawnField(battle.field).slice(-3)).toEqual([EMPTY, '....#.....', '...#......']);
    expect(kindsOf(battle)).toContain('shed');
  });

  it('последний глаз: мимо колодца толкнёт, а собранные ряды сбивают счёт', () => {
    const missed = openScene('last');
    move(missed, 'drop');
    expect(kindsOf(missed)).toContain('pushed');
    const battle = openScene('last');
    const { hp } = battle;
    move(battle, 'cw', ...Array<ArenaAction>(6).fill('right'), 'drop');
    expect(hp - battle.hp).toBe(70);
    expect(kindsOf(battle)).not.toContain('pushed');
    expect(battle.neglect.down).toBe(0);
  });
});

it('приёмы стенда работают в любой фазе и посреди полёта', () => {
  for (const trick of twins.tricks)
    for (const phase of [0, 1, 2]) {
      const battle = startBattle(twins, { phase });
      trick.run(battle);
      settle(twins, battle);
      expect(battle.status).toBe(trick.id === 'close' && phase === 2 ? 'won' : 'play');
    }
});
