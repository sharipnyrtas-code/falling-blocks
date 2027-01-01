/** ряд переключателей, можно с картинками и описанием */
import type { ReactNode } from 'react';
import type { IconKey } from '../../../domain/types';
import { notifyUi } from '../hooks/use-game-state';
import { PixelIcon } from './picture';

interface ChipsProps<K extends string> {
  id: string;
  name: string; // имя группы, из него же id каждого переключателя
  options: readonly (readonly [key: K, label: string, icon?: IconKey])[];
  current: K;
  onPick: (key: K) => void;
  describe?: (key: K) => ReactNode; // под названием
}

export const Chips = <K extends string>({ id, name, options, current, onPick, describe }: ChipsProps<K>) => (
  <div className="chip-row" id={id}>
    {options.map(([key, label, icon]) => (
      <label key={key}>
        <input
          type="radio"
          id={`${name}-${key}`}
          name={name}
          value={key}
          checked={key === current}
          onChange={() => {
            onPick(key);
            notifyUi(); // сразу: иначе React вернёт прежний выбор до следующего кадра
          }}
        />
        {icon && <PixelIcon name={icon} />}
        <span>{label}</span>
        {describe?.(key)}
      </label>
    ))}
  </div>
);
