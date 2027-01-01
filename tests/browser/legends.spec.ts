// Легендарные боссы в самой игре: выбор, заставка, бой с клавиатуры, пауза, концовка.
import { type Page, expect, test } from '@playwright/test';
import { openGame, readSaved } from './open-game';

const BOSSES = ['magnitude', 'twins', 'eater', 'keeper', 'architect', 'singularity'];

async function openBattle(page: Page, choice: string) {
  const errors = await openGame(page);
  await page.locator('#modes [data-mode="boss"]').click();
  await page.locator(`[data-legend="${choice}"]`).click();
  await page.locator('#bossPlay').click();
  await expect(page.locator('#cutscene')).toBeVisible();
  return errors;
}
const stage = (page: Page) => page.evaluate(() => window.__game.state.legend.stage);
const moves = (page: Page) => page.evaluate(() => window.__game.state.legend.battle?.moves ?? 0);

for (const boss of BOSSES)
  test(`${boss}: заставка, бой и победа без ошибок`, async ({ page }) => {
    const errors = await openBattle(page, boss);
    // вся заставка по кускам: ждать её целиком долго
    await page.evaluate(async () => {
      const { legend } = window.__game.state,
        total = legend.left;
      for (let k = 0.02; k < 1; k += 0.03) {
        legend.left = total * (1 - k);
        await new Promise(requestAnimationFrame);
      }
    });
    await expect.poll(() => stage(page)).toBe('fight');
    await expect
      .poll(
        async () => {
          for (const key of ['ArrowLeft', 'KeyX', 'ArrowUp', 'Space']) await page.keyboard.press(key);
          return moves(page);
        },
        { timeout: 20_000 },
      )
      .toBeGreaterThan(1);
    await page.evaluate(() => {
      const { battle } = window.__game.state.legend;
      Object.assign(battle!, { hp: 0, steps: [], flyer: null, status: 'won' });
      battle!.events.push({ kind: 'won' });
    });
    await expect.poll(() => stage(page)).toBe('outro');
    await expect(page.locator('#legendOver')).toBeVisible({ timeout: 15_000 });
    expect(await readSaved(page, 'legend-wins')).toContain(boss);
    await page.locator('#legendNext').click();
    await expect(page.locator(`[data-legend="${boss}"]`)).toHaveClass(/won/);
    expect(errors).toEqual([]);
  });

test('пробел пропускает заставку, пауза открывается и закрывается, выход ведёт к выбору', async ({
  page,
}) => {
  const errors = await openBattle(page, 'rush');
  await expect(page.locator('#legendRound')).toHaveText('БОСС РАШ: 1 из 6');
  await page.keyboard.press('Space');
  await expect(page.locator('#cutscene')).toHaveCount(0);
  await page.keyboard.press('KeyP');
  await expect(page.locator('#legendOver')).toContainText('Пауза');
  await page.keyboard.press('KeyP');
  await expect(page.locator('#legendOver')).toHaveCount(0);
  await page.locator('#pause').click();
  await page.locator('#legendLeave').click();
  await expect(page.locator('#legendCards')).toBeVisible();
  // после легендарного обычный бой запускается как раньше
  await page.locator('#bossCards [data-mode="campaign"]').click();
  await page.locator('#bossPlay').click();
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'game');
  expect(errors).toEqual([]);
});

test('клавиши игрока: занятая стрелкой возвращается к обычной, F свободна, если у босса нет приёма', async ({
  page,
}) => {
  await openBattle(page, 'keeper');
  await page.keyboard.press('Space');
  await page.evaluate(() =>
    Object.assign(window.__game.state.settings.binds, { drop: ['ArrowUp'], hold: ['KeyF'] }),
  );
  await expect(page.locator('.legend-keys')).toContainText('Пробел');
  await expect.poll(() => page.evaluate(() => window.__game.state.legend.battle!.stage)).toBe('flight');
  await page.keyboard.press('KeyF');
  expect(await page.evaluate(() => window.__game.state.legend.battle!.queue.held)).not.toBeNull();
  await page.keyboard.press('Space');
  await expect.poll(() => moves(page)).toBe(1);
});

test('пауза останавливает звук, а выход с неё возвращает; выбор босса помнится', async ({ page }) => {
  await openBattle(page, 'magnitude');
  const sound = () => page.evaluate(() => window.__game.state.audio.ctx?.state);
  await expect.poll(sound).toBe('running');
  await page.keyboard.press('KeyP');
  await expect.poll(sound).toBe('suspended');
  await page.locator('#legendLeave').click();
  await expect.poll(sound).toBe('running');
  await expect(page.locator('[data-legend="magnitude"]')).toHaveAttribute('aria-pressed', 'true');
});

// шестой этаж пройден, добычу пропустили: плашка седьмого этажа
async function reachLegends(page: Page) {
  const errors = await openGame(page);
  await page.locator('#modes [data-mode="rogue"]').click();
  await page.locator('#setupPlay').click();
  await page.locator('#choiceCards .card').first().waitFor();
  await page.evaluate(async () => {
    const { run, game } = window.__game.state;
    Object.assign(run, { floor: 6, lives: 2, legends: ['magnitude', 'twins', 'singularity'] });
    game.state = 'play';
    const { nextFloor } = await import('/src/domain/mechanics/run/run-boss.ts' as string);
    nextFloor();
  });
  return errors;
}

test('рогалик: причмочка, лавка, легенда с сердцами, пауза, добыча и поражение', async ({ page }) => {
  const errors = await reachLegends(page);
  const title = page.locator('#choiceTitle');
  await expect(title).toHaveText('Выбери причмочку', { timeout: 10_000 });
  await expect(page.locator('#choiceText')).toHaveText('Этаж 7 из 9');
  await page.locator('#choiceSkip').click();
  await expect(page.locator('#choiceText')).toContainText('Магнитуда');
  await page.keyboard.press('Digit1');
  await expect(title).toHaveText('Лавка');
  await page.locator('#choiceSkip').click();
  await expect(page.locator('#cutscene')).toBeVisible();
  await page.keyboard.press('Space');
  await expect.poll(() => stage(page)).toBe('fight');
  await expect(page.locator('#legendRun')).toContainText('Этаж 7 из 9');
  await expect(page.locator('#legendLives .px')).toHaveCount(2);

  // складываем башню, пока не кончится первое сердце
  await expect
    .poll(
      async () => {
        await page.keyboard.press('Space');
        return page.locator('#legendLives .px').count();
      },
      { timeout: 30_000, intervals: [50] },
    )
    .toBe(1);
  expect(await page.evaluate(() => window.__game.state.legend.battle!.status)).toBe('play');

  await page.keyboard.press('KeyP');
  await expect(page.locator('#legendLeave')).toHaveText('В меню');
  await page.locator('#legendNext').click();
  await page.evaluate(() => {
    const { battle } = window.__game.state.legend;
    Object.assign(battle!, { hp: 0, steps: [], flyer: null, status: 'won' });
    battle!.events.push({ kind: 'won' });
  });
  await expect(title).toHaveText('Добыча с босса', { timeout: 15_000 });
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'game');
  await page.locator('#choiceSkip').click();
  await expect(title).toHaveText('Выбери причмочку', { timeout: 10_000 });
  await page.locator('#choiceSkip').click();
  await page.keyboard.press('Digit1');
  await page.locator('#choiceSkip').click();
  await expect(page.locator('#cutscene')).toBeVisible();
  await page.keyboard.press('Space');
  await expect.poll(() => stage(page)).toBe('fight');
  await page.evaluate(() => {
    const { battle } = window.__game.state.legend;
    window.__game.state.run.lives = 0;
    Object.assign(battle!, { steps: [], flyer: null, status: 'lost' });
    battle!.events.push({ kind: 'lost', blocks: [] });
  });
  await expect(page.locator('#over')).toContainText('Забег окончен', { timeout: 15_000 });
  await expect(page.locator('#result')).toContainText('8 из 9');
  await page.locator('#menu').click();
  await expect(page.locator('#modes [data-mode="rogue"]')).toContainText('лучший этаж: 8 из 9');
  expect(errors).toEqual([]);
});

test('рогалик: сувениры, кот и ярость работают на Магнитуде с клавиш и мышью', async ({ page }) => {
  const errors = await reachLegends(page);
  await page.evaluate(() => {
    const { run, tools, cat } = window.__game.state;
    Object.assign(run, { souvenirs: ['tnt', 'cart', 'cat'], fury: 100 });
    Object.assign(tools.stock, { S: 30, I: 30, Y: 30 });
    cat.fish = 2;
  });
  await page.locator('#choiceSkip').click({ timeout: 10_000 });
  await page.keyboard.press('Digit2');
  await page.keyboard.press('Escape');
  await expect(page.locator('#cutscene')).toBeVisible();
  await page.keyboard.press('Space');
  await expect.poll(() => stage(page)).toBe('fight');
  await expect(page.locator('.hotbar')).toHaveCount(1);

  const hp = () => page.evaluate(() => window.__game.state.legend.battle!.hp);
  const drop = async () => {
    const before = await moves(page);
    await expect
      .poll(async () => {
        await page.keyboard.press('Space');
        return moves(page);
      })
      .toBeGreaterThan(before);
  };
  await drop();
  await drop();

  // F у Магнитуды занята киркой, ярость переехала на R
  await expect(page.locator('#furyPanel')).toContainText('R');
  await expect
    .poll(async () => {
      await page.keyboard.press('KeyR'); // пока фигура не вылетела, нажатие пропадает
      return page.locator('#furyPanel').textContent();
    })
    .toContain('3 фигуры');

  const full = await hp();
  await expect
    .poll(async () => {
      await page.locator('#tool-cart').click();
      return hp();
    })
    .toBeLessThan(full);

  await drop();
  await expect
    .poll(async () => {
      await page.keyboard.press('KeyE');
      return page.evaluate(() => window.__game.state.cat.fish);
    })
    .toBeLessThan(2);

  await expect
    .poll(async () => {
      await page.keyboard.press('Digit1');
      return page.evaluate(() => !!window.__game.state.legend.battle!.flyer?.isTnt);
    })
    .toBe(true);
  expect(errors).toEqual([]);
});

test('рогалик: выход в меню с паузы заканчивает забег', async ({ page }) => {
  const errors = await reachLegends(page);
  await page.locator('#choiceSkip').click({ timeout: 10_000 });
  await page.keyboard.press('Digit2');
  await page.keyboard.press('Escape');
  await expect(page.locator('#cutscene')).toBeVisible();
  await page.keyboard.press('Space');
  await expect.poll(() => stage(page)).toBe('fight');
  await page.keyboard.press('KeyP');
  await page.locator('#legendLeave').click();
  await expect(page.locator('#menuScreen')).toBeVisible();
  expect(await page.evaluate(() => window.__game.state.run.active)).toBe(false);
  expect(errors).toEqual([]);
});

test('«Подъём»: 13-й этаж, победа над Сингулярностью, осколки и новая ступень', async ({ page }) => {
  const errors = await openGame(page);
  await page.locator('#modes [data-mode="climb"]').click();
  await page.locator('#climbPlay').click();
  await page.locator('#choiceCards .card').first().waitFor();
  await page.evaluate(async legends => {
    const { run, game } = window.__game.state;
    Object.assign(run, { floor: 12, legends });
    game.state = 'play';
    const { nextFloor } = await import('/src/domain/mechanics/run/run-boss.ts' as string);
    nextFloor();
  }, BOSSES);
  await expect(page.locator('#choiceText')).toHaveText('Этаж 13 из 13', { timeout: 10_000 });
  // вкладку закрыли перед последним боссом
  await page.reload();
  await expect(page.locator('#modes [data-mode="climb"]')).toContainText('этаж 13 из 13');
  await page.locator('#modes [data-mode="climb"]').click();
  await expect(page.locator('#savedRun')).toContainText('Впереди: Сингулярность');
  await page.locator('#climbContinue').click();
  await page.locator('#choiceSkip').click({ timeout: 10_000 });
  await page.keyboard.press('Digit1');
  await page.locator('#choiceSkip').click();
  await expect(page.locator('#cutscene')).toBeVisible();
  await page.keyboard.press('Space');
  await expect.poll(() => stage(page)).toBe('fight');
  await expect(page.locator('#legendRun')).toContainText('Этаж 13 из 13');
  await page.evaluate(() => {
    const { battle } = window.__game.state.legend;
    Object.assign(battle!, { hp: 0, steps: [], flyer: null, status: 'won' });
    battle!.events.push({ kind: 'won' });
  });
  await expect(page.locator('#over')).toContainText('Забег пройден!', { timeout: 20_000 });
  await expect(page.locator('#result')).toContainText('13 из 13');
  await expect(page.locator('#result')).toContainText('+24');
  await page.locator('#start').click();
  await expect(page.locator('#climbShards')).toHaveText('24');
  await expect(page.locator('#climbContinue')).toHaveCount(0);
  await expect(page.locator('.climb-step').nth(1)).toBeEnabled();
  expect(errors).toEqual([]);
});
