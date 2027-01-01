// Бот для контрольного прогона. Время идёт по нашим часам, поэтому две минуты партии занимают секунды,
// а результат не зависит от скорости компьютера.
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openLaunch, pressStart } from './launch';

declare global {
  interface Window {
    // без типов: проверки меняют состояние как угодно, в том числе так, как игра сама не может
    __game: any;
    __frame: () => number;
  }
}

// ставит свои часы, убирает звук и рисование до загрузки игры
export async function prepareReplay(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('blocks-guide', '1');
    localStorage.setItem('blocks-guide-modes', 'quiz,rhythm,boss,rogue,climb');
    for (const key of ['glow', 'crt']) localStorage.setItem('blocks-' + key, 'off');
    let now = 1000;
    let waiting: FrameRequestCallback[] = [];
    performance.now = () => now;
    window.requestAnimationFrame = callback => waiting.push(callback);
    window.setInterval = (() => 0) as unknown as typeof window.setInterval; // планировщик музыки
    Object.assign(window, { AudioContext: undefined, webkitAudioContext: undefined });
    // ходу партии пиксели не нужны, а без них прогон в разы быстрее; рисование проверяет smoke
    const canvas = CanvasRenderingContext2D.prototype;
    for (const name of [
      'fillRect',
      'clearRect',
      'strokeRect',
      'drawImage',
      'fill',
      'stroke',
      'fillText',
      'strokeText',
    ] as const)
      canvas[name] = () => {};
    window.__frame = () => {
      now += 16;
      const due = waiting;
      waiting = [];
      for (const callback of due) callback(now);
      return now;
    };
  });
}

// waitForFunction проверяет раз в кадр, а кадры здесь остановлены: не успела игра загрузиться сразу, и он зависнет
export const waitForGame = (page: Page) =>
  expect.poll(() => page.evaluate(() => Boolean(window.__game)), { timeout: 30_000 }).toBe(true);

export async function playMatch(page: Page, pack: string, seed: number, seconds: number) {
  await page.goto('/');
  await waitForGame(page);
  await openLaunch(page, pack);
  await page.evaluate(n => {
    window.__game.seed(n);
    // у «Ритмики» одно зерно проверяет мягкий режим, другое хардкор
    window.__game.state.settings.rhythmMode = n === 7 ? 'soft' : 'hard';
    // а у рогалика сложность
    window.__game.state.settings.runLevel = n === 7 ? 'normal' : 'nightmare';
  }, seed);
  await pressStart(page);
  return page.evaluate(runBot, { seed, seconds });
}

// выполняется на странице целиком, поэтому не может ссылаться ни на что снаружи
function runBot({ seed, seconds }: { seed: number; seconds: number }) {
  const { game, quiz, tools, boss, run, cat, climb, rhythm, prank, settings } = window.__game.state;
  type Matrix = number[][];

  // свой ряд случайных чисел: решения бота не должны сдвигать случайность партии
  let dice = seed * 7919;
  const chance = (p: number) => (dice = (dice * 16807) % 2147483647) / 2147483647 < p;
  const pickOf = (n: number) => (dice = (dice * 16807) % 2147483647) % n;

  const key = (code: string, type = 'keydown') => {
    const event = new KeyboardEvent(type, { code, bubbles: true, cancelable: true });
    // настоящее время нажатия с нашими часами не совпадает
    Object.defineProperty(event, 'timeStamp', { value: performance.now() });
    dispatchEvent(event);
  };
  const press = (code: string) => {
    key(code);
    key(code, 'keyup');
  };
  const act = (action: string) => press(settings.binds[action][0]);

  // ---------- куда поставить фигуру ----------
  const hits = (m: Matrix, x: number, y: number) =>
    m.some((r, j) =>
      r.some((v, i) => v && (x + i < 0 || x + i > 9 || y + j > 19 || game.grid[y + j]?.[x + i])),
    );
  const turn = (m: Matrix) => m.map((r, y) => r.map((_, x) => m[m.length - 1 - x][y]));

  function rate(m: Matrix, x: number, y: number) {
    const full = game.grid.map((r: unknown[]) => r.map(Boolean));
    m.forEach((r, j) => r.forEach((v, i) => v && y + j >= 0 && (full[y + j][x + i] = true)));
    const left = full.filter((r: boolean[]) => !r.every(Boolean));
    const rows = 20 - left.length;
    let holes = 0,
      bumps = 0,
      before = -1,
      total = 0;
    for (let c = 0; c < 10; c++) {
      const top = left.findIndex((r: boolean[]) => r[c]);
      const height = top < 0 ? 0 : left.length - top;
      if (top >= 0) for (let r = top; r < left.length; r++) if (!left[r][c]) holes++;
      if (before >= 0) bumps += Math.abs(height - before);
      before = height;
      total += height;
    }
    return rows * 8 - holes * 7 - bumps * 1.5 - total * 0.5;
  }

  let planned: unknown = null;
  let target = { turns: 0, x: 0 };
  let tries = 0;
  function plan() {
    if (planned === game.piece) return;
    planned = game.piece;
    tries = 0;
    let best = -Infinity;
    let m: Matrix = game.piece.m;
    const spins = game.piece.t === 1 || game.piece.tnt ? 1 : 4;
    for (let turns = 0; turns < spins; turns++) {
      for (let x = -2; x < 10; x++) {
        let y = game.piece.y;
        if (hits(m, x, y)) continue;
        while (!hits(m, x, y + 1)) y++;
        const score = rate(m, x, y);
        if (score > best) {
          best = score;
          target = { turns, x };
        }
      }
      m = turn(m);
    }
  }

  function movePiece() {
    // в ритме жмём около удара, иногда нарочно мимо
    if (rhythm.pos !== null && !chance(0.02)) {
      if (!window.__game.onMark()) return;
    }
    plan();
    if (++tries === 1) {
      if (run.active && run.fury >= 100) act('fury');
      if (run.active && cat.fish > 1) act('fish');
      if (chance(0.06)) return act('hold');
      if (chance(0.12)) return act(['tnt', 'pick', 'bucket', 'cart', 'magnet', 'rewind'][pickOf(6)]);
    }
    if (tries > 24) act('drop');
    else if (target.turns) {
      target.turns--;
      act('rot');
    } else if (game.piece.x > target.x) act('left');
    else if (game.piece.x < target.x) act('right');
    else if (chance(0.15)) act('down');
    else act('drop');
  }

  // ---------- вопросы и карточки ----------
  function answer() {
    const right = chance(0.8);
    if (quiz.options.length) {
      const good = quiz.options.indexOf(quiz.solution);
      press('Digit' + (1 + (right ? good : pickOf(quiz.options.length))));
      return;
    }
    if (!right) return press('Escape');
    const slots = document.querySelectorAll<HTMLElement>('#craft .grid .slot');
    quiz.craft.cells.forEach((item: string | null, i: number) => {
      if (!item || quiz.craft.placed[i]) return;
      press('Digit' + (1 + quiz.craft.items.indexOf(item)));
      slots[i].click();
    });
    press('Enter');
  }

  // UPGRADER: первая вещь на случайную цель или сразу к боссу
  function useMachine(machine: HTMLElement) {
    if (machine.dataset.result) return press('Enter');
    const free = (id: string) => [
      ...document.querySelectorAll<HTMLButtonElement>(`#${id} .upg-tile:enabled`),
    ];
    const items = free('upgraderItems'),
      targets = free('upgraderShelf');
    const start = document.getElementById('upgraderStart') as HTMLButtonElement;
    if (!start.disabled) return press('Enter');
    if (chance(0.3) || !items.length || !targets.length) return press('Escape');
    items[0].click();
    press('Digit' + (1 + pickOf(3))); // рычаг риска
    targets[pickOf(targets.length)].click();
  }

  function choose() {
    const machine = document.getElementById('upgrader');
    if (machine) return useMachine(machine);
    const cards = [...document.querySelectorAll<HTMLButtonElement>('#choiceCards .card')];
    const open = cards.map((c, i) => (c.disabled ? -1 : i)).filter(i => i >= 0);
    const skip = document.getElementById('choiceSkip')!;
    if (chance(0.1)) press('KeyR');
    else if (open.length && (skip.hidden || chance(0.8))) press('Digit' + (1 + open[pickOf(open.length)]));
    else if (!skip.hidden) skip.click();
  }

  // ---------- запись партии ----------
  const COLORS = ['#38c6ea', '#f8c734', '#a874f2', '#5ccb55', '#f0545c', '#4a78ee', '#f58d33'];
  const LETTERS: Record<string, string> = {
    water: 'w',
    junk: 'x',
    hard: 'h',
    crack: 'c',
    bomb: 'b',
    cream: 'm',
    stone: 's',
    ice: 'i',
    sand: 'n',
    lava: 'v',
  };
  const letter = (c: string | null) =>
    !c ? '.' : c.startsWith('rb') ? '*' : ('IOTSZJL'[COLORS.indexOf(c)] ?? LETTERS[c] ?? '?');
  const list = (o: object) =>
    Object.entries(o)
      .map(([k, v]) => `${k}:${typeof v === 'number' ? Math.round(v) : v}`)
      .join(' ') || '-';

  function describe(time: number) {
    const p = game.piece;
    const lines = [
      `--- ${time} с: ${game.state}`,
      `очки ${game.score}, ряды ${game.lines}, уровень ${game.level}, фигур ${game.pieces}, комбо ${game.combo}`,
      `фигура ${p.t}${p.prank ? ' ' + p.prank : ''}${p.el ? ' ' + p.el : ''}${p.tnt ? ' tnt' : ''} x${p.x} y${p.y} s${p.s}, дальше ${game.queue.map((q: { t: number }) => q.t).join('')}, hold ${game.held?.t ?? '-'}`,
      `ресурсы ${list(tools.stock)}, серия ${quiz.streak}, замок ${quiz.locked}`,
    ];
    if (rhythm.pos !== null)
      lines.push(`ритм: место ${rhythm.pos.toFixed(1)}, комбо ${rhythm.combo}, промахов ${rhythm.misses}`);
    if (game.mode === 'boss' && boss.mode === 'campaign') lines.push('заряды ' + list(tools.charges));
    if (boss.key)
      lines.push(
        `босс ${boss.key} ${boss.hp}/${boss.maxHp}, место ${boss.lane}, летит ${boss.items.map((o: { kind: string; col: number; phase: string }) => `${o.kind}@${o.col} ${o.phase}`).join(', ') || '-'}`,
        `пакости ${list(boss.curses)}`,
      );
    if (run.active)
      lines.push(
        `этаж ${run.floor}, ${run.phase} ${run.type}, жизней ${run.lives}, ярость ${Math.round(run.fury)}, рыба ${cat.fish}, пакость ${prank.kind}`,
        `карточки ${list(run.cards)}; реликвии ${run.relics.join(' ') || '-'}; трофеи ${run.trophies.join(' ') || '-'}; сувениры ${run.souvenirs.join(' ') || '-'}`,
      );
    if (run.climb) lines.push(`подъём: ступень ${climb.step}, осколков ${climb.shards}`);
    const rows = game.grid.map((r: (string | null)[]) => r.map(letter).join(''));
    const top = rows.findIndex((r: string) => r !== '..........');
    return [...lines, ...(top < 0 ? [] : rows.slice(top))].join('\n');
  }

  // ---------- партия ----------
  const log: string[] = [];
  const frames = Math.round((seconds * 1000) / 16);
  for (let n = 1; n <= frames; n++) {
    window.__frame();
    if (n % 5 === 0) {
      if (game.state === 'play') movePiece();
      else if (game.state === 'quiz' && n % 60 === 0) answer();
      else if (game.state === 'choice' && n % 60 === 0) choose();
      else if (game.state === 'aim') press('Enter');
      else if (game.state === 'over' && n % 60 === 0) {
        log.push(describe(Math.round((n * 16) / 1000)));
        document.getElementById('start')!.click();
        // у битвы, рогалика и «Подъёма» кнопка ведёт на свой экран
        for (const id of ['bossPlay', 'setupPlay', 'climbPlay']) document.getElementById(id)?.click();
      }
    }
    if (n % 625 === 0) log.push(describe((n * 16) / 1000));
  }
  return log.join('\n\n') + '\n';
}
