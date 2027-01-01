/** выбор сложности: ряд плиток с подписью о скорости или большие карточки забега */
import type { DifficultyKey } from '../../../domain/types';
import { DIFFICULTIES, DIFFICULTY_KEYS } from '../../../domain/config/shared/difficulty-levels';
import { describeRun, describeSpeed } from '../../../domain/rules/difficulty';
import { Chips } from './chips';

const LEVELS = DIFFICULTY_KEYS.map(key => [key, DIFFICULTIES[key].name, DIFFICULTIES[key].icon] as const);

interface DifficultyPickerProps {
  current: DifficultyKey;
  onPick: (level: DifficultyKey) => void;
}

export const DifficultyPicker = ({ current, onPick }: DifficultyPickerProps) => (
  <fieldset className="chips" id="level">
    <legend>Сложность</legend>
    <Chips id="levelList" name="level" options={LEVELS} current={current} onPick={onPick} />
    <p id="levelSpeed">{describeSpeed(DIFFICULTIES[current])}</p>
  </fieldset>
);

const describeLevel = (key: DifficultyKey) => (
  <>
    <span className="level-text">{describeRun(DIFFICULTIES[key])}</span>
    <span className="level-speed">{describeSpeed(DIFFICULTIES[key])}</span>
  </>
);

// в рогалике сложность меняет больше, чем скорость: всё написано на карточках, чтобы сравнить до выбора
export const RunDifficultyCards = ({ current, onPick }: DifficultyPickerProps) => (
  <div role="radiogroup" aria-label="Сложность">
    <Chips
      id="levelCards"
      name="level"
      options={LEVELS}
      current={current}
      onPick={onPick}
      describe={describeLevel}
    />
  </div>
);
