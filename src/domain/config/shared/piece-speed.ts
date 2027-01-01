/** скорость падения и время на опоре: все режимы, кроме падения в «Ритмике» (modes/rhythm-timing) и у легендарных боссов (modes/legend-<босс>) */
// Пауза между шагами вниз. На первом уровне она самая длинная, дальше умножается
// на accel сложности (shared/difficulty-levels), но короче fastestMs не становится.
export const FALL_PAUSE = { firstLevelMs: 800, fastestMs: 80 };

// во сколько раз длиннее пауза, пока на экране большой эффект: за ним хуже видно
export const FALL_PAUSE_UNDER_EFFECT = 1.5;

// сколько фигура стоит на опоре до фиксации, и сколько раз движение обновляет это время
export const LANDING_TIME_MS = 500,
  LANDING_MOVES = 15;
