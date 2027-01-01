// Как дойти от меню до партии. Имена те же, что у снимков в snapshots.
import type { Page } from '@playwright/test';

interface Launch {
  mode: string;
  topic?: string;
}

export const LAUNCHES: Record<string, Launch> = {
  classic: { mode: 'classic' },
  nature: { mode: 'quiz', topic: 'nature' },
  craft: { mode: 'quiz', topic: 'craft' },
  javascript: { mode: 'quiz', topic: 'javascript' },
  hard: { mode: 'quiz', topic: 'hard' },
  rhythm: { mode: 'rhythm' },
  boss: { mode: 'boss' },
  rogue: { mode: 'rogue' },
  climb: { mode: 'climb' },
};

// кнопка старта на экране перед партией: карточка в меню только открывает этот экран
const START_BUTTONS: Record<string, string> = {
  classic: '#setupPlay',
  quiz: '#setupPlay',
  rhythm: '#setupPlay',
  boss: '#bossPlay',
  rogue: '#setupPlay',
  climb: '#climbPlay',
};

// Открыть экран перед партией и выбрать тему. Экраны битвы и «Подъёма» грузятся отдельно, поэтому ждём кнопку.
export async function openLaunch(page: Page, name: string) {
  const { mode, topic } = LAUNCHES[name];
  await page.click(`[data-mode=${mode}]`);
  await page.locator(START_BUTTONS[mode]).waitFor();
  if (mode === 'quiz') await page.click(`[data-topic=${topic}]`);
}

// с экрана перед партией в саму партию
export async function pressStart(page: Page) {
  for (const start of new Set(Object.values(START_BUTTONS)))
    if (await page.isVisible(start)) await page.click(start);
}

export async function launch(page: Page, name: string) {
  await openLaunch(page, name);
  await pressStart(page);
}
