// Игровой экран: вопросы, крафт, пауза, итоги, бой и забег. Панели показывают состояние и слушаются мыши и клавиш.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { launch, openLaunch } from './launch';
import { openGame } from './open-game';

async function play(page: Page, pack: string) {
  await launch(page, pack);
  await expect(page.locator('#gameScreen')).toBeVisible();
}

const stateOf = (page: Page) => page.evaluate(() => window.__game.state.game.state);

// вызвать функцию логики напрямую: ждать нужного вопроса или комнаты в тесте слишком долго
const call = (page: Page, file: string, name: string, ...args: unknown[]) =>
  page.evaluate(
    async ([file, name, args]) => {
      const path = `/src/domain/mechanics/${file}.ts`;
      (await import(path))[name as string](...(args as unknown[]));
    },
    [file, name, args] as const,
  );

test('вся страница живёт в одном корне', async ({ page }) => {
  const errors = await openGame(page);
  const outside = await page.evaluate(() =>
    [...document.body.children].filter(e => e.id !== 'root' && e.tagName !== 'SCRIPT').map(e => e.tagName),
  );
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

test('игра не ходит в сеть: шрифты лежат в проекте', async ({ page, baseURL, browserName }) => {
  const outside: string[] = [];
  const fonts: number[] = [];
  page.on('request', request => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(baseURL!)) outside.push(request.url());
  });
  page.on('response', response => {
    if (response.url().includes('.woff2')) fonts.push(response.status());
  });
  const errors = await openGame(page);
  await expect.poll(() => fonts.length).toBeGreaterThanOrEqual(4); // два шрифта, кириллица и латиница
  expect(fonts.filter(status => status >= 400)).toEqual([]);
  // Chromium 161 без окна срывает загрузку любого шрифта с толщиной 500, поэтому итог смотрим в Firefox
  if (browserName === 'firefox') {
    const loaded = () =>
      page.evaluate(() =>
        [...document.fonts]
          .filter(f => f.status === 'loaded')
          .map(f => f.family)
          .join(),
      );
    await expect.poll(loaded).toContain('Press Start 2P');
    await expect.poll(loaded).toContain('Golos Text Variable');
  }
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

test('вопрос: цифра отвечает, серия растёт, Esc закрывает и обнуляет её', async ({ page }) => {
  const errors = await openGame(page);
  await play(page, 'nature');
  await call(page, 'questions/quiz', 'openQuiz', 'rot');
  await expect(page.locator('#choices button')).toHaveCount(4);
  await expect(page.locator('#qtitle')).toHaveText('Природа');
  await expect(page.locator('body')).toBeFocused(); // пробел не выберет ответ сам
  const right = await page.evaluate(() => {
    const { options, solution } = window.__game.state.quiz;
    return options.indexOf(solution) + 1;
  });
  await page.keyboard.press(`Digit${right}`);
  await expect(page.locator('#quiz')).toHaveCount(0);
  await expect(page.locator('#streak')).toHaveText('1');
  await expect(page.locator('#pips .on')).toHaveCount(1);
  await call(page, 'questions/quiz', 'openQuiz', 'rot');
  await expect(page.locator('#quiz')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#quiz')).toHaveCount(0);
  await expect(page.locator('#streak')).toHaveText('0');
  expect(errors).toEqual([]);
});

test('вопрос: после «Отмены» открывается тот же', async ({ page }) => {
  const errors = await openGame(page);
  await play(page, 'nature');
  const text = () => page.locator('#quiz').innerText();
  await lockNext(page);
  await page.keyboard.press('ArrowUp');
  const before = await text();
  await page.keyboard.press('Escape');
  await expect(page.locator('#quiz')).toHaveCount(0);
  await expect(page.locator('#badge')).toBeVisible();
  await page.keyboard.press('ArrowUp');
  expect(await text()).toBe(before);
  await page.click('#skip');
  await page.keyboard.press('Space');
  expect(await text()).toBe(before);
  expect(errors).toEqual([]);
});

test('крафт: рецепт собирается мышью и клавишами, правая кнопка очищает клетку', async ({ page }) => {
  const errors = await openGame(page);
  await play(page, 'craft');
  const items = await page.evaluate(async () => {
    const path = '/src/domain/mechanics/questions/quiz.ts';
    const { nextQuestion, openQuiz } = await import(path);
    const { game, quiz } = window.__game.state;
    do {
      if (game.state === 'quiz') nextQuestion();
      else openQuiz('rot');
    } while (quiz.craft.mode !== 'full');
    return quiz.craft.cells.map((cell: string | null) => cell && quiz.craft.items.indexOf(cell) + 1);
  });
  const slots = page.locator('#craft .grid .slot');
  await expect(page.locator('#craft .hint')).toHaveText('Выбери предмет и клетки');
  await page.locator('.bar button').first().click();
  await expect(page.locator('.bar button').first()).toHaveAttribute('aria-pressed', 'true');
  await slots.first().click();
  await expect(slots.first().locator('canvas')).toHaveCount(1);
  await slots.first().click({ button: 'right' });
  await expect(slots.first().locator('canvas')).toHaveCount(0);
  for (const [i, item] of items.entries()) {
    if (!item) continue;
    await page.keyboard.press(`Digit${item}`);
    await slots.nth(i).click();
  }
  await page.keyboard.press('Enter');
  await expect(page.locator('#quiz')).toHaveCount(0);
  await expect(page.locator('#streak')).toHaveText('1');
  expect(errors).toEqual([]);
});

test('пауза: клавиша и кнопка, после «Продолжить» пробел роняет фигуру, а не жмёт кнопку', async ({
  page,
}) => {
  const errors = await openGame(page);
  await play(page, 'classic');
  await page.keyboard.press('KeyP');
  await expect(page.locator('#msg')).toHaveText('Пауза');
  await page.keyboard.press('KeyP');
  await expect(page.locator('#over')).toHaveCount(0);
  await page.click('#pause');
  expect(await stateOf(page)).toBe('pause');
  await page.click('#start');
  await expect(page.locator('#over')).toHaveCount(0);
  const pieces = () => page.evaluate(() => window.__game.state.game.pieces);
  const before = await pieces();
  await page.keyboard.press('Space');
  await expect.poll(pieces).toBe(before + 1);
  expect(await stateOf(page)).toBe('play');
  expect(errors).toEqual([]);
});

test('проигрыш: итоги, рекорд и новая партия с чистым счётом', async ({ page }) => {
  const errors = await openGame(page);
  await play(page, 'classic');
  await page.evaluate(() => Object.assign(window.__game.state.game, { score: 4321, lines: 12 }));
  await expect(page.locator('#score')).toHaveText(/^4\s321$/);
  await call(page, 'match/match', 'gameOver');
  await expect(page.locator('#over')).toHaveClass(/dead/);
  await expect(page.locator('#result')).toContainText('Линии12');
  await expect(page.locator('#result .record')).toHaveText('Новый рекорд!');
  await page.click('#start');
  await expect(page.locator('#over')).toHaveCount(0);
  await expect(page.locator('#score')).toHaveText('0');
  await expect(page.locator('#best')).toHaveText(/^4\s321$/);
  expect(errors).toEqual([]);
});

for (const [width, height] of [
  [1500, 900],
  [800, 600],
])
  test(`классика: без крафта и «Серии», поле выше и всё помещается: ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const errors = await openGame(page);
    await play(page, 'classic');
    await expect(page.locator('.hotbar, #streakPanel, .message')).toHaveCount(0);
    for (const box of await page.locator('#board, .side > .panel').all()) {
      const { x, y, width: w, height: h } = (await box.boundingBox())!;
      expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(width);
      expect(y + h).toBeLessThanOrEqual(height);
    }
    const tall = (await page.locator('#board').boundingBox())!.height;
    // клавиши предметов молчат, даже если ресурсы откуда-то взялись
    await page.evaluate(() => Object.assign(window.__game.state.tools.stock, { S: 9, I: 9, Y: 9 }));
    for (const key of ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'])
      await page.keyboard.press(key);
    expect(await page.evaluate(() => Boolean(window.__game.state.game.piece.tnt))).toBe(false);
    expect(await stateOf(page)).toBe('play');
    await expect(page.locator('.message')).toHaveCount(0);
    await call(page, 'match/match', 'openMenu');
    await play(page, 'nature');
    await expect(page.locator('.hotbar')).toBeVisible();
    expect((await page.locator('#board').boundingBox())!.height).toBeLessThan(tall);
    expect(errors).toEqual([]);
  });

test('крафтовая панель: предмет срабатывает по нажатию мышью и списывает ресурсы', async ({ page }) => {
  const errors = await openGame(page);
  await play(page, 'nature');
  const tnt = page.locator('#tool-tnt');
  await expect(tnt).toBeDisabled();
  await expect(page.locator('#tool-cart')).toBeHidden(); // только по чертежу в забеге
  await page.evaluate(() => {
    window.__game.state.tools.stock.Y = 4;
  });
  await expect(tnt).toBeEnabled();
  await expect(tnt.locator('.need')).toHaveText('3/3');
  await tnt.hover();
  await page.mouse.down();
  await expect(page.locator('#res-Y b')).toHaveText('1'); // ещё не отпустили
  await page.mouse.up();
  await expect(page.locator('#res-Y b')).toHaveText('1');
  await expect(page.locator('.message')).toHaveText('Динамит! Наведи и брось');
  expect(errors).toEqual([]);
});

// поле, панели и крафт: плашки не должны их закрывать
const AROUND =
  '#board, .side > .panel, .side > .stats, #bossbox, #bossSprite, #res, .tool-slot, #beatbox, .topbar nav';

// какие плашки что-то закрывают или вылезли за окно
const overlaps = (page: Page) =>
  page.evaluate(around => {
    const found: string[] = [];
    const visible = (e: Element) => e.getBoundingClientRect().width > 0;
    for (const message of [...document.querySelectorAll('#messages > *')].filter(visible)) {
      const m = message.getBoundingClientRect();
      if (m.left < 0 || m.top < 0 || m.right > innerWidth || m.bottom > innerHeight)
        found.push(`${message.textContent}: за краем окна`);
      for (const other of [...document.querySelectorAll(around)].filter(visible)) {
        const o = other.getBoundingClientRect();
        if (m.left < o.right && m.right > o.left && m.top < o.bottom && m.bottom > o.top)
          found.push(`${message.textContent}: ${other.id || other.className}`);
      }
    }
    return found;
  }, AROUND);

for (const [width, height] of [
  [1300, 800],
  [1000, 600],
  [960, 1000], // игра на половину экрана
  [800, 600],
])
  test(`плашки не закрывают поле: окно ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const errors = await openGame(page);
    await play(page, 'boss');
    await expect.poll(() => stateOf(page)).toBe('play');
    const messages = page.locator('.message');
    // пять атак подряд: остаются три последние, свежая сверху
    for (const kind of ['ink', 'hive', 'mic', 'lock', 'fire'])
      await call(page, 'bosses/boss-effects', 'landItem', kind, 4);
    await page.evaluate(() => {
      const { boss, prank } = window.__game.state;
      Object.assign(prank, { next: 'giant', warn: 2500 });
      boss.trick = { kind: 'slipper', left: 2000 };
    });
    await expect(messages).toHaveCount(3);
    await expect(messages.first()).toHaveText('Огненный шар!');
    await expect(page.locator('#prank')).toBeVisible();
    await expect(page.locator('#trick')).toBeVisible();
    expect(await overlaps(page)).toEqual([]);
    // тот же удар ещё раз не копится
    await call(page, 'bosses/boss-effects', 'landItem', 'fire', 4);
    await expect(messages).toHaveCount(3);
    await expect(messages.filter({ hasText: 'Огненный шар!' })).toHaveCount(1);
    await expect(messages).toHaveCount(0, { timeout: 9000 }); // исчезают сами, и последнее, о приёме, тоже
    expect(errors).toEqual([]);
  });

// фигура с замком легла, а ответа не было
const skipQuestion = (page: Page) =>
  page.evaluate(async () => {
    const path = '/src/domain/engine/lock.ts';
    const { lockPiece } = await import(path);
    const { game, quiz } = window.__game.state;
    Object.assign(game.piece, { t: 2, y: 14 }); // не у верха: иначе партия закончится
    quiz.locked = true;
    lockPiece();
  });
const lockNext = (page: Page) =>
  page.evaluate(() => {
    const { game, quiz } = window.__game.state;
    game.piece.t = 2;
    quiz.locked = true;
  });

// что сейчас на знаке «STOP»: он нарисован на холсте, поэтому спрашиваем у эффекта
const stopSign = (page: Page) =>
  page.evaluate(async () => {
    const path = '/src/app/canvas/field/fx.ts';
    const { fx } = (await import(path)) as typeof import('../../src/app/canvas/field/fx');
    return fx.shows.find(show => show.kind === 'stop')?.data ?? null;
  });
// всё, что должно стоять, пока знак на экране
const frozenPart = (page: Page) =>
  page.evaluate(() => {
    const { game, quiz } = window.__game.state;
    const { x, y, t } = game.piece;
    return { x, y, t, haste: quiz.hasteLeft, score: game.score };
  });

test('пропущенный вопрос: предупреждение, знак со штрафом, отсчёт и строка в итогах', async ({ page }) => {
  const errors = await openGame(page);
  await play(page, 'nature');
  await lockNext(page);
  await expect(page.locator('#badge')).toContainText('Пропустишь: 1 ряд снизу и ускорение');
  await skipQuestion(page);
  expect(await stopSign(page)).toEqual({
    title: 'Аболтус! Вопрос пропущен',
    effects: ['+1 мусорный ряд', 'Падение ×1,3 на 15 секунд'],
  });
  await lockNext(page);
  await expect(page.locator('#badge')).toContainText('Пропустишь: 2 ряда');
  await expect(page.locator('#penalty')).toHaveText('Быстрее ещё 15 с');
  await expect.poll(() => stopSign(page)).toBeNull(); // знак ушёл сам
  await expect(page.locator('#penalty')).toHaveText(/Быстрее ещё 1[0-4] с/);
  await page.evaluate(() => (window.__game.state.quiz.hasteLeft = 1));
  await expect(page.locator('#penalty')).toHaveCount(0);
  await call(page, 'match/match', 'gameOver');
  await expect(page.locator('#result')).toContainText('Пропущено вопросов1');
  expect(errors).toEqual([]);
});

test('под знаком «STOP» игра стоит и нажатия не считаются', async ({ page }) => {
  const errors = await openGame(page);
  await play(page, 'nature');
  await expect.poll(() => stateOf(page)).toBe('play');
  await expect.poll(() => page.evaluate(() => !!window.__game.state.game.piece)).toBe(true);
  await skipQuestion(page);
  const before = await frozenPart(page);
  for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowDown', 'Space']) await page.keyboard.press(key);
  await page.waitForTimeout(700);
  expect(await stopSign(page)).not.toBeNull();
  expect(await frozenPart(page)).toEqual(before);
  // пауза во время знака: он дожидается игрока
  await page.keyboard.press('KeyP');
  await expect.poll(() => stateOf(page)).toBe('pause');
  await page.waitForTimeout(2300);
  expect(await stopSign(page)).not.toBeNull();
  await page.keyboard.press('KeyP');
  await expect.poll(() => stopSign(page)).toBeNull();
  await expect.poll(async () => (await frozenPart(page)).y, { timeout: 15000 }).not.toBe(before.y);
  expect(errors).toEqual([]);
});

test('Гад на засечке метит фигуру в очереди и подменяет её', async ({ page }) => {
  const errors = await openGame(page);
  await play(page, 'boss');
  await expect.poll(() => stateOf(page)).toBe('play');
  await page.waitForTimeout(2700); // выход босса
  await page.evaluate(() => {
    const { boss } = window.__game.state;
    Object.assign(boss, { tricksDue: 1, lastTrick: 'ball', timer: 60000 });
  });
  await expect(page.locator('.message').first()).toHaveText('Гад метит фигуру!');
  await page.evaluate(() => (window.__game.state.boss.swap!.left = 1));
  await expect(page.locator('.message').first()).toHaveText('Гад подменил фигуру!');
  await expect.poll(() => page.evaluate(() => window.__game.state.boss.swap)).toBeNull();
  expect(errors).toEqual([]);
});

test('здоровье дошло до засечки: сбоку видно, что готовит босс, потом приём срабатывает', async ({
  page,
}) => {
  const errors = await openGame(page);
  await play(page, 'boss');
  await expect.poll(() => stateOf(page)).toBe('play');
  await page.waitForTimeout(2700); // выход босса
  await expect(page.locator('.notch')).toHaveCount(5);
  await expect(page.locator('.notch[data-passed]')).toHaveCount(0);
  await page.evaluate(() => Object.assign(window.__game.state.boss, { timer: 60000, lastTrick: 'swap' }));
  await call(page, 'bosses/boss', 'damageBoss', 40);
  await expect(page.locator('#trick')).toHaveText('Готовит: Мяч');
  await expect(page.locator('.notch[data-passed]')).toHaveCount(1);
  // на паузе босс ждёт
  await page.keyboard.press('Escape');
  const left = () => page.evaluate(() => window.__game.state.boss.trick?.left);
  const before = await left();
  await page.waitForTimeout(600);
  expect(await left()).toBe(before);
  await page.keyboard.press('Escape');
  await expect(page.locator('.message').first()).toHaveText('Мяч!');
  await expect(page.locator('#trick')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('список приёмов босса не выталкивает сувениры за край окна', async ({ page }) => {
  for (const height of [900, 760]) {
    await page.setViewportSize({ width: 1200, height });
    await openGame(page);
    await play(page, 'boss');
    await expect(page.locator('#bossKit .throwable')).toHaveCount(4);
    const slot = await page.locator('.tool-slot').first().boundingBox();
    expect(slot!.y + slot!.height).toBeLessThanOrEqual(height);
  }
});

test('в бою снизу лезет мусор, а когда игрок тянет, полоска краснеет', async ({ page }) => {
  const errors = await openGame(page);
  await play(page, 'boss');
  await expect.poll(() => stateOf(page)).toBe('play');
  await page.waitForTimeout(2700); // выход босса
  const junk = () => page.evaluate(() => window.__game.state.game.grid.flat().includes('junk'));
  const timer = page.locator('.junk-timer');
  await expect(timer).not.toHaveAttribute('data-fast');
  await page.evaluate(() => Object.assign(window.__game.state.boss, { pieceMs: 6500, timer: 60000 }));
  await expect(timer).toHaveAttribute('data-fast');
  await expect(page.locator('.message').first()).toHaveText('Не тяни! Мусор лезет вдвое быстрее');
  expect(await junk()).toBe(false);
  await page.evaluate(() => (window.__game.state.boss.junkLeft = 1));
  await expect.poll(junk).toBe(true);
  expect(errors).toEqual([]);
});

test('пропуск закончил партию: знака нет, сразу итоги', async ({ page }) => {
  await openGame(page);
  await play(page, 'nature');
  await page.evaluate(async () => {
    const path = '/src/domain/engine/lock.ts';
    const { lockPiece } = await import(path);
    const { game, quiz } = window.__game.state;
    // четыре верхних ряда свободны: фигура ложится, а мусор выталкивает поле под новую
    game.grid = game.grid.map((row: unknown[], y: number) =>
      row.map((_, x) => (y > 2 && x !== 4 ? 'junk' : null)),
    );
    Object.assign(game.piece, { t: 2, y: 0, x: 0 });
    Object.assign(quiz, { locked: true, skipsInRow: 2 });
    lockPiece();
  });
  await expect.poll(() => stateOf(page)).toBe('over');
  await expect.poll(() => stopSign(page)).toBeNull();
  await expect(page.locator('#result')).toContainText('Пропущено вопросов1');
});

test('ускорение за пропуск: фигура падает в 1,3 раза чаще, а на вопросе как обычно', async ({ page }) => {
  await openGame(page);
  await play(page, 'nature');
  const pauses = await page.evaluate(async () => {
    const path = '/src/app/composition/loop.ts';
    const { fallDelay } = await import(path);
    const { game, quiz } = window.__game.state;
    const measure = (state: string, hasteLeft: number) => {
      Object.assign(quiz, { hasteLeft });
      game.state = state;
      return fallDelay();
    };
    const list = [measure('play', 0), measure('play', 9000), measure('quiz', 0), measure('quiz', 9000)];
    game.state = 'pause';
    return list;
  });
  expect(pauses[0] / pauses[1]).toBeCloseTo(1.3);
  expect(pauses[3]).toBe(pauses[2]);
});

for (const [width, height] of [
  [1300, 800],
  [1000, 640],
  [960, 1000],
  [800, 600],
])
  test(`штраф и замок вместе не закрывают поле: окно ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openGame(page);
    await play(page, 'nature');
    await expect.poll(() => stateOf(page)).toBe('play');
    await skipQuestion(page);
    await lockNext(page);
    await expect(page.locator('#badge')).toBeVisible();
    await expect(page.locator('#penalty')).toHaveText(/Быстрее ещё \d+ с/, { timeout: 7000 });
    expect(await overlaps(page)).toEqual([]);
  });

test('бой: здоровье, ярость и пакости видны сразу, после выхода в меню их нет', async ({ page }) => {
  const errors = await openGame(page);
  await play(page, 'boss');
  await expect(page.locator('#bossName')).toHaveText('Гад из табакерки');
  await expect(page.locator('#bossRound')).toHaveText('раунд 1 из 7, обычный');
  await expect(page.locator('#bossSprite')).toBeVisible();
  await page.evaluate(() => {
    const { boss } = window.__game.state;
    Object.assign(boss, { hp: 50, curses: { hive: 60000 }, slippery: 2 });
  });
  await expect(page.locator('#bossHpText')).toHaveText('50 / 175');
  await expect(page.locator('#bossbox')).toHaveClass('rage');
  await expect(page.locator('.curse')).toHaveCount(2);
  await expect(page.locator('body')).toHaveClass(/boss/);
  await expect.poll(() => stateOf(page)).toBe('play');
  await page.keyboard.press('KeyP');
  await page.click('#menu');
  await expect(page.locator('body')).not.toHaveClass(/boss/);
  await expect(page.locator('#bossSprite')).toBeHidden();
  expect(errors).toEqual([]);
});

test('кирка: можно навести квадрат мышью и сломать блоки кликом', async ({ page }) => {
  const errors = await openGame(page);
  await play(page, 'craft');
  await page.evaluate(() => {
    const { game, tools } = window.__game.state;
    Object.assign(tools.stock, { I: 3, S: 2 });
    for (let y = 17; y <= 19; y++) {
      for (let x = 3; x <= 5; x++) game.grid[y][x] = 'junk';
    }
    game.grid[18][6] = 'junk';
  });
  await page.click('#tool-pick');
  await expect(page.locator('#aim')).toContainText('3×3');
  const board = (await page.locator('#board').boundingBox())!;
  const x = board.x + (4.5 / 10) * board.width;
  const y = board.y + (18.5 / 20) * board.height;
  await page.mouse.move(x, y);
  expect(await page.evaluate(() => window.__game.state.tools.aim)).toEqual({ x: 4, y: 18 });
  await page.mouse.click(x, y);
  await expect(page.locator('#aim')).toBeHidden();
  await expect
    .poll(() => page.evaluate(() => window.__game.state.game.grid.flat().filter(Boolean).length))
    .toBe(1);
  expect(await page.evaluate(() => window.__game.state.game.grid[18][6])).toBe('junk');
  expect(errors).toEqual([]);
});

test('забег: жизни, цель, ярость по клику и сборка на паузе', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const errors = await openGame(page);
  await play(page, 'rogue');
  await expect(page.locator('#choiceTitle')).toHaveText('Выбери стартовый сувенир');
  await page.keyboard.press('Digit1');
  await expect(page.locator('#choiceTitle')).toHaveText('С чего начнём?', { timeout: 10_000 });
  await expect(page.locator('#tools button:visible')).toHaveCount(1);
  await page.keyboard.press('Digit1');
  await expect.poll(() => stateOf(page)).toBe('play');
  await expect(page.locator('#runFloor')).toHaveText('Этаж 1');
  const fury = page.locator('#furyPanel');
  const flames = fury.locator('canvas.fury-flames');
  await expect(fury).toHaveClass(/charging/);
  const board = (await page.locator('#board').boundingBox())!;
  const meter = (await fury.boundingBox())!;
  const hotbar = (await page.locator('.hotbar').boundingBox())!;
  expect(meter.x).toBeCloseTo(board.x);
  expect(meter.width).toBeCloseTo(board.width);
  expect(meter.y).toBeGreaterThan(board.y + board.height);
  expect(meter.y + meter.height).toBeLessThan(hotbar.y);
  expect(hotbar.y + hotbar.height).toBeLessThanOrEqual(600);
  await expect(flames).toHaveCount(0);
  // первая карточка случайная и может подействовать сразу, поэтому сборку задаём сами
  await page.evaluate(() =>
    Object.assign(window.__game.state.run, { lives: 3, fury: 100, furyLeft: 0, cards: { temper: 1 } }),
  );
  await expect(page.locator('#runLives canvas')).toHaveCount(3);
  await expect(fury).toHaveClass(/ready/);
  await expect(fury).toContainText('Ярость готова');
  await expect(flames).toBeVisible();
  const fireFrame = () => flames.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  await expect.poll(fireFrame).not.toBe(await fireFrame());
  await expect(page.locator('#runGoalName')).not.toBeEmpty();
  // плашка комнаты держит управление, поэтому жмём, пока ярость не начнётся
  await expect(async () => {
    await fury.click();
    expect(await page.evaluate(() => window.__game.state.run.furyLeft)).toBeGreaterThan(0);
  }).toPass({ timeout: 8000 });
  await expect(fury).toHaveClass(/active/);
  await expect(flames).toHaveCount(0);
  await expect(page.locator('#furyText')).toHaveText(/^3 взрыва · \d с$/);
  await page.keyboard.press('KeyP');
  await expect(page.locator('#pauseBuild .build-item')).toHaveCount(1);
  expect(errors).toEqual([]);
});

// сразу к половине здоровья, без приёмов и мусора
async function toSecondPhase(page: Page, key: 'clown' | 'monkey' | 'octopus' | 'golem' | 'robot' | 'king') {
  await launchBoss(page, key);
  await page.evaluate(() => {
    const { boss } = window.__game.state;
    Object.assign(boss, { timer: 60000, junkLeft: 60000, notchesPassed: 9, hp: boss.maxHp / 2 });
  });
  await expect.poll(() => page.evaluate(() => window.__game.state.boss.isSecondPhase)).toBe(true);
}
async function launchBoss(page: Page, key: string) {
  await openLaunch(page, 'boss');
  await page.click(`[data-boss=${key}]`);
  await page.click('#bossPlay');
  await expect.poll(() => stateOf(page)).toBe('play');
  await page.waitForTimeout(2700); // выход босса
}

test('вторая фаза: игра ждёт, пока читают, клавиша закрывает и фигуру не роняет', async ({ page }) => {
  const errors = await openGame(page);
  await toSecondPhase(page, 'octopus');
  const pieces = () => page.evaluate(() => window.__game.state.game.pieces);
  const row = () => page.evaluate(() => window.__game.state.game.piece.y);
  const [count, before] = [await pieces(), await row()];
  await page.waitForTimeout(3500); // дольше короткой заставки
  expect(await row()).toBe(before);
  // пауза посреди объяснения открывается и закрывается как обычно
  await page.keyboard.press('Escape');
  await expect(page.locator('#over')).toBeVisible();
  await page.click('#start');
  await expect(page.locator('#over')).toHaveCount(0);
  await page.keyboard.press('Space');
  await expect.poll(row).not.toBe(before);
  expect(await pieces()).toBe(count);
  await expect(page.locator('#bossSprite')).toHaveAttribute('data-phase', '2');
  await expect(page.locator('#bossKit')).not.toContainText('Изредка кидает');
  expect(await page.evaluate(() => localStorage.getItem('blocks-boss-phases'))).toBe('["octopus"]');
  expect(errors).toEqual([]);
});

for (const [width, height] of [
  [1500, 900],
  [800, 600],
])
  test(`Король: призрак за плечом и плашка с правилом, поле свободно, окно ${width}×${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const errors = await openGame(page);
    await toSecondPhase(page, 'king');
    await page.waitForTimeout(1500); // раньше клавиша заставку не закроет
    await page.keyboard.press('ArrowLeft');
    const ghost = page.locator('#bossGhost'),
      badge = page.locator('#ghost');
    // самое длинное объяснение у Гранита: он и придёт первым
    await page.evaluate(() => {
      const { boss } = window.__game.state;
      Object.assign(boss, { summoned: ['clown', 'tree', 'octopus', 'robot'], summonRest: 100 });
    });
    await expect(badge).toContainText('Гранит Кристаллыч');
    await expect(badge.locator('.help')).toBeVisible(); // его фазу ещё не встречали
    await expect(ghost).toBeVisible();
    for (const kind of ['ink', 'mic', 'fire']) await call(page, 'bosses/boss-effects', 'landItem', kind, 4);
    expect(await overlaps(page)).toEqual([]);
    const [low, top] = await page.evaluate(() => [
      document.querySelector('#bossGhost')!.getBoundingClientRect().bottom,
      document.querySelector('#board')!.getBoundingClientRect().top,
    ]);
    expect(low).toBeLessThanOrEqual(top + 1);
    await page.evaluate(() => {
      Object.assign(window.__game.state.boss.summon!, { stage: 'active', left: 3000 });
      window.__game.state.progress.phases.push('golem');
    });
    await expect(badge).toContainText(/·\s[1-3]\sс/);
    await expect(badge.locator('.help')).toHaveCount(0); // знакомому хватает правила
    await expect(ghost).toHaveCount(0, { timeout: 8000 });
    await expect(badge).toHaveCount(0);
    expect(errors).toEqual([]);
  });

test('объяснение один раз: потом короткая заставка и запись в бестиарии', async ({ page }) => {
  const errors = await openGame(page, { 'boss-phases': '["robot"]' });
  await page.click('.bestiary-open');
  await page.click('[data-beast=robot]');
  await expect(page.locator('.beast-phase')).toContainText('отключается на 15 секунд');
  await page.click('[data-beast=golem]');
  await expect(page.locator('.beast-phase')).toContainText('ещё не встречалась');
  await page.keyboard.press('Escape');
  await expect(page.locator('#bestiary')).toHaveCount(0);

  await toSecondPhase(page, 'robot');
  const row = () => page.evaluate(() => window.__game.state.game.piece.y);
  const before = await row();
  await expect.poll(row, { timeout: 6000 }).not.toBe(before); // закрылась сама
  await expect(page.locator('.hotbar')).toHaveCount(0);
  await page.keyboard.press('Digit1');
  expect(await page.evaluate(() => !!window.__game.state.game.piece.tnt)).toBe(false);
  // на паузе бестиарий открыт сразу на этом боссе
  await page.keyboard.press('Escape');
  await page.click('.bestiary-open');
  await expect(page.locator('[data-beast=robot]')).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('БОСС РАШ: заряды копятся, Вольт отключает инструмент, поражение сбрасывает забег', async ({ page }) => {
  const errors = await openGame(page, { 'boss-phases': '["robot"]' });
  await play(page, 'boss');
  await expect(page.locator('#res')).toHaveCount(0);
  await expect(page.locator('.tool-slot:disabled')).toHaveCount(7);
  // Пропускаем заставки и доходим до Вольта через обычную выдачу наград.
  await page.evaluate(async () => {
    const campaign = '/src/domain/mechanics/bosses/campaign.ts';
    const ports = '/src/domain/ports/ports.ts';
    const { afterBoss } = await import(campaign);
    const { stage } = await import(ports);
    for (let i = 0; i < 5; i++) {
      stage.clear();
      afterBoss();
    }
    stage.clear();
    const { boss } = window.__game.state;
    boss.hp = Math.floor(boss.maxHp * 0.65);
  });
  await expect(page.locator('#bossSprite')).toHaveAttribute('data-phase', '2');
  await expect(page.locator('.tool-slot .need')).toHaveText(Array(7).fill('×2'));
  await expect.poll(() => page.evaluate(() => window.__game.state.fx.shows.length)).toBe(0);
  await page.keyboard.press('Digit1');
  await expect(page.locator('#tool-tnt .need')).toHaveText('×1');
  await expect(page.locator('#tool-tnt')).toBeDisabled();
  await expect(page.locator('#tool-tnt .shorted')).toHaveText(/⚡ 1[45]/);
  await expect(page.locator('#tool-pick')).toBeEnabled();
  await call(page, 'match/match', 'gameOver');
  await expect(page.locator('#start')).toHaveText('С первого босса');
  await page.click('#start');
  await expect(page.locator('#bossName')).toHaveText('Гад из табакерки');
  await expect(page.locator('.tool-slot .need')).toHaveText(Array(7).fill('×0'));
  expect(errors).toEqual([]);
});

test('коробка Гада: закрытая не выдаёт фигуру, поворот молчит, Hold открывает', async ({ page }) => {
  const errors = await openGame(page, { 'boss-phases': '["clown"]' });
  await toSecondPhase(page, 'clown');
  const row = () => page.evaluate(() => window.__game.state.game.piece.y);
  const before = await row();
  await expect.poll(row, { timeout: 6000 }).not.toBe(before); // заставка закрылась
  // на поле, в «Дальше» и внизу одно и то же, что бы ни лежало внутри
  const looks = await page.evaluate(async () => {
    const pieces = '/src/domain/engine/pieces.ts',
      box = '/src/app/canvas/field/surprise-box.ts',
      previews = '/src/app/canvas/field/previews.ts';
    const { createPiece } = await import(pieces);
    const { drawClosedPiece } = await import(box);
    const { drawPreview } = await import(previews);
    const { now } = performance;
    performance.now = () => 500; // крышка на месте
    const shots = [0, 1, 2, 3, 4, 5, 6].map(t => {
      const view = document.createElement('canvas');
      Object.assign(view, { width: 300, height: 700 });
      const c = view.getContext('2d')!,
        piece = { ...createPiece(t), isBoxed: true };
      drawClosedPiece(c, piece);
      c.translate(0, 610);
      drawPreview(c, piece, 0, 3);
      return view.toDataURL();
    });
    performance.now = now;
    const { game } = window.__game.state;
    game.piece = { ...createPiece(2), isBoxed: true };
    game.canHold = true;
    return shots;
  });
  expect(new Set(looks).size).toBe(1);
  await page.keyboard.press('ArrowUp');
  expect(await page.evaluate(() => window.__game.state.game.piece.s)).toBe(0);
  await page.keyboard.press('KeyC');
  await expect(page.locator('.message').first()).toHaveText('Сюрприз! Коробка открылась');
  expect(await page.evaluate(() => window.__game.state.game.held?.t)).toBe(2);
  expect(errors).toEqual([]);
});

test('Бабиздюля крадёт фигуру из Hold, а за два ряда роняет обратно', async ({ page }) => {
  const errors = await openGame(page, { 'boss-phases': '["monkey"]' });
  await toSecondPhase(page, 'monkey');
  const theft = () =>
    page.evaluate(() => {
      const { boss, game } = window.__game.state;
      return { stage: boss.theft?.stage, held: game.held?.t ?? null, piece: game.piece.t };
    });
  const row = () => page.evaluate(() => window.__game.state.game.piece.y);
  const before = await row();
  await expect.poll(row, { timeout: 6000 }).not.toBe(before); // заставка закрылась
  const { piece } = await theft();
  await page.keyboard.press('KeyC');
  expect((await theft()).held).toBe(piece);
  await page.evaluate(() => (window.__game.state.boss.theftRest = 1));
  await expect.poll(async () => (await theft()).stage).toBe('warn');
  await expect(page.locator('#throws')).toBeVisible(); // рука тянется к Hold
  await page.evaluate(() => (window.__game.state.boss.theft!.left = 1));
  await expect.poll(async () => (await theft()).stage).toBe('away');
  await expect(page.locator('.message').first()).toHaveText('Украла фигуру из Hold!');
  await page.keyboard.press('KeyC');
  expect((await theft()).held).toBeNull();
  await call(page, 'bosses/boss-phases', 'countTheftRows', 2);
  expect(await theft()).toMatchObject({ stage: undefined, held: piece });
  await expect(page.locator('.message').first()).toHaveText('Уронила твою фигуру!');
  expect(errors).toEqual([]);
});
