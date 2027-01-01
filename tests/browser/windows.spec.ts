// Окна и карточки поверх игры: открываются, закрываются и не мешают управлению.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { ACHIEVEMENTS } from '../../src/domain/content/achievements';
import { PATCHES } from '../../src/domain/content/patches';
import { openGame, readSaved } from './open-game';

const GUIDE_PAGES = 10; // у рогалика, самого длинного раздела
const TOTAL = Object.keys(ACHIEVEMENTS).length;

// Esc закрывает окно сам браузер, а фокус с кнопки игра снимает чуть позже
async function closeByEsc(page: Page, dialog: string) {
  await page.keyboard.press('Escape');
  await expect(page.locator(dialog)).toBeHidden();
  await expect(page.locator('body')).toBeFocused();
}

test('патчноут: метка «новое» пропадает после открытия и не возвращается', async ({ page }) => {
  await page.setViewportSize({ width: 1720, height: 800 });
  const [latest, previous] = PATCHES;
  const errors = await openGame(page, { 'patch-seen': previous.version });
  const button = page.locator('#patchOpen');
  await expect(button).toContainText('Патч ' + latest.version);
  await expect(button).toContainText(latest.title);
  await expect(button.locator('ul')).toBeVisible();
  await expect(button.locator('li')).toHaveText(latest.short!);
  await expect(button.locator('em')).toHaveText('новое');
  await button.click();
  await expect(page.locator('#patchNotes')).toBeVisible();
  await expect(page.locator('.patch')).toHaveCount(PATCHES.length);
  await expect(page.locator('.patch[open]')).toHaveCount(1); // раскрыт только свежий
  await page.locator('.patch summary').nth(1).click();
  await expect(page.locator('.patch[open]')).toHaveCount(2);
  await page.click('[aria-label="Закрыть патчноут"]');
  await expect(page.locator('#patchNotes')).toBeHidden();
  await expect(button.locator('em')).toHaveCount(0);
  expect(await readSaved(page, 'patch-seen')).toBe(latest.version);
  // при новом открытии снова раскрыт только свежий, а окно прокручено наверх
  await button.click();
  await expect(page.locator('#patchNotes')).toBeVisible();
  expect(await page.locator('#patchNotes').evaluate(e => e.scrollTop)).toBe(0);
  expect(errors).toEqual([]);
});

for (const [name, open, dialog] of [
  ['патчноут', '#patchOpen', '#patchNotes'],
  ['достижения', '#awardsOpen', '#awards'],
])
  test(`${name}: Esc закрывает окно, и пробел не открывает его снова`, async ({ page }) => {
    const errors = await openGame(page);
    await page.click(open);
    await expect(page.locator(dialog)).toBeVisible();
    await closeByEsc(page, dialog);
    await page.keyboard.press('Space');
    await page.waitForTimeout(200);
    await expect(page.locator(dialog)).toBeHidden();
    expect(errors).toEqual([]);
  });

// достижение, которое копится между партиями: у него есть счёт
const [LONG, long] = Object.entries(ACHIEVEMENTS).find(([, a]) => a.scope === 'total' && a.need > 1)!;

test('достижения: полученные отмечены, у остальных виден счёт', async ({ page }) => {
  const errors = await openGame(page, {
    achievements: '{"spin":true}',
    'achievement-count': `{"${LONG}":1}`,
  });
  await expect(page.locator('#awardsOpen')).toHaveText(`Достижения 1 / ${TOTAL}`);
  await page.click('#awardsOpen');
  await expect(page.locator('.award-row')).toHaveCount(TOTAL);
  const done = page.locator('.award-row.done');
  await expect(done).toHaveCount(1);
  await expect(done).toContainText('Открыта причмочка');
  await expect(done.locator('.award-count')).toHaveCount(0);
  const row = page.locator('.award-row', { hasText: long.name });
  await expect(row.locator('.award-count')).toHaveText(`1 / ${long.need}`);
  expect(errors).toEqual([]);
});

test('полученное достижение выезжает карточкой, уезжает само, а счётчик в меню растёт', async ({ page }) => {
  const errors = await openGame(page, { 'achievement-count': `{"${LONG}":${long.need - 1}}` });
  await page.click('[data-mode=boss]');
  await page.click('#bossPlay');
  await page.evaluate(async id => {
    const path = '/src/domain/mechanics/match/achievements.ts';
    (await import(path)).achieve(id);
  }, LONG);
  const toast = page.locator('.award-toast');
  await expect(toast).toHaveCount(1);
  await expect(toast).toContainText(`Достижение: ${long.name}`);
  await expect(toast).toHaveCount(0, { timeout: 9000 });
  await page.keyboard.press('KeyP');
  await page.click('#menu');
  await expect(page.locator('#awardsOpen')).toHaveText(`Достижения 1 / ${TOTAL}`);
  expect(errors).toEqual([]);
});

test('обучение: в первый раз только основы, одна страница', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('#guide')).toBeVisible();
  expect(await readSaved(page, 'guide')).toBe('1');
  await expect(page.locator('#guideTitle')).toHaveText('Как играть');
  await expect(page.locator('#guideTabs, #guideStep, #guidePrev')).toHaveCount(0);
  await expect(page.locator('#guideNext')).toBeFocused();
  await expect(page.locator('#guideNext')).toHaveText('Понятно');
  await page.click('#guideNext');
  await expect(page.locator('#guide')).toBeHidden();
  // в «Классике» больше ничего объяснять не надо
  await page.click('[data-mode=classic]');
  await page.click('#setupPlay');
  await expect(page.locator('#board')).toBeVisible();
  await expect(page.locator('#guide')).toBeHidden();
  await page.reload();
  await page.waitForFunction(() => window.__game);
  await expect(page.locator('#guide')).toBeHidden();
  expect(errors).toEqual([]);
});

const MODE_GUIDES = {
  quiz: 'Замок на фигуре',
  rhythm: 'Играй в такт',
  boss: 'Битва с боссом',
  rogue: 'Забег',
  climb: 'Подъём',
};
for (const [mode, title] of Object.entries(MODE_GUIDES))
  test(`правила режима открываются сами один раз, потом по кнопке: ${mode}`, async ({ page }) => {
    const errors = await openGame(page, { 'guide-modes': '' });
    const guide = page.locator('#guide');
    const enter = () => page.click(`[data-mode=${mode}]`);
    await enter();
    await expect(page.locator('#guideTitle')).toHaveText(title);
    await expect(page.locator('#guideTabs')).toHaveCount(0); // только свой режим
    expect(await readSaved(page, 'guide-modes')).toBe(mode);
    await closeByEsc(page, '#guide');
    await page.evaluate(async () => {
      const path = '/src/domain/mechanics/match/match.ts';
      ((await import(path)) as typeof import('../../src/domain/mechanics/match/match')).openMenu();
    });
    await enter();
    await expect(page.locator('#menuScreen')).toHaveCount(0);
    await expect(guide).toBeHidden();
    await page.click('#help');
    await expect(page.locator('#guideTitle')).toHaveText(title);
    expect(errors).toEqual([]);
  });

test('обучение из меню: вкладки всех режимов, листается стрелками и кнопками', async ({ page }) => {
  const errors = await openGame(page);
  await page.click('#help2');
  await expect(page.locator('#guideTabs button')).toHaveText([
    'Основы',
    'Вопросы',
    'Ритмика',
    'Битва',
    'Рогалик',
    'Подъём',
  ]);
  await expect(page.locator('#guideTitle')).toHaveText('Как играть');
  await page.locator('#guideTabs button', { hasText: 'Рогалик' }).click();
  await expect(page.locator('#guideTitle')).toHaveText('Забег');
  const step = page.locator('#guideStep');
  await expect(step).toHaveText(/^1 из \d+$/);
  await expect(page.locator('#guidePrev')).toBeDisabled();
  await page.keyboard.press('ArrowRight');
  await expect(step).toHaveText(/^2 из/);
  await page.click('#guideNext');
  await expect(step).toHaveText(/^3 из/);
  await page.click('#guidePrev');
  await page.keyboard.press('ArrowLeft');
  await expect(step).toHaveText(/^1 из/);
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight');
  await expect(page.locator('#guideNext')).toHaveText('Понятно');
  await page.click('#guideNext');
  await expect(page.locator('#guide')).toBeHidden();
  await page.keyboard.press('Space'); // фокус на кнопке не остался
  await page.waitForTimeout(200);
  await expect(page.locator('#guide')).toBeHidden();
  expect(errors).toEqual([]);
});

for (const [width, height] of [
  [1300, 800],
  [1000, 560],
])
  test(`обучение листается, не двигая мышь: окно ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const errors = await openGame(page);
    await page.click('#help');
    await page.locator('#guideTabs button', { hasText: 'Рогалик' }).click();
    const guide = page.locator('#guide');
    const next = page.locator('#guideNext');
    const place = await next.boundingBox();
    expect(place!.y + place!.height).toBeLessThan(height);
    await page.mouse.move(place!.x + place!.width / 2, place!.y + place!.height / 2);

    const expectSamePlace = async () => {
      const now = await next.boundingBox();
      // Chromium прокручивает на доли пикселя
      for (const side of ['x', 'y', 'width', 'height'] as const)
        expect(Math.abs(now![side] - place![side])).toBeLessThan(1);
    };

    let longPages = 0;
    for (let number = 1; number <= GUIDE_PAGES; number++) {
      await expect(page.locator('#guideStep')).toHaveText(`${number} из ${GUIDE_PAGES}`);
      await expectSamePlace();
      expect(await guide.evaluate(e => e.scrollTop)).toBe(0); // новая страница открыта с начала
      const hidden = await guide.evaluate(e => e.scrollHeight - e.clientHeight);
      if (hidden > 1) {
        longPages++;
        await page.mouse.wheel(0, 5000);
        await expect.poll(() => guide.evaluate(e => e.scrollTop)).toBeGreaterThan(hidden - 2);
        await expectSamePlace();
        // последняя строка не спрятана под кнопками
        const end = await page.locator('#guideBody > :last-child').boundingBox();
        expect(end!.y + end!.height).toBeLessThan(place!.y + 1);
      }
      await page.mouse.down();
      await page.mouse.up();
    }
    expect(longPages).toBeGreaterThan(0);
    await expect(guide).toBeHidden(); // последней была «Понятно»
    expect(errors).toEqual([]);
  });

test('клавиши: новая клавиша уходит от старого действия, видна в панели и сохраняется', async ({ page }) => {
  const errors = await openGame(page);
  await page.click('#open');
  await page.click('#key-tnt');
  await expect(page.locator('#key-tnt')).toHaveText('Нажмите…');
  await page.keyboard.press('KeyX'); // X был вторым поворотом
  await expect(page.locator('#key-tnt')).toHaveText('X');
  await expect(page.locator('#key-rot')).toHaveText('↑');
  await expect(page.locator('#tool-tnt kbd')).toHaveText('X');
  expect(JSON.parse((await readSaved(page, 'keys'))!)).toMatchObject({ tnt: ['KeyX'], rot: ['ArrowUp'] });
  // Esc отменяет ожидание, а окно остаётся
  await page.click('#key-left');
  await page.keyboard.press('Escape');
  await expect(page.locator('#key-left')).toHaveText('←');
  await expect(page.locator('#settings')).toBeVisible();
  await page.click('#resetKeys');
  await expect(page.locator('#key-tnt')).toHaveText('1');
  await expect(page.locator('#tool-tnt kbd')).toHaveText('1');
  // закрыли, не выбрав клавишу: ожидание не остаётся
  await page.click('#key-left');
  await page.click('#close');
  await expect(page.locator('#settings')).toBeHidden();
  expect(await page.evaluate(() => window.__game.state.input.waitingFor)).toBe(null);
  expect(errors).toEqual([]);
});

test('звук и точность: ползунки и переключатели действуют сразу и переживают перезагрузку', async ({
  page,
}) => {
  const errors = await openGame(page);
  await page.click('#open');
  await page.click('[data-tab=sound]');
  await page.click('#music');
  await expect(page.locator('#music')).toHaveAttribute('aria-checked', 'false');
  await page.click('#sfx');
  await page.locator('#vol').fill('35');
  await expect(page.locator('#volOut')).toHaveText('35%');
  await page.locator('#lat').fill('120');
  await page.click('[data-tab=tuning]');
  await page.locator('#sdf').fill('41');
  await expect(page.locator('#sdfOut')).toHaveText('∞');
  await page.locator('#das').fill('90');
  await expect(page.locator('#dasOut')).toHaveText('90 мс');
  const settings = () =>
    page.evaluate(() => {
      const { music, sounds, musicVolume, audioShift, sdf, das } = window.__game.state.settings;
      return { music, sounds, musicVolume, audioShift, sdf, das };
    });
  const expected = { music: false, sounds: false, musicVolume: 0.35, audioShift: 120, sdf: 41, das: 90 };
  expect(await settings()).toEqual(expected);
  await page.reload();
  await page.waitForFunction(() => window.__game);
  expect(await settings()).toEqual(expected);
  await page.click('#open');
  await expect(page.locator('#sdf')).toHaveValue('41');
  expect(errors).toEqual([]);
});

for (const [name, open, dialog] of [
  ['настройки', '#open', '#settings'],
  ['обучение', '#help', '#guide'],
])
  test(`${name} посреди игры ставят паузу`, async ({ page }) => {
    const errors = await openGame(page);
    await page.click('[data-mode=classic]');
    await page.click('#setupPlay');
    await page.click(open);
    await expect(page.locator(dialog)).toBeVisible();
    expect(await page.evaluate(() => window.__game.state.game.state)).toBe('pause');
    await page.keyboard.press('Escape');
    await expect(page.locator(dialog)).toBeHidden();
    // Esc закрыл только окно: игра ждёт, пока её продолжат
    expect(await page.evaluate(() => window.__game.state.game.state)).toBe('pause');
    expect(errors).toEqual([]);
  });
