/** настройки игрока: чтение сохранённого и клавиши */
import type { Binds } from '../../types';
import { keys, shareOf } from '../../common/utils';
import { DIFFICULTIES } from '../../config/shared/difficulty-levels';
import { DEFAULT_BINDS } from '../../config/shared/keyboard-keys';
import { AUDIO_DELAY_MS, VOLUME_PERCENT } from '../../config/shared/player-settings';
import { RHYTHM_MODES } from '../../config/modes/rhythm-timing';
import { BOSSES } from '../../content/bosses';
import { load, loadJson, loadNumber, save } from '../../ports/saves';
import { boss, input, settings } from '../../state/state';

// вкладка «Точность»: значения сохраняются под теми же именами
export const TUNING = ['das', 'arr', 'sdf', 'dcd'] as const;

const isKeyOf = <K extends string>(table: Record<K, unknown>, key: string | null): key is K =>
  key !== null && Object.hasOwn(table, key);

// новым действиям не отдаём клавиши, которые игрок уже занял
function mergeBinds(saved: unknown): Binds {
  const old = (saved ?? {}) as Partial<Record<string, unknown>>;
  const taken = Object.values(old).flat();
  return Object.fromEntries(
    keys(DEFAULT_BINDS).map(action => {
      const codes = old[action];
      return [
        action,
        Array.isArray(codes) ? [...codes] : DEFAULT_BINDS[action].filter(code => !taken.includes(code)),
      ];
    }),
  ) as Binds;
}

export function loadSettings() {
  settings.musicVolume = shareOf(loadNumber('vol', VOLUME_PERCENT.start));
  settings.audioShift = loadNumber('lat', AUDIO_DELAY_MS.start);
  for (const id of TUNING) settings[id] = loadNumber(id, settings[id]);
  settings.binds = mergeBinds(loadJson('keys'));
  settings.music = load('music') !== 'off';
  settings.sounds = load('sounds') !== 'off';
  const rhythmMode = load('rhythm-mode'),
    quizLevel = load('quiz-level'),
    bossLevel = load('boss-level'),
    runLevel = load('run-level'),
    bossMode = load('boss-mode');
  if (isKeyOf(RHYTHM_MODES, rhythmMode)) settings.rhythmMode = rhythmMode;
  if (isKeyOf(DIFFICULTIES, quizLevel)) settings.quizLevel = quizLevel;
  if (isKeyOf(DIFFICULTIES, bossLevel)) settings.bossLevel = bossLevel;
  if (isKeyOf(DIFFICULTIES, runLevel)) settings.runLevel = runLevel;
  if (bossMode === 'campaign' || isKeyOf(BOSSES, bossMode)) boss.mode = bossMode;
  // раньше победы хранились списком, без сложности: считаем, что это была вторая, «Обычный»
  const wins = loadJson('boss-wins') ?? {};
  settings.bossWins = Array.isArray(wins) ? Object.fromEntries(wins.map(key => [key, 2])) : wins;
}

const saveBinds = () => save('keys', JSON.stringify(settings.binds));

// клавиша, которую нажали в ответ на «Нажмите…»; Esc отменяет
export function bindKey(code: string) {
  const action = input.waitingFor;
  if (action && code !== 'Escape') {
    for (const a of keys(settings.binds)) settings.binds[a] = settings.binds[a].filter(c => c !== code); // одна клавиша на одно действие
    settings.binds[action] = [code];
  }
  input.waitingFor = null;
  saveBinds();
}

export function resetBinds() {
  settings.binds = mergeBinds(null);
  input.waitingFor = null;
  saveBinds();
}
