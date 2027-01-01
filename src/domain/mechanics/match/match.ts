/** партия: старт, пауза, конец */
import type { ModeKey } from '../../types';
import { BOARD_COLUMNS, BOARD_ROWS, NEXT_PIECES } from '../../config/shared/board-size';
import { isBossKey } from '../../content/bosses';
import { MODES } from '../../content/modes';
import { emit } from '../../events/events';
import { sound, stage } from '../../ports/ports';
import { load } from '../../ports/saves';
import { boss, game, input, legend, quiz, rhythm, run, tools } from '../../state/state';
import { isBossFight } from '../../rules/boss';
import { setSpeedBase } from '../../rules/difficulty';
import { spawnPiece } from '../../engine/lock';
import { collides, makePiece } from '../../engine/pieces';
import { resetAchievements } from './achievements';
import { leaveBoss } from '../bosses/boss';
import { resetBoss, selectBossMode } from '../bosses/campaign';
import { closeLegend, selectLegend, setLegendPause, toggleLegendPause } from '../legends/legend-control';
import { closeChoice } from '../rewards/choice';
import { resetPranks } from '../field/pranks';
import { hideQuiz } from '../questions/quiz';
import { drawTopic, selectMode } from './modes';
import { saveRecord } from './record';
import { rhythmStart, rhythmStop } from '../rhythm';
import { recallPiece } from '../run/rooms';
import { finishRun, spendLife } from '../run/run-end';
import { beginRun, resetRun } from '../run/run';
import { enterFloor } from '../run/run-boss';
import { savedRun, unpackRun } from '../run/run-save';
import { cancelAim } from '../tools/tools';

export function resetGame(prepareRun?: () => void) {
  stage.clear();
  emit('matchReset');
  drawTopic();
  Object.assign(game, {
    grid: Array.from({ length: BOARD_ROWS }, () => Array(BOARD_COLUMNS).fill(null)),
    score: 0,
    lines: 0,
    level: 1,
    baseLevel: 1,
    levelFrom: 0,
    fallTime: 0,
    bag: [],
    held: null,
    rainbowDry: 0,
    pieces: 0,
    combo: 0,
    dryMoves: 0,
    cleared: 0,
  });
  Object.assign(quiz, {
    streak: 0,
    slowLeft: 0,
    dry: 0,
    missed: false,
    skipsInRow: 0,
    skipped: 0,
    hasteLeft: 0,
  });
  Object.assign(tools, { aim: null, charges: {}, stock: { S: 0, I: 0, Y: 0 }, change: 0, bag: [] });
  Object.assign(rhythm, { combo: 0, misses: 0, bar: 0, pos: null });
  boss.numbers = [];
  boss.theft = null; // украденное в прошлой партии в новую не возвращается
  resetPranks();
  resetAchievements('game');
  resetRun(prepareRun);
  resetBoss();
  if (!run.active && !isBossFight()) setSpeedBase(1); // у боя и забега своя скорость
  game.queue = Array.from({ length: NEXT_PIECES }, makePiece);
  spawnPiece();
}

export function startGame() {
  sound.unlock();
  let fresh = false;
  if (game.state !== 'pause') {
    game.state = 'play';
    resetGame();
    fresh = true;
  }
  game.state = 'play';
  emit('matchStarted');
  rhythmStart();
  if (fresh && run.active) beginRun();
}

// сохранённый забег с начала этажа; без сохранения начнётся новый
export function continueRun() {
  const saved = savedRun(game.mode);
  if (!saved) {
    startGame();
    return;
  }
  sound.unlock();
  game.state = 'play';
  resetGame(() => unpackRun(saved)); // фону и музыке этаж нужен уже здесь
  unpackRun(saved); // а очередь и проклятие новая партия успела перебросить
  emit('matchStarted');
  enterFloor();
}

export function gameOver() {
  if (boss.dying) return; // босс уже повержен, поле сейчас очистится
  if (spendLife()) {
    if (collides(game.piece.m, game.piece.x, game.piece.y)) recallPiece();
    return;
  }
  if (run.active) {
    if (isBossFight()) emit('bossMood', 'laugh');
    finishRun(false);
    return;
  }
  game.state = 'over';
  rhythmStop();
  emit('sound', 'doom');
  emit('quizClosed');
  boss.items = [];
  if (isBossFight()) emit('bossMood', 'laugh');
  emit('gameOver', { record: saveRecord() });
}

export function togglePause() {
  if (legend.key) {
    toggleLegendPause();
    return;
  }
  if (game.state === 'play') {
    game.state = 'pause';
    rhythmStop();
    emit('paused');
  } else if (game.state === 'pause') startGame();
}

// окно или скрытая вкладка: закрыть всё, что ждёт игрока, и встать на паузу
export function suspendGame() {
  setLegendPause(true);
  if (game.state === 'quiz') hideQuiz();
  if (game.state === 'aim') cancelAim();
  if (game.state === 'play') togglePause();
  input.dirs = [];
  input.soft = false;
}

export function openMenu() {
  rhythmStop();
  stage.clear();
  game.state = 'idle';
  closeLegend();
  leaveBoss();
  run.active = false;
  closeChoice();
  selectMode(game.mode);
  emit('menuOpened');
}

// экран перед битвой: с кем драться и с какими вопросами
export function openBattle() {
  stage.clear();
  game.state = 'idle';
  closeLegend();
  leaveBoss();
  const { choice } = legend; // после боя с легендарным выбран он же
  const saved = load('boss-mode'); // в boss.mode мог остаться босс из забега
  selectBossMode(saved && isBossKey(saved) ? saved : 'campaign');
  if (choice) selectLegend(choice);
  emit('battleOpened');
}

// ступени «Подъёма» и мастерская
export function openClimb() {
  stage.clear();
  leaveBoss();
  run.active = false;
  game.state = 'idle';
  closeChoice();
  game.theme = MODES.climb.theme;
  emit('themeChanged');
  emit('climbOpened');
}

// сложность, тема вопросов, вариант ритма, сохранённый забег рогалика
function openSetup() {
  stage.clear();
  leaveBoss();
  run.active = false;
  game.state = 'idle';
  closeChoice();
  emit('setupOpened');
}

// у каждого режима перед партией свой экран: там выбирают сложность и нажимают «Играть»
export function openMode(mode: ModeKey) {
  selectMode(mode);
  if (mode === 'boss') openBattle();
  else if (mode === 'climb') openClimb();
  else openSetup();
}

// кнопка поверх поля: продолжить, начать заново или вернуться на свой экран
export function continueGame() {
  if (boss.finished) openBattle();
  else if (run.active && game.state === 'over')
    openMode(game.mode); // там же сложность и мастерская
  else startGame();
}
