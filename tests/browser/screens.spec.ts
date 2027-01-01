// Экраны вокруг партии: меню, выбор босса, «Подъём», карточки. Показывают сохранённое и слушаются клавиш.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { launch, openLaunch, pressStart } from './launch';
import { openGame, readSaved } from './open-game';

const stateOf = (page: Page) => page.evaluate(() => window.__game.state.game.state);

// где стоят элементы: смена выбора не должна ничего сдвигать
const placesOf = (page: Page, selector: string) =>
  page
    .locator(selector)
    .evaluateAll(all => all.map(e => [(e as HTMLElement).offsetLeft, (e as HTMLElement).offsetTop]));

const START_BUTTONS = '.menu-actions .btn';

test('меню: режим запоминается, рекорды видны на карточках, кнопки «Играть» нет', async ({ page }) => {
  const errors = await openGame(page, {
    best: '12345',
    'classic-best': '678',
    'run-best': '4',
    climb: '{"shards":60,"open":4,"step":3,"best":3,"levels":{}}',
  });
  await expect(page.locator('#menuBest')).toHaveText(/^Рекорд: 12\s345$/);
  await expect(page.locator('#modes .scene-card')).toHaveCount(6);
  await expect(page.locator('#menuScreen .primary')).toHaveCount(0);
  await expect(page.locator('[data-mode=rogue] .scene-info')).toHaveText('лучший этаж: 4 из 9');
  await expect(page.locator('[data-mode=climb] .scene-info')).toHaveText('ступень 4, осколков: 60');
  await page.click('[data-mode=classic]');
  await expect(page.locator('.setup-about')).toContainText('Рекорд: 678');
  await page.click('#setupBack');
  await expect(page.locator('#menuBest')).toHaveText('Рекорд «Классики»: 678');
  expect(await readSaved(page, 'mode')).toBe('classic');
  await page.reload();
  await expect(page.locator('#menuBest')).toHaveText('Рекорд «Классики»: 678');
  expect(errors).toEqual([]);
});

for (const viewport of [
  { width: 1300, height: 800 },
  { width: 800, height: 600 },
])
  test(`меню ${viewport.width}×${viewport.height}: карточка под мышью больше, остальные на месте`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openGame(page);
    const overflow = () =>
      page.evaluate(() => {
        const { scrollHeight, clientHeight, scrollWidth, clientWidth } = document.documentElement;
        return [scrollHeight - clientHeight, scrollWidth - clientWidth];
      });
    const places = await placesOf(page, `#modes .scene-card, ${START_BUTTONS}`);
    for (const mode of ['classic', 'quiz', 'rhythm', 'boss', 'rogue', 'climb']) {
      const card = page.locator(`[data-mode=${mode}]`);
      const { width } = (await card.boundingBox())!;
      await card.hover();
      await expect.poll(async () => (await card.boundingBox())!.width / width).toBeCloseTo(1.06, 2);
      expect(await placesOf(page, `#modes .scene-card, ${START_BUTTONS}`)).toEqual(places);
      expect(await overflow()).toEqual([0, 0]);
      await page.mouse.move(0, 0);
    }
  });

test('вопросы: тема и сложность запоминаются и попадают в партию', async ({ page }) => {
  const errors = await openGame(page);
  await page.click('[data-mode=quiz]');
  await expect(page.locator('[data-topic]')).toHaveCount(5);
  await expect(page.locator('[data-topic=nature]')).toHaveAttribute('aria-pressed', 'true');
  const places = await placesOf(page, `.scene-card, .chip-row label, ${START_BUTTONS}`);
  await page.click('[data-topic=hard]');
  await page.click('label:has(#level-nightmare)');
  await expect(page.locator('#levelSpeed')).toContainText('каждые 5 рядов');
  expect(await placesOf(page, `.scene-card, .chip-row label, ${START_BUTTONS}`)).toEqual(places);
  await page.reload();
  await page.click('[data-mode=quiz]');
  await expect(page.locator('[data-topic=hard]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#level-nightmare')).toBeChecked();
  await page.dblclick('[data-topic=craft]');
  await expect(page.locator('#matchTitle')).toHaveText('Крафт');
  await expect(page.locator('#level')).toHaveText('5'); // кошмар начинается на четыре уровня быстрее
  expect(errors).toEqual([]);
});

test('вопросы: случайная тема выпадает на каждую партию и меняет вид', async ({ page }) => {
  await openGame(page, { mode: 'quiz', 'quiz-topic': 'random' });
  await page.click('[data-mode=quiz]');
  await expect(page.locator('[data-topic=random]')).toHaveAttribute('aria-pressed', 'true');
  await page.click('#setupPlay');
  const seen = new Set<string>();
  for (let i = 0; i < 30; i++) {
    const [topic, theme, title] = await page.evaluate(async () => {
      const { game } = window.__game.state;
      const path = '/src/domain/mechanics/match/match.ts';
      const { startGame } = await import(path);
      game.state = 'over';
      startGame();
      return [game.topic, game.theme, document.getElementById('matchTitle')!.textContent!];
    });
    seen.add(`${topic} ${theme} ${title}`);
  }
  expect([...seen].sort()).toEqual([
    'craft cave Крафт',
    'hard castle Хардкор',
    'javascript editor JavaScript',
    'nature jungle Природа',
  ]);
});

test('ритмика: режим ритма сохраняется, вопросов нет, ничего не прыгает', async ({ page }) => {
  const errors = await openGame(page, { 'rhythm-quiz': 'craft' }); // так было до патча 4.1
  await page.click('[data-mode=rhythm]');
  await expect(page.locator('#setupScreen fieldset')).toHaveCount(1);
  const places = await placesOf(page, `.chip-row label, ${START_BUTTONS}`);
  await page.click('label:has(#rhythm-mode-hard)');
  await expect(page.locator('#rhythmModeText')).toContainText('Только удары песни');
  expect(await placesOf(page, `.chip-row label, ${START_BUTTONS}`)).toEqual(places);
  expect(await readSaved(page, 'rhythm-mode')).toBe('hard');
  await page.click('#setupPlay');
  await expect(page.locator('#matchTitle')).toHaveText('Ритмика');
  expect(await page.evaluate(() => window.__game.state.quiz.enabled)).toBe(false);
  expect(errors).toEqual([]);
});

test('рогалик: сложность выбирают до старта, она запоминается и меняется перед новым забегом', async ({
  page,
}) => {
  const errors = await openGame(page);
  await page.click('[data-mode=rogue]');
  await expect(page.locator('#level-normal')).toBeChecked();
  const places = await placesOf(page, `.screen-note, .chip-row label, ${START_BUTTONS}`);
  for (const level of ['easy', 'hard', 'nightmare']) {
    await page.click(`label:has(#level-${level})`);
    expect(await placesOf(page, `.screen-note, .chip-row label, ${START_BUTTONS}`)).toEqual(places);
  }
  await expect(page.locator('#levelCards canvas')).toHaveCount(4); // у каждой сложности своя картинка
  await expect(page.locator('label:has(#level-nightmare)')).toContainText('1 сердце');
  expect(await readSaved(page, 'run-level')).toBe('nightmare');
  await page.reload();
  await page.click('[data-mode=rogue]');
  await expect(page.locator('#level-nightmare')).toBeChecked();
  await page.click('#setupPlay');
  await expect(page.locator('#choiceTitle')).toHaveText('Выбери стартовый сувенир');
  expect(
    await page.evaluate(() => {
      const { level, lives } = window.__game.state.run;
      return [level, lives];
    }),
  ).toEqual(['nightmare', 1]);
  await page.evaluate(async () => {
    const choices = '/src/domain/mechanics/rewards/choice.ts',
      match = '/src/domain/mechanics/match/match.ts';
    (await import(choices)).closeChoice();
    (await import(match)).gameOver();
  });
  await page.click('#start');
  await expect(page.locator('#setupScreen')).toBeVisible();
  await expect(page.locator('#level-nightmare')).toBeChecked();
  expect(await page.evaluate(() => window.__game.state.run.active)).toBe(false);
  expect(errors).toEqual([]);
});

// один клик открывает экран режима, а партию начинает только его кнопка
const MODE_SCREENS = {
  classic: { start: '#setupPlay', state: 'play' },
  quiz: { start: '#setupPlay', state: 'play' },
  rhythm: { start: '#setupPlay', state: 'play' },
  boss: { start: '#bossPlay', state: 'play' },
  climb: { start: '#climbPlay', state: 'choice' },
  rogue: { start: '#setupPlay', state: 'choice' },
};
for (const [mode, { start, state }] of Object.entries(MODE_SCREENS))
  test(`меню: «${mode}» открывается с одного клика, партия начинается с кнопки`, async ({ page }) => {
    const errors = await openGame(page);
    await page.click(`[data-mode=${mode}]`);
    await expect(page.locator('#menuScreen')).toHaveCount(0);
    await expect(page.locator(start)).toBeVisible();
    expect(await stateOf(page)).toBe('idle');
    await page.click(start);
    await expect(page.locator('#gameScreen')).toBeVisible();
    expect(await stateOf(page)).toBe(state);
    expect(errors).toEqual([]);
  });

test('меню: лишние клики по карточке ничего не нажимают на открывшемся экране', async ({ page }) => {
  await openGame(page);
  // карточка закрывает собой место, где потом окажутся «Играть», тема и сложность
  for (const [mode, target] of [
    ['classic', '#setupPlay'],
    ['quiz', '[data-topic=hard]'],
    ['rogue', 'label:has(#level-nightmare)'],
  ]) {
    await page.click(`[data-mode=${mode}]`);
    const { x, y, width, height } = (await page.locator(target).boundingBox())!;
    await page.click('#setupBack');
    await page.locator(`[data-mode=${mode}]`).evaluate(
      (card, [left, top, w, h]) =>
        Object.assign(card.style, {
          position: 'fixed',
          left: `${left}px`,
          top: `${top}px`,
          width: `${w}px`,
          height: `${h}px`,
          zIndex: 9,
        }),
      [x, y, width, height],
    );
    await page.mouse.click(x + width / 2, y + height / 2, { clickCount: 4, delay: 20 });
    await expect(page.locator('#setupScreen')).toBeVisible();
    await page.waitForTimeout(300);
    expect(await stateOf(page)).toBe('idle');
    await page.click('#setupBack');
  }
  expect([await readSaved(page, 'quiz-topic'), await readSaved(page, 'run-level')]).toEqual([null, null]);
});

test('экран, который ещё не загрузился, появляется сам', async ({ page }) => {
  let release = () => {};
  const waiting = new Promise<void>(resolve => (release = resolve));
  await page.route(/screens\/battle/, async route => {
    await waiting;
    await route.continue();
  });
  await page.addInitScript(() => {
    localStorage.setItem('blocks-guide', '1');
    localStorage.setItem('blocks-guide-modes', 'quiz,rhythm,boss,rogue,climb');
  });
  await page.goto('/', { waitUntil: 'commit' }); // событие load ждёт и этот файл
  await page.click('[data-mode=boss]');
  await expect(page.locator('#menuScreen')).toHaveCount(0);
  await expect(page.locator('#bossScreen')).toHaveCount(0);
  release();
  await expect(page.locator('#bossScreen')).toBeVisible();
});

test('карточки: лишний клик вдогонку к двойному ничего не выбирает', async ({ page }) => {
  await openGame(page);
  await page.click('[data-mode=rogue]');
  await page.click('#setupPlay', { clickCount: 4, delay: 20 });
  await expect(page.locator('#choiceScreen')).toBeVisible();
  const title = await page.locator('#choiceTitle').textContent();
  await page.waitForTimeout(300);
  await expect(page.locator('#choiceTitle')).toHaveText(title!); // сувенир ещё не выбран
  await page.locator('#choiceScreen .card').first().click();
  await expect(page.locator('#choiceTitle')).not.toHaveText(title!);
});

test('меню после партии показывает новый рекорд', async ({ page }) => {
  const errors = await openGame(page, { best: '99999' });
  await openLaunch(page, 'classic');
  await expect(page.locator('.setup-about')).not.toContainText('Рекорд'); // общий рекорд классике не засчитан
  await pressStart(page);
  await expect(page.locator('#gameScreen')).toBeVisible();
  await page.evaluate(async () => {
    window.__game.state.game.score = 777;
    const path = '/src/domain/mechanics/match/match.ts';
    (await import(path)).gameOver();
  });
  await page.click('#menu');
  await expect(page.locator('#menuBest')).toHaveText('Рекорд «Классики»: 777');
  expect([await readSaved(page, 'classic-best'), await readSaved(page, 'best')]).toEqual(['777', '99999']);
  expect(errors).toEqual([]);
});

test('битва: выбор босса и сложности сохраняется и попадает в бой', async ({ page }) => {
  const errors = await openGame(page, { 'boss-campaign': '2', 'boss-wins': '{"king":4}' });
  await openLaunch(page, 'boss');
  await expect(page.locator('[data-mode=campaign]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-mode=campaign]')).toHaveAttribute('data-won', '★ обычный');
  await expect(page.locator('.boss-card.won')).toHaveCount(2);
  await expect(page.locator('#bossAboutItems')).toHaveCount(0);
  await page.click('[data-mode=king]');
  await expect(page.locator('#bossAboutText')).toContainText('616 здоровья');
  await expect(page.locator('#bossAboutItems .throwable')).toHaveCount(3);
  await page.click('label:has(#level-nightmare)');
  await expect(page.locator('#bossAboutText')).toContainText('1441 здоровья');
  await page.click('#bossBack');
  await expect(page.locator('#menuScreen')).toBeVisible();
  await page.click('[data-mode=boss]');
  await expect(page.locator('[data-mode=king]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#level-nightmare')).toBeChecked();
  await page.click('#bossPlay');
  await expect(page.locator('#bossHpText')).toHaveText('1441 / 1441');
  await expect(page.locator('.hotbar')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('битва: портреты живые, а холсты не пустые сразу после открытия', async ({ page }) => {
  await openGame(page);
  await page.waitForLoadState('networkidle'); // экран битвы догружается, пока открыто меню
  const frames = await page.evaluate(async () => {
    document.querySelector<HTMLButtonElement>('[data-mode=boss]')!.click();
    const canvas = document.querySelector<HTMLCanvasElement>('canvas[data-boss=clown]')!;
    const first = canvas.toDataURL();
    const empty = document.createElement('canvas');
    Object.assign(empty, { width: canvas.width, height: canvas.height });
    const seen = new Set([first]);
    for (const until = performance.now() + 1500; performance.now() < until;) {
      await new Promise(requestAnimationFrame);
      seen.add(canvas.toDataURL());
    }
    return { isEmpty: first === empty.toDataURL(), different: seen.size };
  });
  expect(frames.isEmpty).toBe(false);
  expect(frames.different).toBeGreaterThan(1);
});

test('«Подъём»: закрытые ступени не выбрать, пробел после покупки не покупает ещё раз', async ({ page }) => {
  const errors = await openGame(page, {
    climb: '{"shards":60,"open":3,"step":3,"best":2,"levels":{}}',
  });
  await openLaunch(page, 'climb');
  await expect(page.locator('.climb-step:disabled')).toHaveCount(7);
  await expect(page.locator('.climb-step.active')).toHaveCount(3);
  await page.click('.climb-step:nth-child(2)');
  await expect(page.locator('.climb-step.active')).toHaveCount(2);
  const pouch = page.locator('.workshop-item', { hasText: 'Запас в дорогу' });
  await pouch.click();
  await page.keyboard.press('Space');
  await expect(page.locator('#climbShards')).toHaveText('52');
  await expect(pouch.locator('.pips .on')).toHaveCount(1);
  await expect(pouch.locator('.price')).toHaveText('16');
  await expect(page.locator('.workshop-item', { hasText: 'Крепкое сердце' })).toBeEnabled();
  expect(JSON.parse((await readSaved(page, 'climb'))!)).toMatchObject({
    shards: 52,
    step: 2,
    levels: { pouch: 1 },
  });
  await page.click('#climbPlay');
  await expect(page.locator('#gameScreen')).toBeVisible();
  expect(errors).toEqual([]);
});

// выбор посреди забега, без самого забега
const offer = (page: Page, freeRolls: number) =>
  page.evaluate(async rolls => {
    const { run, tools } = window.__game.state;
    window.__game.seed(11);
    Object.assign(tools.stock, { S: 3, I: 0, Y: 0 });
    Object.assign(run, { active: true, floor: 1, cards: { heart: 2 }, freeRolls: rolls });
    const path = '/src/domain/mechanics/rewards/rewards.ts';
    (await import(path)).offerCards('Выбери причмочку', () => {});
  }, freeRolls);

test('карточки: сменить можно, пока есть чем платить, цифра выбирает', async ({ page }) => {
  const errors = await openGame(page);
  await launch(page, 'classic');
  await offer(page, 1);
  const reroll = page.locator('#choiceReroll');
  await expect(page.locator('#choiceCards .card')).toHaveCount(3);
  await expect(page.locator('#choiceBuild .build-item i')).toHaveText('2');
  await expect(reroll).toHaveText('Сменить бесплатно');
  await page.keyboard.press('KeyR');
  await expect(reroll).toHaveText('Сменить за 2 ресурса');
  const before = await page.locator('#choiceCards').innerText();
  await reroll.click();
  await expect(reroll).toBeDisabled();
  expect(await page.locator('#choiceCards').innerText()).not.toBe(before);
  await page.keyboard.press('Digit1');
  await expect(page.locator('#choiceScreen')).toHaveCount(0);
  await expect(page.locator('body')).toBeFocused();
  expect(await stateOf(page)).toBe('play');
  expect(errors).toEqual([]);
});

test('карточки: «Пропустить» закрывает выбор, и пробел снова роняет фигуру', async ({ page }) => {
  const errors = await openGame(page);
  await launch(page, 'classic');
  await offer(page, 0);
  await page.click('#choiceSkip');
  await expect(page.locator('#choiceScreen')).toHaveCount(0);
  const pieces = () => page.evaluate(() => window.__game.state.game.pieces);
  const before = await pieces();
  await page.keyboard.press('Space');
  await expect.poll(pieces).toBe(before + 1);
  expect(errors).toEqual([]);
});

for (const viewport of [
  { width: 1300, height: 800 },
  { width: 800, height: 600 },
])
  test(`карточки лежат на подложке без прокрутки: ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openGame(page);
    await launch(page, 'rogue');
    const cards = page.locator('#choiceCards .card');
    const inner = async () => {
      const board = (await page.locator('.choice-board').boundingBox())!;
      for (const card of await cards.all()) {
        const box = (await card.boundingBox())!;
        expect(box.x).toBeGreaterThan(board.x);
        expect(box.x + box.width).toBeLessThan(board.x + board.width);
        expect(box.y + box.height).toBeLessThan(board.y + board.height);
      }
      expect(
        await page
          .locator('#choiceScreen')
          .evaluate(e => [e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth]),
      ).toEqual([0, 0]);
    };
    await expect(page.locator('#choiceTitle')).toHaveText('Выбери стартовый сувенир');
    await expect(cards).toHaveCount(3);
    await inner();
    await cards.nth(1).click();
    await expect(page.locator('#choiceTitle')).toHaveText('С чего начнём?', { timeout: 10_000 });
    await inner();
  });

// третий этаж, выбрана дверь с машиной; roll: где встанет стрелка
async function openMachine(page: Page, roll: number) {
  const errors = await openGame(page);
  await launch(page, 'rogue');
  await page.locator('#choiceCards .card').first().waitFor();
  await page.evaluate(
    async ([value, random, rewards]) => {
      const { run, tools } = window.__game.state;
      Object.assign(run, {
        floor: 3,
        cards: { temper: 1, heavy: 3 },
        relics: ['umbrella'],
        souvenirs: ['tnt'],
        phase: 'done',
      });
      Object.assign(tools.stock, { S: 6, I: 6, Y: 6 });
      const { setRandomSource } = await import(random);
      const { closeChoice } = await import(rewards + 'choice.ts');
      const { openUpgrader } = await import(rewards + 'upgrader.ts');
      const { startRunBoss } = await import(rewards + '../run/run-boss.ts');
      closeChoice();
      openUpgrader(startRunBoss);
      setRandomSource(() => value);
    },
    [roll, '/src/domain/common/random.ts', '/src/domain/mechanics/rewards/'] as const,
  );
  await expect(page.locator('#upgrader')).toBeVisible();
  return errors;
}
const stake = (page: Page, name: string) => page.locator('#upgraderItems .upg-tile', { hasText: name });
const goal = (page: Page) =>
  page.locator('#upgraderShelf .upg-tile[data-kind=relic]:not([data-legendary]):enabled').first();

for (const [width, height] of [
  [1500, 900],
  [800, 600],
])
  test(`UPGRADER ${width}×${height}: две вещи в ставке, рычаг риска, удача`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const errors = await openMachine(page, 0.3);
    const start = page.locator('#upgraderStart'),
      chance = page.locator('.upg-chance b'),
      result = page.locator('.upg-result');
    await expect(start).toBeDisabled();
    await goal(page).click();
    await stake(page, 'Вспыльчивость').click();
    await expect(chance).toHaveText('18%');
    await stake(page, 'Тяжёлые ряды').click();
    await expect(chance).toHaveText('70%');
    await page.getByLabel('Вспыльчивость: убрать').click();
    await expect(chance).toHaveText('52%');
    // рычаг: мышью и цифрой; шансы всех режимов видны сразу
    const levers = page.locator('.upg-risk-keys button');
    await expect(levers.locator('b')).toHaveText(['52%', '37%', '21%']);
    await levers.nth(2).click();
    await expect(chance).toHaveText('21%');
    await page.keyboard.press('Digit1');
    await expect(chance).toHaveText('52%');
    const name = await page.locator('.upg-target strong').textContent();
    await start.click();
    await expect(result).toHaveCount(0); // стрелка ещё крутится
    await expect(result).toContainText('ПОВЕЗЛО!', { timeout: 8000 });
    await expect(result).toContainText(name!);
    // итог не закрывает круг со стрелкой, и всё помещается без прокрутки
    const [wheel, plate] = await Promise.all([
      page.locator('.upg-wheel').boundingBox(),
      result.boundingBox(),
    ]);
    expect(wheel!.y + wheel!.height).toBeLessThanOrEqual(plate!.y);
    const fits = await page
      .locator('#upgrader')
      .evaluate(e => [e.scrollHeight <= e.clientHeight, e.scrollWidth <= e.clientWidth]);
    expect(fits).toEqual([true, true]);
    await page.getByRole('button', { name: 'Забрать' }).click();
    const { cards, relics } = await page.evaluate(() => window.__game.state.run);
    expect([cards, relics.length]).toEqual([{ temper: 1 }, 2]);
    expect(errors).toEqual([]);
  });

test('UPGRADER, ва-банк: с целью приходит вторая вещь, обе видны в итоге', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 });
  const errors = await openMachine(page, 0.1);
  await goal(page).click();
  await stake(page, 'Тяжёлые ряды').click();
  await page.keyboard.press('Digit3');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter'); // остановить
  await expect(page.locator('.upg-bonus')).toContainText('И ещё:');
  await expect(page.locator('.upg-prize canvas')).toBeVisible();
  const gone = await page
    .locator('#upgrader')
    .evaluate(e => [e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth]);
  expect(gone).toEqual([0, 0]);
  await page.keyboard.press('Enter');
  expect(errors).toEqual([]);
});

test('UPGRADER с клавиатуры: стрелку можно не ждать, ставка сгорела, потом босс', async ({ page }) => {
  const errors = await openMachine(page, 0.99);
  await stake(page, 'Динамит').click();
  await goal(page).click(); // после ставки: часть целей без динамита недоступна
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter'); // остановить
  await expect(page.locator('.upg-result')).toContainText('Сгорело: Динамит');
  await page.keyboard.press('Enter');
  await expect(page.locator('#upgraderStart')).toBeDisabled(); // запуск один
  await expect(page.locator('.upg-risk')).toContainText('Запуск был один');
  await expect(stake(page, 'Динамит')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#upgrader')).toHaveCount(0);
  expect(await page.evaluate(() => window.__game.state.run.phase)).toBe('boss');
  expect(errors).toEqual([]);
});

// забег, который дошёл до этажа floor и оборвался вместе с вкладкой
async function breakOffRun(page: Page, mode: 'rogue' | 'climb', floor = 2) {
  await launch(page, mode);
  while ((await stateOf(page)) === 'choice') await page.keyboard.press('Digit1');
  await page.evaluate(async to => {
    const path = '/src/domain/mechanics/run/run-boss.ts';
    const { game, run } = window.__game.state;
    game.score = 1234;
    const { nextFloor } = await import(path);
    while (run.floor < to) nextFloor();
  }, floor);
  await page.reload();
  await page.waitForFunction(() => window.__game);
}
const runOf = (page: Page) =>
  page.evaluate(() => {
    const { run, game } = window.__game.state;
    return { floor: run.floor, score: game.score, souvenirs: run.souvenirs.length };
  });

test('рогалик: после перезагрузки забег продолжается с начала этажа', async ({ page }) => {
  const errors = await openGame(page);
  await breakOffRun(page, 'rogue');
  await expect(page.locator('[data-mode=rogue] .scene-info')).toHaveText('продолжить: этаж 2 из 9');
  await page.click('[data-mode=rogue]');
  await expect(page.locator('#savedRun')).toContainText('этаж 2 из 9');
  await page.click('#setupPlay');
  await expect(page.locator('#gameScreen')).toBeVisible();
  expect(await runOf(page)).toEqual({ floor: 2, score: 1234, souvenirs: 1 });
  // «Новый забег» начинает сначала, со сложностью, выбранной на этом же экране
  await page.reload();
  await page.click('[data-mode=rogue]');
  await page.click('label:has(#level-hard)');
  await page.click('#newRun');
  await expect(page.locator('#choiceTitle')).toHaveText('Выбери стартовый сувенир');
  expect(await page.evaluate(() => window.__game.state.run.level)).toBe('hard');
  expect(errors).toEqual([]);
});

test('рогалик: забег продолжается и с этажа легенды', async ({ page }) => {
  const errors = await openGame(page);
  await breakOffRun(page, 'rogue', 7);
  await page.click('[data-mode=rogue]');
  await expect(page.locator('#savedRun')).toContainText('этаж 7 из 9');
  await page.click('#setupPlay');
  await expect(page.locator('#choiceTitle')).toHaveText('Выбери причмочку');
  expect(await runOf(page)).toMatchObject({ floor: 7, score: 1234 });
  expect(errors).toEqual([]);
});

test('«Подъём»: «Продолжить» есть, только пока есть сохранённый забег', async ({ page }) => {
  const errors = await openGame(page);
  await openLaunch(page, 'climb');
  await expect(page.locator('#climbContinue')).toHaveCount(0);
  await page.click('#climbBack');
  await breakOffRun(page, 'climb');
  await openLaunch(page, 'climb');
  await page.click('#climbContinue');
  await expect(page.locator('#gameScreen')).toBeVisible();
  expect(await runOf(page)).toMatchObject({ floor: 2, score: 1234 });
  expect(errors).toEqual([]);
});

test('крафт: карточка «Сплав» рядом с редкими, в сборке одна вещь, рецепт открыт в обучении', async ({
  page,
}) => {
  const errors = await openGame(page);
  await page.click('[data-mode=rogue]');
  await page.click('#setupPlay');
  await page.locator('#choiceCards .card').first().waitFor();
  await page.evaluate(async () => {
    const { run } = window.__game.state;
    Object.assign(run, { souvenirs: ['tnt'], relics: ['shrapnel', 'spread', 'palette'], fusions: [] });
    const { offerRelics } = await import('/src/domain/mechanics/rewards/rewards.ts' as string);
    const loot = () => offerRelics('Добыча с босса', loot, undefined, true);
    loot();
  });
  const fusion = page.locator('.card.fusion');
  await expect(fusion).toContainText('Краскобомба');
  await expect(fusion).toContainText('Внутри: Мегазаряд и Цепная реакция');
  await expect(page.locator('#choiceBuild .build-item')).toHaveCount(3);
  await page.keyboard.press('Digit4');
  await expect(fusion).toHaveCount(0);
  await expect(page.locator('#choiceBuild .build-item')).toHaveCount(2);
  await expect(page.locator('#choiceBuild .build-item.fusion')).toHaveAttribute('title', /Краскобомба/);
  expect(await readSaved(page, 'fusions')).toBe('["paintBomb"]');
  expect(errors).toEqual([]);
});
