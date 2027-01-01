/** меню: выбор режима */
import { useState } from 'react';
import type { ModeKey } from '../../../domain/types';
import { keys } from '../../../domain/common/utils';
import { MODES } from '../../../domain/content/modes';
import { climb } from '../../../domain/state/state';
import { bestScore, isPure } from '../../../domain/rules/mode';
import { ROGUE_FLOORS, runFloors } from '../../../domain/rules/run-floors';
import { runBest } from '../../../domain/mechanics/run/run-best';
import { openMode } from '../../../domain/mechanics/match/match';
import { savedRun } from '../../../domain/mechanics/run/run-save';
import { drawBossSprite } from '../../canvas/sprites/boss-sprites';
import { el } from '../../common/dom';
import { SceneCard } from '../common/scene-card';
import { AchievementsButton } from '../dialogs/achievements';
import { BestiaryButton } from '../dialogs/bestiary';
import { openHelp } from '../guide';
import { useGameState } from '../hooks/use-game-state';

export function MenuScreen() {
  const best = useGameState(bestScore);
  const title = useGameState(() => (isPure() ? 'Рекорд «Классики»' : 'Рекорд'));
  return (
    <section className="menu" id="menuScreen" data-shake>
      <h1>Падающие блоки</h1>
      <div className="scene-cards" id="modes" role="group" aria-label="Режим игры">
        {keys(MODES).map(key => (
          <ModeCard key={key} mode={key} />
        ))}
      </div>
      <div className="menu-actions">
        <button className="btn" id="help2" type="button" onClick={openHelp}>
          Как играть
        </button>
        <AchievementsButton />
        <BestiaryButton />
      </div>
      <p id="menuBest">{best > 0 && `${title}: ${best.toLocaleString('ru')}`}</p>
    </section>
  );
}

function ModeCard({ mode }: { mode: ModeKey }) {
  const { name, music, theme } = MODES[mode];
  const [info] = useState(() => modeInfo(mode)); // меню открывается заново после каждой партии
  return (
    <SceneCard
      data-mode={mode}
      name={name}
      info={info}
      music={music}
      theme={theme}
      paint={mode === 'boss' ? drawBossCrowd : undefined}
      onClick={() => openMode(mode)}
    />
  );
}

// сохранённый забег, лучший этаж на карточке рогалика, ступень и осколки на карточке «Подъёма»
function modeInfo(mode: ModeKey) {
  const saved = savedRun(mode);
  if (saved) return `продолжить: этаж ${saved.run.floor} из ${runFloors(saved.run)}`;
  if (mode === 'rogue') {
    const { isWon, floor } = runBest();
    if (isWon) return 'забег пройден!';
    if (floor) return `лучший этаж: ${floor} из ${ROGUE_FLOORS}`;
  }
  if (mode === 'climb' && (climb.best || climb.shards))
    return `ступень ${climb.open}, осколков: ${climb.shards}`;
  return MODES[mode].info;
}

// боссы на карточке битвы
function drawBossCrowd(view: HTMLCanvasElement) {
  const c = view.getContext('2d')!,
    sprite = el('canvas');
  for (const [look, x] of [
    ['octopus', -16],
    ['king', 56],
    ['clown', 20],
  ] as const) {
    drawBossSprite(sprite, look, 900);
    c.drawImage(sprite, x, 0);
  }
}
