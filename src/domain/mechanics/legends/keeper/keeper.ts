/** Хранитель времени: записывает ходы игрока и возвращает их на поле */
import { KEEPER } from '../../../config/modes/legend-keeper';
import { LEGEND_NAMES } from '../../../content/legends';
import { after, emit } from '../../../arena/battle';
import type { Legend } from '../../../arena/legend';
import { clearRows } from '../../../arena/mechanics/clear-rows';
import { createCycle, recordTurn, resetCycle } from '../../../arena/mechanics/ghost-cycle';
import { finishMove, startTrack, watchMove } from '../../../arena/mechanics/move-record';
import { PLAIN_SOUVENIRS } from '../../../arena/mechanics/plain-souvenirs';
import { type KeeperBattle, callCopy, spendMove } from './keeper-copy';
import { KEEPER_CASES, KEEPER_TRICKS, showKeeper } from './keeper-scenes';

export const keeper: Legend<KeeperBattle> = {
  key: 'keeper',
  name: LEGEND_NAMES.keeper,
  line: 'Угу. Этот ход я уже видел. Повторим?',
  hp: KEEPER.hp,
  size: KEEPER.field,
  phases: [
    {
      name: 'Эхо',
      from: 1,
      rule: 'Часы запоминают четыре твоих хода, а потом бьют и выбирают самую опасную фигуру. После двух твоих ходов её копия упадёт в тот же столбец.',
      help: 'Красный знак на часах стоит у той, кого выберут. Пунктир показывает, куда ляжет копия. Подставь ей колодец: ряды копии бьют Хранителя вдвойне.',
    },
    {
      name: 'Призрак прошлого',
      from: KEEPER.ghostHealthShare,
      rule: 'Четыре хода запись, следующие четыре призрак повторяет их по порядку вместе с тобой. Сначала ложится твоя фигура, за ней копия. Потом часы отдыхают четыре хода.',
      help: 'Первые четыре хода ставь так, чтобы они пригодились дважды. Пунктир показывает эту копию, бледный контур следующую.',
    },
  ],
  extra: () => ({ cycle: createCycle(KEEPER.dialMoves), track: null, copy: null }),
  fallMs: battle => KEEPER.fallMs[battle.phase],
  spawned(battle) {
    battle.track = startTrack(battle.flyer!);
  },
  tick(battle, dt) {
    if (battle.track) watchMove(battle.track, battle.flyer!, dt);
  },
  act(battle) {
    if (battle.track && battle.flyer) watchMove(battle.track, battle.flyer, 0);
    return false;
  },
  resolve(battle, _, flyer) {
    // пишется то, что легло, а не то, что вышло: обмен через Hold часы не обманывает
    const record = finishMove(battle.track, flyer, KEEPER.replayPause),
      sector = battle.copy ? null : recordTurn(battle.cycle, record);
    battle.track = null;
    if (sector !== null) emit(battle, { kind: 'recorded', record, sector });
    clearRows(battle, { done: () => spendMove(battle) });
  },
  beforeSpawn: callCopy,
  enterPhase(battle) {
    resetCycle(battle.cycle);
    battle.copy = null;
    after(battle, KEEPER.openMs);
  },
  // копия и запись ходов на сувениры не смотрят: считаются только уложенные фигуры
  souvenirs: PLAIN_SOUVENIRS,
  showcase: showKeeper,
  tricks: KEEPER_TRICKS,
  scenes: KEEPER_CASES,
};
