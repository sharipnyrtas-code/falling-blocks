/** мышь: выбор области киркой, лишние клики после смены экрана */
import { clamp } from '../../domain/common/utils';
import { BOARD_COLUMNS, BOARD_ROWS, LAST_COLUMN, LAST_ROW } from '../../domain/config/shared/board-size';
import { game, tools } from '../../domain/state/state';
import { confirmAim } from '../../domain/mechanics/tools/tools';
import { $ } from '../common/dom';
import { boardRect } from '../canvas/field/canvas';
import { uiState } from '../ui/state';

function aimAtPointer(e: PointerEvent) {
  const r = boardRect();
  tools.aim = {
    x: clamp(Math.floor(((e.clientX - r.left) / r.width) * BOARD_COLUMNS), 0, LAST_COLUMN),
    y: clamp(Math.floor(((e.clientY - r.top) / r.height) * BOARD_ROWS), 0, LAST_ROW),
  };
}

// Экран меняется с первого клика, а второй из двойного попал бы уже в новый: в тему, сложность или «Играть».
// detail: который это клик подряд. Продолжение серии, начатой на другом экране, до кнопок не доходит.
let chainScreen = uiState.screen;

function dropChainedClick(e: MouseEvent) {
  if (e.detail <= 1) chainScreen = uiState.screen;
  else if (chainScreen !== uiState.screen) {
    e.preventDefault();
    e.stopPropagation();
  }
}

export function initPointer() {
  addEventListener('click', dropChainedClick, true);
  addEventListener('dblclick', dropChainedClick, true);
  const board = $('board');
  board.addEventListener('pointermove', e => {
    if (game.state === 'aim') aimAtPointer(e);
  });
  board.addEventListener('pointerdown', e => {
    if (game.state !== 'aim') return;
    e.preventDefault();
    aimAtPointer(e);
    confirmAim();
  });
}
