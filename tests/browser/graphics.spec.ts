// Рисование на видеокарте: картинка та же, что у холста, а если видеокарта подвела, игра идёт дальше.
import { type Page, expect, test } from '@playwright/test';
import { openGame, readSaved } from './open-game';

const isOnGpu = (page: Page) => page.evaluate(() => window.__game.state.graphics.isOnGpu);
const canUseWebGL = (page: Page) =>
  page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2')));

async function startGame(page: Page) {
  await page.click('[data-mode=classic]');
  await page.click('#setupPlay');
}
async function openPictureTab(page: Page) {
  await page.click('#open');
  await page.click('[role=tab]:has-text("Картинка")');
}
// сколько точек поля закрашено
const fieldPixels = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.getElementById('board') as HTMLCanvasElement;
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    return data.filter((value, i) => i % 4 === 3 && value > 200).length;
  });
async function expectGameRuns(page: Page) {
  const before = await page.evaluate(() => window.__game.state.game.piece.y);
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => page.evaluate(() => window.__game.state.game.piece.y)).toBeGreaterThan(before);
  await expect.poll(() => fieldPixels(page)).toBeGreaterThan(3000); // фигура нарисована
}

test('PixiJS рисует то же, что холст', async ({ page }) => {
  await openGame(page);
  test.skip(!(await canUseWebGL(page)), 'в этом браузере нет WebGL');
  const { mean, spoiled } = await page.evaluate(async () => {
    const [size, block] = [320, 4]; // сравниваем плитками 4×4: сглаживание краёв у видеокарты своё
    const path = '/src/app/canvas/pixi/renderer.ts';
    const { createPixiPainter } = (await import(
      /* @vite-ignore */ path
    )) as typeof import('../../src/app/canvas/pixi/renderer');
    const sprite = Object.assign(document.createElement('canvas'), { width: 4, height: 4 });
    const s = sprite.getContext('2d')!;
    ['#e33', '#3e3', '#33e', '#ee3'].forEach((color, i) => {
      s.fillStyle = color;
      s.fillRect((i % 2) * 2, i > 1 ? 2 : 0, 2, 2);
    });
    const draw = (c: CanvasRenderingContext2D | import('../../src/app/canvas/pixi/brush').Brush) => {
      c.fillStyle = '#223';
      c.fillRect(0, 0, size, size);
      c.fillStyle = 'это не цвет'; // холст такое пропускает
      c.strokeStyle = 'hsl(40 90% 60%)';
      c.lineWidth = 4;
      c.strokeRect(10, 10, 60, 40);
      c.setLineDash([10, 6]);
      c.strokeRect(10, 60, 60, 40);
      c.setLineDash([]);
      c.save();
      c.translate(120, 50);
      c.rotate(0.5);
      c.globalAlpha = 0.7;
      c.imageSmoothingEnabled = false;
      c.drawImage(sprite, -30, -30, 60, 60);
      c.drawImage(sprite, 2, 0, 2, 2, 40, -30, 30, 30);
      c.restore();
      // кольцо: внутренний круг обведён в обратную сторону
      c.fillStyle = '#7de8e0cc';
      c.beginPath();
      c.arc(250, 60, 40, 0, Math.PI * 2);
      c.arc(250, 60, 18, 0, Math.PI * 2, true);
      c.fill();
      const round = c.createRadialGradient(60, 180, 10, 60, 180, 50);
      round.addColorStop(0, '#fff');
      round.addColorStop(1, '#f500');
      c.fillStyle = round;
      c.fillRect(0, 120, 120, 120);
      const straight = c.createLinearGradient(130, 130, 200, 200);
      for (const [i, color] of ['#e8413c', '#ffd24a', '#3fa7ff'].entries())
        straight.addColorStop(i / 2, color);
      c.fillStyle = straight;
      c.fillRect(130, 130, 70, 70);
      c.save();
      c.beginPath();
      c.arc(260, 170, 35, 0, Math.PI * 2);
      c.clip();
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = '#804020';
      c.fillRect(220, 150, 80, 30);
      c.fillRect(250, 130, 20, 80);
      c.restore();
      c.beginPath();
      c.moveTo(20, 300);
      c.bezierCurveTo(60, 220, 100, 340, 150, 260);
      c.quadraticCurveTo(170, 230, 190, 300);
      c.stroke();
      c.font = '700 28px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#fff';
      c.fillText('Блоки', 250, 270);
    };
    const [gpu, cpu] = [0, 0].map(() =>
      Object.assign(document.createElement('canvas'), { width: size, height: size }),
    );
    const painter = await createPixiPainter();
    painter.record(gpu, draw)();
    draw(cpu.getContext('2d')!);
    painter.destroy();
    const [a, b] = [gpu, cpu].map(canvas => canvas.getContext('2d')!.getImageData(0, 0, size, size).data);
    let [total, bad] = [0, 0];
    for (let top = 0; top < size; top += block)
      for (let left = 0; left < size; left += block) {
        let sum = 0;
        for (let y = top; y < top + block; y++)
          for (let x = left; x < left + block; x++) sum += a[(y * size + x) * 4] - b[(y * size + x) * 4];
        const off = Math.abs(sum) / block ** 2;
        total += off;
        if (off > 40) bad++;
      }
    return { mean: total / (size / block) ** 2, spoiled: bad };
  });
  expect(mean).toBeLessThan(1.5);
  expect(spoiled).toBeLessThan(12);
});

test('видеокарта рисует игру, а выключатель возвращает обычный холст', async ({ page }) => {
  const errors = await openGame(page, { gpu: 'always' });
  test.skip(!(await canUseWebGL(page)), 'в этом браузере нет WebGL');
  await expect.poll(() => isOnGpu(page)).toBe(true);
  await startGame(page);
  await expectGameRuns(page);
  await openPictureTab(page);
  await page.click('#gpuOn');
  await expect(page.locator('#gpuOn')).toHaveAttribute('aria-checked', 'false');
  expect(await isOnGpu(page)).toBe(false);
  expect(await readSaved(page, 'gpu')).toBe('off');
  await page.keyboard.press('Escape');
  await expect(page.locator('#gpuOn')).toHaveCount(0);
  await page.keyboard.press('KeyP');
  await expectGameRuns(page);
  expect(errors).toEqual([]);
});

test('нет WebGL: рисует холст, а настройки говорят почему', async ({ page }) => {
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
  const errors = await openGame(page);
  await startGame(page);
  await expectGameRuns(page);
  expect(await isOnGpu(page)).toBe(false);
  await openPictureTab(page);
  await expect(page.locator('#gpuFailed')).toBeVisible();
  expect(errors).toEqual([]);
});

test('копия с видеокарты медленная: рисует холст, а настройки говорят почему', async ({ page }) => {
  await page.addInitScript(() => {
    // видеокарта будто настоящая, но каждая копия с неё занимает 10 мс, как бывает в Firefox
    const { getContext } = HTMLCanvasElement.prototype;
    const cards = new WeakSet<object>();
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      kind: string,
      options?: object,
    ) {
      const easy = { ...options, failIfMajorPerformanceCaveat: false };
      const context = Reflect.apply(getContext, this, [kind, kind === 'webgl2' ? easy : options]);
      if (kind === 'webgl2' && context) cards.add(this);
      return context;
    } as typeof getContext;
    const { getParameter } = WebGL2RenderingContext.prototype;
    WebGL2RenderingContext.prototype.getParameter = function (name: number) {
      const value = getParameter.call(this, name);
      return typeof value === 'string' && /swiftshader|llvmpipe/i.test(value) ? 'GeForce' : value;
    };
    const { drawImage } = CanvasRenderingContext2D.prototype;
    CanvasRenderingContext2D.prototype.drawImage = function (this: unknown, ...at: unknown[]) {
      const end = performance.now() + 10;
      while (cards.has(at[0] as object) && performance.now() < end);
      Reflect.apply(drawImage, this, at);
    } as typeof drawImage;
  });
  const errors = await openGame(page);
  test.skip(!(await canUseWebGL(page)), 'в этом браузере нет WebGL');
  await expect.poll(() => page.evaluate(() => window.__game.state.graphics.isSlow)).toBe(true);
  await startGame(page);
  await expectGameRuns(page);
  expect(await isOnGpu(page)).toBe(false);
  await openPictureTab(page);
  await expect(page.locator('#gpuSlow')).toBeVisible();
  await expect(page.locator('#gpuFailed')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('видеокарта пропала посреди партии: дорисовывает холст', async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    const cards: WebGL2RenderingContext[] = [];
    Object.assign(window, { __cards: cards });
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      kind: string,
      options?: unknown,
    ) {
      const context = Reflect.apply(getContext, this, [kind, options]);
      if (kind === 'webgl2' && context && !cards.includes(context)) cards.push(context);
      return context;
    } as typeof getContext;
  });
  const errors = await openGame(page, { gpu: 'always' });
  test.skip(!(await canUseWebGL(page)), 'в этом браузере нет WebGL');
  await expect.poll(() => isOnGpu(page)).toBe(true);
  await startGame(page);
  await expectGameRuns(page);
  const setLost = (isLost: boolean) =>
    page.evaluate(lost => {
      const { __cards: cards } = window as unknown as {
        __cards: (WebGL2RenderingContext & { reset?: WEBGL_lose_context })[];
      };
      for (const card of cards) {
        card.reset ??= card.getExtension('WEBGL_lose_context')!;
        if (lost) card.reset.loseContext();
        else card.reset.restoreContext();
      }
    }, isLost);
  await setLost(true);
  await expectGameRuns(page);
  await setLost(false);
  await page.waitForTimeout(300);
  await expectGameRuns(page);
  expect(errors).toEqual([]);
});

test('взрывы на видеокарте не мешают играть', async ({ page }) => {
  const errors = await openGame(page, { gpu: 'always' });
  test.skip(!(await canUseWebGL(page)), 'в этом браузере нет WebGL');
  await expect.poll(() => isOnGpu(page)).toBe(true);
  await startGame(page);
  const flying = await page.evaluate(() => {
    const { game, fx } = window.__game.state;
    for (let y = 16; y < 20; y++)
      game.grid[y] = Array.from({ length: 10 }, (_, x) => (x === 9 ? null : '#38c6ea'));
    game.piece.m = [['#f8c734'], ['#f8c734'], ['#f8c734'], ['#f8c734']] as unknown as typeof game.piece.m;
    Object.assign(game.piece, { x: 9, y: 0 });
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
    return new Set(fx.blasts.map((blast: { kind: string }) => blast.kind)).size;
  });
  expect(flying).toBeGreaterThan(2); // вспышка, осколки, дым и волна
  await expectGameRuns(page);
  await expect.poll(() => page.evaluate(() => window.__game.state.fx.blasts.length)).toBe(0);
  expect(errors).toEqual([]);
});
