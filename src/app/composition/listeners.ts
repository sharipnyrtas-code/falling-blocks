/** кто откликается на события логики: картинка, звук, окна */
import type { Listeners } from '../../domain/events/events';
import { game } from '../../domain/state/state';
import { dropFocus } from '../common/dom';
import { speaker } from '../common/speaker';
import { fx } from '../canvas/field/fx';
import { blastCells, blastRows } from '../effects/blasts';
import { bossPose, showBossNumber } from '../effects/boss-fx';
import { cellsFx, dropFx, rowsFx } from '../effects/particles';
import { zapShow } from '../effects/shows/show-phase';
import { flashScreen, shakeScreen } from '../effects/shows/shows';
import { showModeGuideOnce } from '../ui/guide';
import { notifyUi } from '../ui/hooks/use-game-state';
import { keysOf } from '../ui/key-names';
import { showGameOver, showPause, showRunResult, showVictory } from '../ui/overlay';
import { announceAchievement, openScreen, showMessage, uiState } from '../ui/state';
import { applyTheme } from '../ui/theme';

// вспышка: непрозрачность и мс, тряска: мс и сила
const FURY_FLASH = [0.5, 500] as const,
  FURY_SHAKE = [400, 10] as const,
  HEART_LOST_FLASH = [0.7, 600] as const,
  HEART_LOST_SHAKE = [600, 14] as const,
  MISS_FLASH = [0.45, 300] as const; // промах в ритме уронил фигуру

const clearMessages = () => Object.assign(uiState, { messages: [], verdict: null });

// обновить панели до следующего кадра и не оставить фокус на том, что исчезло
function refresh() {
  notifyUi();
  dropFocus();
}

export const LISTENERS: Listeners = {
  // надписи
  bonus: text => showMessage(text),
  mistake: ({ text, cells }) => showMessage(text, { isMistake: true, cells }),
  judge: verdict => {
    uiState.verdict = { ...verdict };
  },
  achievement: announceAchievement,

  // поле
  rowsCleared: rows => {
    rowsFx(rows);
    blastRows(rows);
    speaker.blast(rows.length);
  },
  sparks: cells => {
    cellsFx(cells);
    blastCells(cells);
  },
  blast: rows => speaker.blast(rows),
  pieceSlammed: ({ m, x, from, to }) => {
    dropFx(m, x, from, to);
    speaker.play('thud');
  },
  sound: cue => speaker.play(cue),

  // забег и ритм
  furyReady: () => {
    showMessage('Ярость готова: ' + keysOf('fury'));
    speaker.play('fury');
  },
  furyStarted: () => {
    flashScreen(...FURY_FLASH);
    shakeScreen(...FURY_SHAKE);
    speaker.play('boom');
  },
  heartLost: () => {
    flashScreen(...HEART_LOST_FLASH);
    speaker.play('boom');
    shakeScreen(...HEART_LOST_SHAKE);
  },
  rhythmDropped: () => flashScreen(...MISS_FLASH),
  runFinished: ({ won, record }) => showRunResult(won, record),

  // босс
  bossMood: mood => {
    bossPose(mood);
    speaker.voice(mood);
  },
  bossNumber: ({ text, color }) => showBossNumber(text, color),
  itemLanded: kind => speaker.item(kind),
  boxOpened: at => {
    fx.box = { ...at, start: performance.now() };
    speaker.play('deflect');
  },
  rootGrew: () => {
    fx.rootAt = performance.now();
    shakeScreen(160, 3);
  },
  heldReturned: piece => {
    fx.returned = { piece, start: performance.now() };
  },
  petrified: cells => {
    fx.stone = { cells, start: performance.now() };
    cellsFx(cells);
  },
  shorted: zapShow,

  // вопросы, карточки: пробел не должен случайно выбрать ответ
  quizOpened: refresh,
  quizClosed: dropFocus,
  choiceOpened: () => {
    notifyUi();
    speaker.play('click');
  },
  choiceChanged: () => {
    notifyUi();
    speaker.play('click');
  },
  choiceClosed: refresh,

  // партия
  matchReset: () => {
    fx.particles = [];
    fx.blasts = [];
    clearMessages();
  },
  matchStarted: () => {
    uiState.verdict = null; // после паузы снова отсчёт, старая оценка не нужна
    openScreen('game');
    dropFocus();
  },
  paused: showPause,
  gameOver: ({ record }) => showGameOver(record),
  victory: showVictory,
  menuOpened: () => {
    clearMessages();
    openScreen('menu');
  },
  setupOpened: () => {
    openScreen('setup');
    showModeGuideOnce(game.mode);
  },
  battleOpened: () => {
    openScreen('boss');
    showModeGuideOnce('boss');
  },
  legendOpened: () => {
    clearMessages();
    openScreen('legend');
    dropFocus();
  },
  legendClosed: () => {
    openScreen('game');
    dropFocus();
  },
  climbOpened: () => {
    openScreen('climb');
    showModeGuideOnce('climb');
  },
  themeChanged: applyTheme,
};
