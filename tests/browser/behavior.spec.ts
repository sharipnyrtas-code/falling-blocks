// Поведение из docs/BEHAVIOR.md, которое видно только в целой игре.
import { expect, test } from '@playwright/test';
import { prepareReplay, waitForGame } from './bot';

test('на паузе выход босса ждёт', async ({ page }) => {
  await prepareReplay(page);
  await page.goto('/');
  await waitForGame(page);
  await page.click('[data-mode=boss]');
  await page.click('#bossPlay');
  const result = await page.evaluate(() => {
    const { fx, game } = window.__game.state;
    const frames = (n: number) => {
      for (let i = 0; i < n; i++) window.__frame();
    };
    const pause = () => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', cancelable: true }));
    frames(20);
    const before = fx.shows[0].t;
    pause();
    const paused = game.state;
    frames(1000);
    const waited = fx.shows[0]?.t;
    pause();
    frames(1000);
    return { before, paused, waited, left: fx.shows.length, after: game.state };
  });
  expect(result.paused).toBe('pause');
  expect(result.waited).toBe(result.before);
  expect(result).toMatchObject({ left: 0, after: 'play' });
});

test('старые сохранения читаются', async ({ page }) => {
  const saved: Record<string, string> = {
    guide: '1',
    best: '12345',
    pack: 'craft',
    music: 'off',
    sounds: 'off',
    vol: '30',
    lat: '40',
    das: '90',
    arr: '0',
    sdf: '41',
    dcd: '20',
    keys: '{"left":["KeyA"]}',
    'boss-level': 'nightmare',
    'boss-mode': 'king',
    'boss-quiz': 'none', // до патча 4.1, теперь не читаем
    'boss-wins': '["king"]', // самый старый вид, списком
    achievements: '{"spin":true}',
    'achievement-count': '{"parry":3}',
    climb: '{"shards":50,"open":4,"step":3,"best":3,"levels":{"grip":2}}',
  };
  await page.addInitScript(values => {
    for (const [key, value] of Object.entries(values)) localStorage.setItem('blocks-' + key, value);
  }, saved);
  await page.goto('/');
  await page.waitForFunction(() => window.__game);
  const { game, settings, boss, progress, climb } = await page.evaluate(() => {
    const s = window.__game.state;
    return structuredClone({
      game: s.game,
      settings: s.settings,
      boss: s.boss,
      progress: s.progress,
      climb: s.climb,
    });
  });
  expect(game).toMatchObject({ best: { common: 12345, classic: 0 }, mode: 'quiz' });
  expect(settings).toMatchObject({
    music: false,
    sounds: false,
    musicVolume: 0.3,
    audioShift: 40,
    das: 90,
    arr: 0,
    sdf: 41,
    dcd: 20,
    bossLevel: 'nightmare',
    quizTopic: 'craft',
    bossWins: { king: 2 },
  });
  expect(settings.binds.left).toEqual(['KeyA']);
  expect(boss.mode).toBe('king');
  expect(progress.done).toEqual({ spin: true });
  expect(progress.count).toMatchObject({ parry: 3 });
  expect(climb).toEqual({ shards: 50, open: 4, step: 3, best: 3, levels: { grip: 2 } });
});
