/** действия настроек: применить и сохранить */
import type { DifficultyKey, RhythmMode } from '../../domain/types';
import type { TUNING } from '../../domain/mechanics/match/settings';
import { save } from '../../domain/ports/saves';
import { settings } from '../../domain/state/state';
import { speaker } from '../common/speaker';

export function toggleMusic() {
  speaker.setMusic(!settings.music);
  save('music', settings.music ? 'on' : 'off');
}

export function toggleSounds() {
  speaker.setSounds(!settings.sounds);
  save('sounds', settings.sounds ? 'on' : 'off');
}

export function setMusicVolume(percent: number) {
  speaker.setMusicVolume(percent / 100);
  save('vol', percent);
}

export function setAudioShift(ms: number) {
  settings.audioShift = ms;
  save('lat', ms);
}

export function setTuning(id: (typeof TUNING)[number], value: number) {
  settings[id] = value;
  save(id, value);
}

export function setRhythmMode(mode: RhythmMode) {
  settings.rhythmMode = mode;
  save('rhythm-mode', mode);
}

export function setBossLevel(level: DifficultyKey) {
  settings.bossLevel = level;
  save('boss-level', level);
}

export function setRunLevel(level: DifficultyKey) {
  settings.runLevel = level;
  save('run-level', level);
}

export function setQuizLevel(level: DifficultyKey) {
  settings.quizLevel = level;
  save('quiz-level', level);
}
