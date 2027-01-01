/** карточка с пейзажем: режим в меню или тема вопросов */
import { useLayoutEffect, useRef } from 'react';
import type { ComponentProps } from 'react';
import type { ThemeKey } from '../../../domain/types';
import { drawScene } from '../../canvas/scenery/scene';
import { themeStyle } from '../theme';

const WIDTH = 96,
  HEIGHT = 44;

interface SceneCardProps extends ComponentProps<'button'> {
  name: string;
  info: string;
  music: string;
  note?: string; // справа от описания
  theme: ThemeKey;
  isSelected?: boolean; // без него карточка не выбирается, а сразу открывает
  paint?: (view: HTMLCanvasElement) => void; // поверх пейзажа; функция не должна меняться между обновлениями
}

export function SceneCard({ name, info, music, note, theme, isSelected, paint, ...button }: SceneCardProps) {
  const view = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    drawScene(view.current!, WIDTH, HEIGHT, theme);
    paint?.(view.current!);
  }, [theme, paint]);

  return (
    <button
      {...button}
      className="scene-card"
      type="button"
      aria-pressed={isSelected}
      style={themeStyle(theme)}
    >
      <canvas className="scene-view" ref={view} />
      <strong>{name}</strong>
      <span className="scene-info">{info}</span>
      {note && <span className="stars">{note}</span>}
      <span className="scene-music">♪ {music}</span>
    </button>
  );
}
