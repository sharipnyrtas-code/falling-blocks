// Песня на настоящем звуке браузера: сетка ударов, подвисания, пауза и настройка на слух.
import { type Page, expect, test } from '@playwright/test';
import { launch, openLaunch } from './launch';

async function openRhythm(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('blocks-guide', '1');
    localStorage.setItem('blocks-guide-modes', 'quiz,rhythm,boss,rogue,climb');
    for (const key of ['glow', 'crt']) localStorage.setItem('blocks-' + key, 'off'); // лишняя нагрузка
    // записываем, когда звук поставлен и когда это сделано
    const starts: { at: number; asked: number }[] = [];
    Object.assign(window, { __starts: starts });
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when = 0) {
      starts.push({ at: when, asked: this.context.currentTime });
      start.call(this, when);
    };
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__game);
  await openLaunch(page, 'rhythm');
}

const place = (page: Page) => page.evaluate(() => window.__game.state.rhythm.pos as number | null);

test('каждый удар песни не дальше 5 мс от сетки', async ({ page }) => {
  await openRhythm(page);
  const BPM = 120;
  const { found, expected } = await page.evaluate(async bpm => {
    const rate = 44100;
    const { hitsBetween } = (await import(
      /* @vite-ignore */ '/src/domain/content/song.ts' as string
    )) as typeof import('../../src/domain/content/song');
    const sound: Float32Array = await window.__game.renderSong(50, bpm, 'click');
    const found: number[] = [];
    let quiet = rate;
    for (let i = 0; i < sound.length; i++) {
      if (Math.abs(sound[i]) > 0.02) {
        if (quiet > rate * 0.06) found.push(i / rate);
        quiet = 0;
      } else quiet++;
    }
    const beat = 60 / bpm;
    const counts = [0, 1, 2, 3].map(n => n * beat);
    return { found, expected: [...counts, ...hitsBetween(-1, 50 / beat - 4.01).map(n => (n + 4) * beat)] };
  }, BPM);
  expect(found).toHaveLength(expected.length);
  found.forEach((at, i) => expect(Math.abs(at - expected[i])).toBeLessThan(0.005));
});

// вся песня на двойном темпе: так запись короче
test('громкость ровная и без перегрузки, с комбо песня плотнее', async ({ page }) => {
  await openRhythm(page);
  const levels = await page.evaluate(async () => {
    const measure = async (layers: number) => {
      const sound: Float32Array = await window.__game.renderSong(25, 240, undefined, layers);
      let peak = 0;
      let sum = 0;
      for (const v of sound) {
        peak = Math.max(peak, Math.abs(v));
        sum += v * v;
      }
      return { peak, loud: Math.sqrt(sum / sound.length) };
    };
    return [await measure(0), await measure(3)];
  });
  console.log('громкость без комбо и с комбо:', JSON.stringify(levels));
  for (const { peak, loud } of levels) {
    expect(peak).toBeLessThan(1.1); // дальше громкость музыки, по умолчанию 50%
    expect(loud).toBeGreaterThan(0.03);
  }
});

test('подвисшие кадры не сбивают песню', async ({ page }) => {
  await openRhythm(page);
  await page.click('#setupPlay');
  await expect.poll(() => place(page), { timeout: 8000 }).toBeGreaterThan(-3);
  const result = await page.evaluate(async () => {
    const { starts } = {
      starts: (window as unknown as { __starts: { at: number; asked: number }[] }).__starts,
    };
    const { songPosition } = (await import(
      /* @vite-ignore */ '/src/infrastructure/audio/song/song-player.ts' as string
    )) as typeof import('../../src/infrastructure/audio/song/song-player');
    const from = starts.length;
    const places: { pos: number; audio: number }[] = [];
    // восемь секунд с подвисанием на 80 мс каждые 200 мс
    const end = performance.now() + 8000;
    while (performance.now() < end) {
      const until = performance.now() + 80;
      while (performance.now() < until);
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      const pos = songPosition(performance.now());
      if (pos !== null) places.push({ pos, audio: window.__game.state.audio.ctx.currentTime * 1000 });
      await new Promise(done => setTimeout(done, 100));
    }
    const late = starts.slice(from).filter(s => s.at && s.at < s.asked);
    return { late: late.length, total: starts.length - from, places };
  });
  expect(result.total).toBeGreaterThan(50);
  expect(result.late).toBe(0);
  // Место в песне не уползает от часов звука: сравниваем начало и конец, 96 ударов в минуту.
  // Часы страницы не годятся: если под нагрузкой запнётся весь звук, песня должна запнуться вместе с ним.
  const gaps = result.places.map(p => p.pos * 625 - p.audio);
  const middle = (list: number[]) => [...list].sort((x, y) => x - y)[list.length >> 1];
  const third = Math.floor(gaps.length / 3);
  expect(Math.abs(middle(gaps.slice(-third)) - middle(gaps.slice(0, third)))).toBeLessThan(15);
});

// самое громкое место песни за секунду, на выходе в колонки
const loudness = (page: Page) =>
  page.evaluate(async () => {
    const { audio } = window.__game.state;
    const meter = audio.ctx.createAnalyser();
    audio.filter.connect(meter);
    const wave = new Float32Array(meter.fftSize);
    let peak = 0;
    for (let i = 0; i < 25; i++) {
      await new Promise(done => setTimeout(done, 40));
      meter.getFloatTimeDomainData(wave);
      for (const v of wave) peak = Math.max(peak, Math.abs(v));
    }
    return peak;
  });

// срез у мелодий и песни общий: раньше его возвращали на место только мелодии
test('после боя под чернилами песня не глухая', async ({ page }) => {
  await openRhythm(page);
  const cutoff = () => page.evaluate(() => window.__game.state.audio.filter.frequency.value as number);
  const toMenu = () =>
    page.evaluate(async () => {
      const { openMenu } = (await import(
        /* @vite-ignore */ '/src/domain/mechanics/match/match.ts' as string
      )) as typeof import('../../src/domain/mechanics/match/match');
      openMenu();
    });
  await toMenu();
  await launch(page, 'boss');
  await page.waitForFunction(() => window.__game.state.audio.ctx?.state === 'running');
  await page.evaluate(() => Object.assign(window.__game.state.boss.curses, { ink: 60_000 }));
  await expect.poll(cutoff).toBeLessThan(1000);
  await toMenu();
  await launch(page, 'rhythm');
  await expect.poll(() => place(page), { timeout: 15_000 }).not.toBeNull();
  await expect.poll(cutoff).toBeGreaterThan(10_000);
});

for (const mode of ['soft', 'hard'])
  test(`песню слышно, режим ${mode}, даже если фоновый таймер заблокирован`, async ({ page }) => {
    await page.addInitScript(() => {
      window.Worker = class extends EventTarget {
        postMessage() {}
        terminate() {}
      } as unknown as typeof Worker;
    });
    await openRhythm(page);
    await page.click(`label:has(#rhythm-mode-${mode})`);
    await page.click('#setupPlay');
    await expect.poll(() => place(page), { timeout: 8000 }).toBeGreaterThan(0);
    expect(await loudness(page)).toBeGreaterThan(0.2);
    await expect(page.locator('#beatname')).toContainText('♪');
  });

test('если песни не слышно, полоса ритма говорит почему', async ({ page }) => {
  await page.route(/song-band/, route => route.abort());
  await openRhythm(page);
  await page.click('#setupPlay');
  await expect(page.locator('#beatname')).toContainText('не загрузилась', { timeout: 6000 });
});

test('страница замерла дольше запаса нот: песня продолжается без ошибок', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await openRhythm(page);
  await page.click('#setupPlay');
  const started = () => page.evaluate(() => (window as unknown as { __starts: unknown[] }).__starts.length);
  await expect.poll(started, { timeout: 10_000 }).toBeGreaterThan(20); // отсчёт прошёл, играет ансамбль
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => {
      const until = performance.now() + 700;
      while (performance.now() < until);
    });
    await page.waitForTimeout(300);
  }
  const before = await started();
  await expect.poll(started).toBeGreaterThan(before + 5);
  expect(errors).toEqual([]);
});

test('выключенную музыку видно на полосе, а клавиша возвращает её', async ({ page }) => {
  await openRhythm(page);
  await page.click('#setupPlay');
  await expect.poll(() => place(page), { timeout: 8000 }).toBeGreaterThan(-2);
  await page.keyboard.press('KeyM');
  await expect(page.locator('#beatname')).toContainText('Музыка выключена');
  await page.keyboard.press('KeyM');
  await expect(page.locator('#beatname')).toContainText('♪');
  // в отсчёте одни короткие щелчки, громкость меряем уже на песне
  await expect.poll(() => place(page), { timeout: 8000 }).toBeGreaterThan(0);
  expect(await loudness(page)).toBeGreaterThan(0.2);
});

test('на паузе песня молчит, потом продолжается с начала такта', async ({ page }) => {
  await openRhythm(page);
  await page.click('#setupPlay');
  await expect.poll(() => place(page), { timeout: 12000 }).toBeGreaterThan(5);
  const zone = () => page.locator('#zone').evaluate(e => e.getBoundingClientRect().width);
  const wide = await zone();
  await page.keyboard.press('KeyP');
  expect(await place(page)).toBe(null);
  const bar = await page.evaluate(() => window.__game.state.rhythm.bar);
  expect(bar).toBe(1);
  const count = () => page.evaluate(() => (window as unknown as { __starts: unknown[] }).__starts.length);
  await page.waitForTimeout(400);
  const before = await count();
  await page.waitForTimeout(600);
  expect(await count()).toBe(before);
  expect(wide).toBeGreaterThan(10);
  expect(await zone()).toBeCloseTo(wide, 0); // полоса замерла, а не пропала
  await page.keyboard.press('KeyP');
  await expect.poll(() => place(page), { timeout: 4000 }).not.toBe(null);
  expect(await place(page)).toBeLessThan(bar * 4);
});

test('нажатия в такт дают комбо, режим запоминается', async ({ page }) => {
  await openRhythm(page);
  await page.click('label:has(#rhythm-mode-hard)');
  await page.reload();
  await page.waitForFunction(() => window.__game);
  await page.click('[data-mode=rhythm]');
  await expect(page.locator('#rhythm-mode-hard')).toBeChecked();
  await page.click('#setupPlay');
  await expect.poll(() => place(page), { timeout: 8000 }).toBeGreaterThan(-2);
  const combo = await page.evaluate(async () => {
    const { rhythm } = window.__game.state;
    for (let n = 0; n < 6; n++) {
      while (rhythm.pos < n) await new Promise(requestAnimationFrame);
      const code = n % 2 ? 'ArrowLeft' : 'ArrowRight';
      for (const type of ['keydown', 'keyup'])
        dispatchEvent(new KeyboardEvent(type, { code, cancelable: true }));
    }
    return rhythm.combo;
  });
  expect(combo).toBe(6);
});

test('настройка на слух: сначала объяснение, потом послушать, потом жать', async ({ page }) => {
  await openRhythm(page);
  await page.click('#open');
  await page.click('[data-tab=sound]');
  await page.click('#tuneOpen');
  await expect(page.locator('#tuneText')).toContainText('просто слушай');
  // пока не нажали «Начать», тишина
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => (window as unknown as { __starts: unknown[] }).__starts.length)).toBe(0);
  await page.click('#tuneGo');
  await expect(page.locator('#tuneTitle')).toHaveText('Приготовься');
  await expect(page.locator('#tuneGo')).toBeDisabled();

  // жмём через 70 мс после каждого щелчка, на первых четырёх тоже: они не должны засчитаться
  const early = await page.evaluate(async () => {
    const { audio } = window.__game.state;
    const { __starts: starts } = window as unknown as { __starts: { at: number; asked: number }[] };
    const first = Math.min(...starts.map(s => s.at));
    const heard = () => audio.ctx.currentTime - (audio.ctx.outputLatency || 0);
    const lit = () => document.querySelectorAll('#tuneDots .on').length;
    let early = { lit: -1, title: '', lead: first - starts[0].asked };
    for (let n = 0; n < 20; n++) {
      while (heard() < first + n * 0.5 + 0.07) await new Promise(done => setTimeout(done, 2));
      dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true }));
      if (n === 2)
        early = { ...early, lit: lit(), title: document.getElementById('tuneTitle')!.textContent! };
    }
    return early;
  });
  expect(early.lit).toBe(0);
  expect(early.title).toMatch(/^Слушай: \d$/);
  expect(early.lead).toBeGreaterThan(1.3);
  await expect(page.locator('#tuneNote')).toContainText('Готово', { timeout: 5000 });
  const delay = await page.evaluate(() => Number(localStorage.getItem('blocks-lat')));
  expect(delay).toBeGreaterThanOrEqual(60);
  expect(delay).toBeLessThanOrEqual(90);
});

test('настройку на слух можно отменить на любом шаге', async ({ page }) => {
  await openRhythm(page);
  await page.click('#open');
  await page.click('[data-tab=sound]');
  await page.click('#tuneOpen');
  await page.click('#tuneCancel');
  await expect(page.locator('#tunePanel')).toBeHidden();
  await page.click('#tuneOpen');
  await page.click('#tuneGo');
  await page.keyboard.press('Escape');
  await expect(page.locator('#tunePanel')).toBeHidden();
  await expect(page.locator('#settings')).toBeVisible(); // Esc отменил настройку, а окно осталось
  expect(await page.evaluate(() => localStorage.getItem('blocks-lat'))).toBe(null);
});
