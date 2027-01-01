// Слой света и ЭЛТ: включён сразу, выключается в настройках, а если не вышло, игра идёт без него.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openGame, readSaved } from './open-game';

async function startGame(page: Page) {
  await page.click('[data-mode=classic]');
  await page.click('#setupPlay');
}

// сколько точек серого листа изменил слой: свет прибавляет, ЭЛТ затемняет. Свет и ЭЛТ на разных холстах.
// Читать холст WebGL можно только в том кадре, где он нарисован
const litPixels = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>(done =>
        requestAnimationFrame(() => {
          const layer = document.getElementById('glow')!.getBoundingClientRect();
          const copy = document.createElement('canvas');
          Object.assign(copy, { width: layer.width, height: layer.height });
          const c = copy.getContext('2d')!;
          c.fillStyle = '#808080';
          c.fillRect(0, 0, copy.width, copy.height);
          for (const source of document.querySelectorAll<HTMLCanvasElement>('#glow canvas')) {
            const { left, top, width, height } = source.getBoundingClientRect();
            if (width) c.drawImage(source, left - layer.left, top - layer.top, width, height);
          }
          const { data } = c.getImageData(0, 0, copy.width, copy.height);
          done(data.filter((value, i) => i % 4 === 0 && Math.abs(value - 128) > 4).length);
        }),
      ),
  );

async function expectGameRuns(page: Page) {
  const before = await page.evaluate(() => window.__game.state.game.piece.y);
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => page.evaluate(() => window.__game.state.game.piece.y)).toBeGreaterThan(before);
}

const canUseWebGL = (page: Page) =>
  page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2')));

test('в новой игре свет и ЭЛТ выключены', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('blocks-guide', '1');
    localStorage.setItem('blocks-guide-modes', 'quiz,rhythm,boss,rogue,climb');
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__game);
  await page.click('#open');
  await page.click('[role=tab]:has-text("Картинка")');
  await expect(page.locator('#glowOn')).toHaveAttribute('aria-checked', 'false');
  await expect(page.locator('#crtOn')).toHaveAttribute('aria-checked', 'false');
  await expect(page.locator('#glow canvas')).toHaveCount(0);
});

test('выключенный слой не грузится', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', r => requests.push(r.url()));
  await openGame(page);
  await startGame(page);
  await expectGameRuns(page);
  await expect(page.locator('#glow canvas')).toHaveCount(0);
  expect(requests.filter(url => /glow-scene/.test(url))).toEqual([]);
});

test('свечение и ЭЛТ включаются в настройках и запоминаются', async ({ page }) => {
  const errors = await openGame(page);
  test.skip(!(await canUseWebGL(page)), 'в этом браузере нет WebGL');
  await page.click('#open');
  await page.click('[role=tab]:has-text("Картинка")');
  await page.click('#glowOn');
  await expect(page.locator('#glowOn')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#crtOn')).toHaveAttribute('aria-checked', 'false');
  expect(await readSaved(page, 'glow')).toBe('on');

  await page.reload();
  await page.waitForFunction(() => window.__game);
  await startGame(page);
  await expect(page.locator('#glow > canvas')).toBeVisible();
  await expect.poll(() => litPixels(page)).toBeGreaterThan(500); // свет вокруг фигуры
  const glowOnly = await litPixels(page);

  await page.click('#open');
  await page.click('[role=tab]:has-text("Картинка")');
  await page.click('#crtOn');
  await page.keyboard.press('Escape');
  await expect(page.locator('#crtOn')).toHaveCount(0); // пока окно закрывается, клавиши игры не работают
  await page.keyboard.press('KeyP');
  await expect.poll(() => litPixels(page)).toBeGreaterThan(glowOnly * 3); // ЭЛТ закрывает всё поле

  await page.click('#open');
  await page.click('#glowOn');
  await page.click('#crtOn');
  await expect(page.locator('#glow')).toBeHidden();
  expect(await readSaved(page, 'glow')).toBe('off');
  expect(errors).toEqual([]);
});

test('нет WebGL: игра идёт, а настройки говорят почему', async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      kind: string,
      options?: unknown,
    ) {
      return kind.startsWith('webgl') ? null : Reflect.apply(getContext, this, [kind, options]);
    } as typeof getContext;
  });
  const errors = await openGame(page, { glow: 'on' });
  await startGame(page);
  await expectGameRuns(page);
  await expect(page.locator('#glow')).toBeHidden();
  await page.click('#open');
  await page.click('[role=tab]:has-text("Картинка")');
  await expect(page.locator('#glowFailed')).toBeVisible();
  expect(errors).toEqual([]);
});

test('библиотека не загрузилась: игра идёт без слоя', async ({ page }) => {
  await page.route(/glow-scene/, route => route.abort());
  const errors = await openGame(page, { glow: 'on', crt: 'on' });
  await startGame(page);
  await expectGameRuns(page);
  await expect(page.locator('#glow')).toBeHidden();
  expect(errors).toEqual([]);
});

test('видеокарта сбросила слой: игра идёт, свет возвращается', async ({ page }) => {
  const errors = await openGame(page, { glow: 'on' });
  test.skip(!(await canUseWebGL(page)), 'в этом браузере нет WebGL');
  await startGame(page);
  await expect.poll(() => litPixels(page)).toBeGreaterThan(500);
  await page.evaluate(() => {
    const gl = document.querySelector<HTMLCanvasElement>('#glow > canvas')!.getContext('webgl2')!;
    const reset = gl.getExtension('WEBGL_lose_context')!;
    Object.assign(window, { __restore: () => reset.restoreContext() });
    reset.loseContext();
  });
  await page.waitForTimeout(300);
  await expectGameRuns(page);
  await page.evaluate(() => (window as unknown as { __restore(): void }).__restore());
  await expect.poll(() => litPixels(page)).toBeGreaterThan(500);
  expect(errors).toEqual([]);
});
