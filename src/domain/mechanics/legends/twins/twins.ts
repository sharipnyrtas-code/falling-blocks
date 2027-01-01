/** Близнецы: легендарный босс с двумя глазами и двумя половинами поля */
import { TWINS } from '../../../config/modes/legend-twins';
import { LEGEND_NAMES } from '../../../content/legends';
import { plural, seconds } from '../../../common/utils';
import { after, emit } from '../../../arena/battle';
import { fits } from '../../../arena/flight';
import { type Legend, lose } from '../../../arena/legend';
import { holdAtCenter, launchAtCenter } from '../../../arena/mechanics/center-launch';
import { isShared, shareHealth } from '../../../arena/mechanics/health-parts';
import { fallPartner, launchPair } from '../../../arena/mechanics/mirror-pair';
import { type Side, SIDES } from '../../../arena/mechanics/split-field';
import { enrage, eyesInPhase, finishMove } from './twins-attacks';
import {
  TWINS_EXTRA,
  TWINS_PHASE,
  type TwinsBattle,
  favouriteOf,
  isPairTurn,
  survivorOf,
} from './twins-battle';
import { control, send, settlePartner } from './twins-control';
import { TWINS_SOUVENIRS } from './twins-souvenirs';
import { TWINS_SCENES, TWINS_TRICKS, showTwins } from './twins-scenes';

const fallPause = ({ wait, isPair, phase }: TwinsBattle) =>
  wait
    ? Infinity
    : isPair
      ? TWINS.pairFallMs
      : phase === TWINS_PHASE.rage
        ? TWINS.rageFallMs
        : TWINS.sentFallMs;

// верхняя из пары летит по своим часам, а причмочки действуют на обеих
const pairFallMs = ({ perks }: TwinsBattle) => TWINS.pairFallMs * (perks?.fallShare() ?? 1);

export const twins: Legend<TwinsBattle> = {
  key: 'twins',
  name: LEGEND_NAMES.twins,
  line: 'Эта фигура моя! Нет, моя! А ты что скажешь?',
  hp: TWINS.hp,
  size: TWINS.field,
  phases: [
    {
      name: 'Кому достанется?',
      from: 1,
      rule: `Фигура ждёт в центре, а ты решаешь, какому глазу её отдать. Глаз, которого обходили ${plural(TWINS.ignoredMoves, 'ход', 'хода', 'ходов')} подряд, толкает свою постройку к середине.`,
      help: `Ряд наверху ранит верхний глаз, внизу нижний. Следи за веками, их считают и значки рядом: чем шире открыт глаз, тем ближе толчок. Через ${seconds(TWINS.waitMs[TWINS_PHASE.choice])} фигура улетит сама.`,
    },
    {
      name: 'В один голос',
      from: TWINS.unisonHealthShare,
      rule: `Глаза моргают вместе, и ${plural(TWINS.pairMoves, 'ход', 'хода', 'ходов')} подряд фигура раздваивается: одна летит вверх, другая вниз. Потом ${plural(TWINS.singleMoves, 'обычный ход', 'обычных хода', 'обычных ходов')}, и всё сначала.`,
      help: `Пара двигается вместе, и помеха одной держит обеих. Посади первую стрелкой в её сторону, и вторая освободится. Одиночная ждёт в центре меньше: ${seconds(TWINS.waitMs[TWINS_PHASE.unison])}.`,
    },
    {
      name: 'Ярость',
      from: TWINS.rageHealthShare,
      rule: `Один глаз закрыт. Второй роняет ${plural(TWINS.rageShedRows, 'свой ряд', 'своих ряда', 'своих рядов')}, забирает себе все фигуры и толкает постройку каждые ${plural(TWINS.rageMoves, 'ход', 'хода', 'ходов')}.`,
      help: 'Собранный ряд сбивает счёт до толчка. Дырка в вытолкнутом ряду встаёт под самым низким столбцом, следующие под ней: оставь его для палки.',
    },
  ],
  steering:
    'Влево и вправо выбирают столбец, вверх и вниз отправляют фигуру к одному из глаз. В полёте стрелка в ту же сторону ускоряет, назад фигуру не вернуть. В ярости фигура отправляется сама.',
  powers: {
    up: 'отдать фигуру верхнему глазу, у пары ускорить верхнюю, на опоре сразу уложить',
    down: 'отдать фигуру нижнему глазу, у пары ускорить нижнюю, на опоре сразу уложить',
    drop: 'сброс: до отправки к глазу, на которого показывает стрелка у центра, у пары сразу обе',
  },
  extra: TWINS_EXTRA,
  setup({ eyes, hp }) {
    for (const side of SIDES) eyes[side].maxHp = Math.ceil(hp / SIDES.length);
    shareHealth(eyes, hp, SIDES);
  },

  // в ярости выбирать нечего, поэтому сторона известна уже в «Дальше»
  dress(battle, piece) {
    const survivor = survivorOf(battle);
    Object.assign(piece, { dir: survivor ?? 'down', isDirHidden: !survivor });
  },

  beforeSpawn(battle) {
    battle.isPair = battle.phase === TWINS_PHASE.unison && isPairTurn(battle.circle);
    battle.partner = null;
    if (!battle.isPair || battle.circle) return;
    emit(battle, { kind: 'unison' });
    after(battle, TWINS.unisonMs);
  },

  launch(battle, piece) {
    battle.wait = battle.partner = null;
    if (battle.isPair) {
      const { up, down } = launchPair(battle.field, piece);
      battle.partner = { flyer: up, fallTime: 0, landTime: 0, landMoves: 0 };
      return down;
    }
    const survivor = survivorOf(battle);
    if (!survivor) {
      const limit = TWINS.waitMs[battle.phase];
      battle.wait = { left: limit, limit };
    }
    return launchAtCenter(battle.field, piece, survivor ?? 'down');
  },

  spawned(battle) {
    if (!battle.partner) return;
    if (!fits(battle.field, battle.partner.flyer)) {
      lose(battle);
      return;
    }
    emit(battle, { kind: 'split' });
    after(battle, TWINS.splitMs);
  },

  fallMs: fallPause,

  tick(battle, dt) {
    if (battle.wait && holdAtCenter(battle, battle.wait, dt)) send(battle, favouriteOf(battle));
    if (
      battle.partner &&
      fallPartner(battle.field, battle.partner, dt, pairFallMs(battle), battle.perks?.landingMs())
    )
      settlePartner(battle);
  },

  act: (battle, action, isRepeat) => control(twins, battle, action, isRepeat),

  resolve(battle, _placed, flyer) {
    const { partner } = battle;
    if (partner) {
      // нижняя легла первой: ход продолжает верхняя со своими часами
      Object.assign(battle, partner, { partner: null, stage: 'flight' });
      return;
    }
    finishMove(battle, battle.isPair ? SIDES : [flyer.dir as Side]);
  },

  // ярость наступает и до второй фазы, если сразу бить один глаз
  duePhase(battle) {
    if (survivorOf(battle)) return TWINS_PHASE.rage;
    return battle.hp <= battle.maxHp * TWINS.unisonHealthShare ? TWINS_PHASE.unison : TWINS_PHASE.choice;
  },

  enterPhase(battle) {
    battle.circle = 0;
    // фазу открыли со стенда: здоровье задано суммой, раздаём его глазам
    if (!isShared(battle, battle.eyes) || (battle.phase === TWINS_PHASE.rage && !survivorOf(battle)))
      shareHealth(battle.eyes, battle.hp, eyesInPhase(battle.phase));
    const survivor = survivorOf(battle);
    if (battle.phase === TWINS_PHASE.rage) {
      enrage(battle, survivor!);
    } else if (!survivor) {
      // один глаз закрыт раньше времени: вторая фаза только мелькнёт, срастаться некому
      emit(battle, { kind: 'grown' });
      after(battle, TWINS.nerveMs);
    }
  },

  souvenirs: TWINS_SOUVENIRS,
  showcase: showTwins,
  tricks: TWINS_TRICKS,
  scenes: TWINS_SCENES,
};
