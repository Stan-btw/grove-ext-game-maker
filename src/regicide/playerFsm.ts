/**
 * Pure player state machine for the Regicide arcade.
 *
 * `stepPlayerFsm` mutates the supplied `state` in place and returns the list
 * of sound cues that the caller should play this tick. The function has no
 * dependency on Three.js, the DOM, or the Web Audio API — it is unit-tested
 * directly with a `state` object and an `input` snapshot.
 *
 * All balance / timing numbers come from `./constants` so they can be tuned
 * in one place.
 */
import { tuning, STATE_DURATIONS } from './constants';

export type PlayerStateName =
  | 'idle_stand_A'
  | 'idle_stand_B'
  | 'walk'
  | 'run'
  | 'turn_stand_A'
  | 'turn_stand_B'
  | 'break'
  | 'idle_to_crouch'
  | 'crouch'
  | 'crouch_to_idle'
  | 'turn_crouch'
  | 'jump_begin'
  | 'jump_up'
  | 'jump'
  | 'jump_down'
  | 'landing'
  | 'dragon_punch_begin'
  | 'dragon_punch_up'
  | 'dragon_punch_end'
  | 'Combination1'
  | 'Combination2'
  | 'Combination3'
  | 'Combination4'
  | 'Knee'
  | 'crouch_attack1'
  | 'crouch_attack2'
  | 'run_kick_begin'
  | 'run_kick'
  | 'run_kick_end'
  | 'jump_attack'
  | 'guard_stand'
  | 'guard_crouch'
  | 'dash'
  | 'circle_slash_begin'
  | 'circle_slash'
  | 'circle_slash_end'
  | 'magic_begin'
  | 'magic_loop'
  | 'magic_end'
  | 'std_magic_begin'
  | 'std_magic'
  | 'jump_magic'
  | 'charm_magic_begin'
  | 'charm_magic_loop'
  | 'charm_magic_end'
  | 'enchant_begin'
  | 'enchant_loop'
  | 'enchant_end'
  | 'ultimate_begin'
  | 'ultimate'
  | 'damage_head'
  | 'damage_body'
  | 'damage_crouch'
  | 'blow_begin'
  | 'blow_air'
  | 'blow_landing'
  | 'blow_lying'
  | 'standup';

export const ALL_PLAYER_STATES: PlayerStateName[] = [
  'idle_stand_A',
  'idle_stand_B',
  'walk',
  'run',
  'turn_stand_A',
  'turn_stand_B',
  'break',
  'idle_to_crouch',
  'crouch',
  'crouch_to_idle',
  'turn_crouch',
  'jump_begin',
  'jump_up',
  'jump',
  'jump_down',
  'landing',
  'dragon_punch_begin',
  'dragon_punch_up',
  'dragon_punch_end',
  'Combination1',
  'Combination2',
  'Combination3',
  'Combination4',
  'Knee',
  'crouch_attack1',
  'crouch_attack2',
  'run_kick_begin',
  'run_kick',
  'run_kick_end',
  'jump_attack',
  'guard_stand',
  'guard_crouch',
  'dash',
  'circle_slash_begin',
  'circle_slash',
  'circle_slash_end',
  'magic_begin',
  'magic_loop',
  'magic_end',
  'std_magic_begin',
  'std_magic',
  'jump_magic',
  'charm_magic_begin',
  'charm_magic_loop',
  'charm_magic_end',
  'enchant_begin',
  'enchant_loop',
  'enchant_end',
  'ultimate_begin',
  'ultimate',
  'damage_head',
  'damage_body',
  'damage_crouch',
  'blow_begin',
  'blow_air',
  'blow_landing',
  'blow_lying',
  'standup',
];

/** States where the player cannot be controlled (knockback chain). */
export const KNOCKBACK_STATES: PlayerStateName[] = [
  'blow_begin',
  'blow_air',
  'blow_landing',
  'blow_lying',
  'standup',
  'damage_head',
  'damage_body',
  'damage_crouch',
];

/** States where the player is performing a non-interruptible attack. */
export const ATTACK_STATES: PlayerStateName[] = [
  'Combination1',
  'Combination2',
  'Combination3',
  'Combination4',
  'Knee',
  'crouch_attack1',
  'crouch_attack2',
  'dragon_punch_begin',
  'dragon_punch_up',
  'dragon_punch_end',
  'circle_slash_begin',
  'circle_slash',
  'magic_loop',
  'std_magic_begin',
  'std_magic',
  'jump_magic',
  'charm_magic_begin',
  'charm_magic_loop',
  'ultimate',
];

/** Direction left/right the player is moving this tick. -1 = left, 1 = right. */
export type Direction = -1 | 0 | 1;

/** A snapshot of the keyboard state. */
export interface PlayerKeys {
  a: boolean;
  d: boolean;
  w: boolean;
  s: boolean;
  ArrowLeft: boolean;
  ArrowRight: boolean;
  ArrowUp: boolean;
  ArrowDown: boolean;
  Space: boolean;
  Shift: boolean;
  j: boolean;
  k: boolean;
  m: boolean;
  u: boolean;
}

/** Pure-input snapshot passed to the FSM each tick. */
export interface PlayerFsmInput {
  keys: PlayerKeys;
  grounded: boolean;
  isPlaying: boolean;
  targetDirection: Direction;
  isMovingInput: boolean;
  isRunningInput: boolean;
  isCrouching: boolean;
}

/** Mutable player state shared with the rendering loop. */
export interface PlayerFsmState {
  playerState: PlayerStateName;
  stateTimer: number;
  animFrameIndex: number;
  animTime: number;
  comboChainQueued: boolean;
  idleStandBTimer: number;
  damageFlashTimer: number;
  dashCooldown: number;
  velocityY: number;
  velocityX: number;
  airSpeedCap: number;
  isGrounded: boolean;
  playerDirection: -1 | 1;
  isDoubleTapRunning: boolean;
  /** World X coordinate. Mutated by the render loop, read by hit detection. */
  playerX: number;
  /** World Y coordinate (center of the player sprite). */
  playerY: number;
  coyoteTimer: number;
}

/** A sound effect cue emitted by the FSM. The caller is responsible for playing it. */
export type SoundCue =
  | 'swing'
  | 'jump'
  | 'dash'
  | 'hit'
  | 'collect'
  | 'skeletonDefeat'
  | 'playerHit'
  | 'gameOver'
  | 'start';

/** A no-op keys object used to build default state in tests. */
export function emptyKeys(): PlayerKeys {
  return {
    a: false,
    d: false,
    w: false,
    s: false,
    ArrowLeft: false,
    ArrowRight: false,
    ArrowUp: false,
    ArrowDown: false,
    Space: false,
    Shift: false,
    j: false,
    k: false,
    m: false,
    u: false,
  };
}

/** Default state for a fresh game. */
export function defaultPlayerState(): PlayerFsmState {
  return {
    playerState: 'idle_stand_A',
    stateTimer: 0,
    animFrameIndex: 0,
    animTime: 0,
    comboChainQueued: false,
    idleStandBTimer: 0,
    damageFlashTimer: 0,
    dashCooldown: 0,
    velocityY: 0,
    velocityX: 0,
    airSpeedCap: 0,
    isGrounded: true,
    playerDirection: 1,
    isDoubleTapRunning: false,
    playerX: 0,
    playerY: 1.0,
    coyoteTimer: 0,
  };
}

/** Begin a dash. The FSM leaves regular movement to the caller's physics loop. */
export function startDash(
  state: PlayerFsmState,
  dir: -1 | 1,
  nowMs: number,
  lastKeyUp: { left: number; right: number }
): void {
  if (!isPlayerControllable(state)) return;
  if (state.dashCooldown > 0) return;

  state.playerState = 'dash';
  state.playerDirection = dir;
  state.stateTimer = tuning.DASH_DURATION;
  state.dashCooldown = tuning.DASH_COOLDOWN;
  state.animFrameIndex = 0;
  state.animTime = 0;
  // Caller is expected to play `dash` sound — the FSM doesn't know about
  // audio. We keep the cue list for sounds that originate from transitions.
  void nowMs;
  void lastKeyUp;
}

/** True if the player can take damage / accept input from the keyboard. */
export function isPlayerControllable(state: PlayerFsmState): boolean {
  return !KNOCKBACK_STATES.includes(state.playerState);
}

/** Force the player into a knockback chain (called by the enemy-attack path). */
export function applyHeavyHit(
  state: PlayerFsmState,
  knockbackVelocityX: number,
  knockbackVelocityY: number
): void {
  state.playerState = 'blow_begin';
  state.stateTimer = 0.2;
  state.animFrameIndex = 0;
  state.animTime = 0;
  state.velocityY = 2.0;
  state.damageFlashTimer = tuning.INVINCIBILITY_SECONDS;
  // The X knockback magnitude is applied to `playerX` by the caller before
  // calling this — we don't know the position offset here.
  void knockbackVelocityX;
  void knockbackVelocityY;
}

/** Force the player into a light-hit state with i-frames. */
export function applyLightHit(state: PlayerFsmState, hit: 'head' | 'body' | 'crouch'): void {
  state.playerState =
    hit === 'head' ? 'damage_head' : hit === 'body' ? 'damage_body' : 'damage_crouch';
  state.damageFlashTimer = tuning.INVINCIBILITY_SECONDS;
}

/**
 * Step the player state machine by `dt` seconds using the current `input` snapshot.
 *
 * The `state` object is mutated in place; the function returns the list of
 * sound cues the caller should play this tick. The caller is also responsible
 * for applying gravity, platform collision, and horizontal motion.
 */
export function stepPlayerFsm(
  state: PlayerFsmState,
  input: PlayerFsmInput,
  dt: number
): SoundCue[] {
  const sounds: SoundCue[] = [];
  const { keys, grounded, isPlaying, targetDirection, isMovingInput, isRunningInput, isCrouching } =
    input;

  // Decrement shared timers.
  if (state.stateTimer > 0) state.stateTimer -= dt;
  if (state.dashCooldown > 0) state.dashCooldown -= dt;
  if (state.damageFlashTimer > 0) state.damageFlashTimer -= dt;

  if (grounded) {
    state.coyoteTimer = 0.12;
  } else if (state.coyoteTimer > 0) {
    state.coyoteTimer -= dt;
  }

  const currentState = state.playerState;
  let nextState: PlayerStateName = currentState;
  const triggerAttack = isPlaying && keys.j;
  const triggerKnee = isPlaying && keys.k;

  const GROUND_STATES: PlayerStateName[] = [
    'idle_stand_A',
    'idle_stand_B',
    'walk',
    'run',
    'turn_stand_A',
    'turn_stand_B',
    'break',
    'idle_to_crouch',
    'crouch',
    'crouch_to_idle',
    'turn_crouch',
    'landing',
    'guard_stand',
    'guard_crouch',
  ];

  if (!grounded && GROUND_STATES.includes(currentState)) {
    nextState = 'jump_down';
  } else {
    switch (currentState) {
    case 'idle_stand_A':
    case 'idle_stand_B': {
      if (currentState === 'idle_stand_B') {
        state.idleStandBTimer -= dt;
        if (state.idleStandBTimer <= 0) nextState = 'idle_stand_A';
      }
      if (triggerAttack) {
        if (keys.w && grounded) {
          nextState = 'dragon_punch_begin';
          setTimed(state, 'dragon_punch_begin');
          sounds.push('swing');
          keys.j = false;
        } else {
          nextState = 'Combination1';
          setTimed(state, 'Combination1', 0.36);
          state.comboChainQueued = false;
          sounds.push('swing');
          keys.j = false;
        }
      } else if (triggerKnee) {
        nextState = 'Knee';
        setTimed(state, 'Knee', 0.36);
        sounds.push('swing');
        keys.k = false;
      } else if (keys.m) {
        nextState = 'magic_begin';
        setTimed(state, 'magic_begin', 0.15);
        sounds.push('swing');
        keys.m = false;
      } else if (keys.u) {
        nextState = 'ultimate_begin';
        setTimed(state, 'ultimate_begin', 0.2);
        sounds.push('swing');
        keys.u = false;
      } else if (keys.w && grounded) {
        nextState = 'jump_begin';
        setTimed(state, 'jump_begin', 0.08);
        sounds.push('jump');
        state.coyoteTimer = 0;
      } else if (isCrouching) {
        nextState = 'idle_to_crouch';
        setTimed(state, 'idle_to_crouch', 0.1);
      } else if (isRunningInput) {
        if (targetDirection !== state.playerDirection) {
          nextState = currentState === 'idle_stand_B' ? 'turn_stand_B' : 'turn_stand_A';
          setTimed(state, nextState, 0.1);
        } else {
          nextState = 'run';
        }
      } else if (isMovingInput) {
        if (targetDirection !== state.playerDirection) {
          nextState = currentState === 'idle_stand_B' ? 'turn_stand_B' : 'turn_stand_A';
          setTimed(state, nextState, 0.1);
        } else {
          nextState = 'walk';
        }
      } else if (keys.Shift) {
        nextState = 'guard_stand';
      }
      break;
    }

    case 'walk': {
      if (triggerAttack) {
        if (keys.w && grounded) {
          nextState = 'dragon_punch_begin';
          setTimed(state, 'dragon_punch_begin', 0.15);
          sounds.push('swing');
          keys.j = false;
        } else {
          nextState = 'Combination1';
          setTimed(state, 'Combination1', 0.36);
          state.comboChainQueued = false;
          sounds.push('swing');
          keys.j = false;
        }
      } else if (triggerKnee) {
        nextState = 'Knee';
        setTimed(state, 'Knee', 0.36);
        sounds.push('swing');
        keys.k = false;
      } else if (keys.m) {
        nextState = 'magic_begin';
        setTimed(state, 'magic_begin', 0.15);
        sounds.push('swing');
        keys.m = false;
      } else if (keys.u) {
        nextState = 'ultimate_begin';
        setTimed(state, 'ultimate_begin', 0.2);
        sounds.push('swing');
        keys.u = false;
      } else if (keys.w && grounded) {
        nextState = 'jump_begin';
        setTimed(state, 'jump_begin', 0.08);
        sounds.push('jump');
        state.coyoteTimer = 0;
      } else if (isCrouching) {
        nextState = 'idle_to_crouch';
        setTimed(state, 'idle_to_crouch', 0.1);
      } else if (!isMovingInput) {
        nextState = 'idle_stand_A';
      } else if (isRunningInput) {
        nextState = 'run';
      } else if (targetDirection !== state.playerDirection) {
        nextState = 'turn_stand_A';
        setTimed(state, 'turn_stand_A', 0.1);
      }
      break;
    }

    case 'run': {
      if (triggerAttack) {
        if (keys.w && grounded) {
          nextState = 'dragon_punch_begin';
          setTimed(state, 'dragon_punch_begin', 0.15);
          sounds.push('swing');
          keys.j = false;
        } else {
          nextState = 'run_kick_begin';
          setTimed(state, 'run_kick_begin', 0.12);
          sounds.push('swing');
          keys.j = false;
        }
      } else if (triggerKnee) {
        nextState = 'circle_slash_begin';
        setTimed(state, 'circle_slash_begin', 0.1);
        sounds.push('swing');
        keys.k = false;
      } else if (keys.w && grounded) {
        nextState = 'jump_begin';
        setTimed(state, 'jump_begin', 0.08);
        sounds.push('jump');
        state.coyoteTimer = 0;
      } else if (isCrouching) {
        nextState = 'idle_to_crouch';
        setTimed(state, 'idle_to_crouch', 0.1);
      } else if (!isMovingInput) {
        nextState = 'break';
        setTimed(state, 'break', 0.2);
      } else if (!isRunningInput) {
        nextState = 'walk';
      } else if (targetDirection !== state.playerDirection) {
        nextState = 'turn_stand_B';
        setTimed(state, 'turn_stand_B', 0.1);
      }
      break;
    }

    case 'turn_stand_A':
      if (state.stateTimer <= 0) {
        nextState = isRunningInput ? 'run' : isMovingInput ? 'walk' : 'idle_stand_A';
      }
      break;

    case 'turn_stand_B':
      if (state.stateTimer <= 0) {
        nextState = isRunningInput ? 'run' : isMovingInput ? 'walk' : 'idle_stand_B';
        if (nextState === 'idle_stand_B') {
          state.idleStandBTimer = 2.0;
        }
      }
      break;

    case 'break':
      if (state.stateTimer <= 0) {
        nextState = 'idle_stand_B';
        state.idleStandBTimer = 2.0;
      }
      break;

    case 'idle_to_crouch':
      if (state.stateTimer <= 0) nextState = 'crouch';
      break;

    case 'crouch': {
      if (!isCrouching) {
        nextState = 'crouch_to_idle';
        setTimed(state, 'crouch_to_idle', 0.1);
      } else if (triggerAttack) {
        nextState = 'crouch_attack1';
        setTimed(state, 'crouch_attack1', 0.36);
        state.comboChainQueued = false;
        sounds.push('swing');
        keys.j = false;
      } else if (triggerKnee) {
        nextState = 'charm_magic_begin';
        setTimed(state, 'charm_magic_begin', 0.2);
        sounds.push('swing');
        keys.k = false;
      } else if (isMovingInput && targetDirection !== state.playerDirection) {
        nextState = 'turn_crouch';
        setTimed(state, 'turn_crouch', 0.1);
      } else if (keys.Shift) {
        nextState = 'guard_crouch';
      }
      break;
    }

    case 'crouch_to_idle':
      if (state.stateTimer <= 0) nextState = 'idle_stand_A';
      break;

    case 'turn_crouch':
      if (state.stateTimer <= 0) {
        nextState = 'crouch';
      }
      break;

    case 'jump_begin':
      if (state.stateTimer <= 0) {
        state.velocityY = tuning.JUMP_VELOCITY;
        nextState = 'jump_up';
      }
      break;

    case 'jump_up':
      if (!keys.w && state.velocityY > 4.0) {
        state.velocityY = 4.0;
      }
      if (state.velocityY <= 2.0) nextState = 'jump';
      if (triggerKnee) {
        nextState = 'jump_magic';
        setTimed(state, 'jump_magic', 0.35);
        sounds.push('swing');
        keys.k = false;
      } else if (triggerAttack) {
        nextState = 'jump_attack';
        setTimed(state, 'jump_attack', 0.38);
        sounds.push('swing');
        keys.j = false;
      }
      break;

    case 'jump':
      if (state.velocityY < -2.0) {
        nextState = 'jump_down';
      } else if (grounded) {
        nextState = 'landing';
        setTimed(state, 'landing', 0.14);
      }
      if (triggerKnee) {
        nextState = 'jump_magic';
        setTimed(state, 'jump_magic', 0.35);
        sounds.push('swing');
        keys.k = false;
      } else if (triggerAttack) {
        nextState = 'jump_attack';
        setTimed(state, 'jump_attack', 0.38);
        sounds.push('swing');
        keys.j = false;
      }
      break;

    case 'jump_down':
      if (grounded) {
        nextState = 'landing';
        setTimed(state, 'landing', 0.14);
      } else if (keys.w && state.coyoteTimer > 0) {
        nextState = 'jump_begin';
        setTimed(state, 'jump_begin', 0.08);
        sounds.push('jump');
        state.coyoteTimer = 0;
      }
      if (triggerKnee) {
        nextState = 'jump_magic';
        setTimed(state, 'jump_magic', 0.35);
        sounds.push('swing');
        keys.k = false;
      } else if (triggerAttack) {
        nextState = 'jump_attack';
        setTimed(state, 'jump_attack', 0.38);
        sounds.push('swing');
        keys.j = false;
      }
      break;

    case 'landing':
      if (isCrouching) {
        nextState = 'crouch';
      } else if (state.stateTimer <= 0) {
        nextState = 'idle_stand_A';
      }
      break;

    case 'dragon_punch_begin':
      if (state.stateTimer <= 0) {
        nextState = 'dragon_punch_up';
        state.velocityY = tuning.DRAGON_PUNCH_LAUNCH;
        state.isGrounded = false;
        resetAnim(state);
        sounds.push('jump');
      }
      break;

    case 'dragon_punch_up':
      if (grounded && state.velocityY <= 0) {
        nextState = 'dragon_punch_end';
        setTimed(state, 'dragon_punch_end', 0.18);
        resetAnim(state);
        sounds.push('jump');
      }
      break;

    case 'dragon_punch_end':
      if (state.stateTimer <= 0) {
        nextState = 'idle_stand_B';
        state.idleStandBTimer = 2.0;
        state.damageFlashTimer = tuning.INVINCIBILITY_SECONDS;
      }
      break;

    case 'Combination1':
    case 'Combination2':
    case 'Combination3':
    case 'Combination4': {
      if (triggerAttack && state.stateTimer < tuning.COMBO_CHAIN_WINDOW) {
        state.comboChainQueued = true;
        keys.j = false;
      }
      if (state.stateTimer <= 0) {
        if (state.comboChainQueued) {
          if (currentState === 'Combination1') {
            nextState = 'Combination2';
            setTimed(state, 'Combination2', 0.36);
          } else if (currentState === 'Combination2') {
            nextState = 'Combination3';
            setTimed(state, 'Combination3', 0.42);
          } else if (currentState === 'Combination3') {
            nextState = 'Combination4';
            setTimed(state, 'Combination4', 0.66);
          } else {
            nextState = 'idle_stand_B';
            state.idleStandBTimer = 2.0;
          }
          state.animFrameIndex = 0;
          state.comboChainQueued = false;
          sounds.push('swing');
        } else {
          nextState = 'idle_stand_B';
          state.idleStandBTimer = 2.0;
        }
      }
      break;
    }

    case 'Knee':
      if (state.stateTimer <= 0) {
        nextState = 'idle_stand_B';
        state.idleStandBTimer = 2.0;
      }
      break;

    case 'crouch_attack1':
      if (triggerAttack && state.stateTimer < tuning.COMBO_CHAIN_WINDOW) {
        state.comboChainQueued = true;
        keys.j = false;
      }
      if (state.stateTimer <= 0) {
        if (state.comboChainQueued) {
          nextState = 'crouch_attack2';
          setTimed(state, 'crouch_attack2', 0.54);
          state.animFrameIndex = 0;
          state.comboChainQueued = false;
          sounds.push('swing');
        } else {
          nextState = 'crouch';
        }
      }
      break;

    case 'crouch_attack2':
      if (state.stateTimer <= 0) nextState = 'crouch';
      break;

    case 'run_kick_begin':
      if (state.stateTimer <= 0) {
        nextState = 'run_kick';
        setTimed(state, 'run_kick', 0.12);
      }
      break;

    case 'run_kick':
      if (state.stateTimer <= 0) {
        nextState = 'run_kick_end';
        setTimed(state, 'run_kick_end', 0.3);
      }
      break;

    case 'run_kick_end':
      if (state.stateTimer <= 0) {
        nextState = 'idle_stand_B';
        state.idleStandBTimer = 2.0;
      }
      break;

    case 'jump_attack':
      if (state.stateTimer <= 0) nextState = 'jump';
      break;

    case 'guard_stand':
      if (triggerKnee) {
        nextState = 'enchant_begin';
        setTimed(state, 'enchant_begin', 0.2);
        sounds.push('swing');
        keys.k = false;
      } else if (!keys.Shift) {
        nextState = 'idle_stand_A';
      } else if (isCrouching) {
        nextState = 'guard_crouch';
      }
      break;

    case 'guard_crouch':
      if (!keys.Shift) {
        nextState = 'crouch';
      } else if (!isCrouching) {
        nextState = 'guard_stand';
      }
      break;

    case 'damage_head':
    case 'damage_body':
    case 'damage_crouch':
      if (state.stateTimer <= 0) {
        if (isCrouching) {
          nextState = 'crouch';
        } else {
          nextState = 'idle_stand_B';
          state.idleStandBTimer = 2.0;
        }
        state.damageFlashTimer = tuning.INVINCIBILITY_SECONDS;
      }
      break;

    case 'blow_begin':
      if (state.stateTimer <= 0) nextState = 'blow_air';
      break;

    case 'blow_air':
      if (grounded) {
        nextState = 'blow_landing';
        setTimed(state, 'blow_landing', 0.2);
      }
      break;

    case 'blow_landing':
      if (state.stateTimer <= 0) {
        nextState = 'blow_lying';
        setTimed(state, 'blow_lying', 0.25);
      }
      break;

    case 'blow_lying':
      if (state.stateTimer <= 0) {
        nextState = 'standup';
        setTimed(state, 'standup', 0.3);
      }
      break;

    case 'standup':
      if (state.stateTimer <= 0) {
        nextState = 'idle_stand_B';
        state.idleStandBTimer = 2.0;
        state.damageFlashTimer = tuning.INVINCIBILITY_SECONDS;
      }
      break;

    case 'dash':
      if (state.stateTimer <= 0) {
        nextState = 'idle_stand_B';
        state.idleStandBTimer = 2.0;
      }
      break;

    case 'circle_slash_begin':
      if (state.stateTimer <= 0) {
        nextState = 'circle_slash';
        setTimed(state, 'circle_slash', 0.3);
      }
      break;

    case 'circle_slash':
      if (state.stateTimer <= 0) {
        nextState = 'circle_slash_end';
        setTimed(state, 'circle_slash_end', 0.15);
      }
      break;

    case 'circle_slash_end':
      if (state.stateTimer <= 0) {
        nextState = 'idle_stand_B';
        state.idleStandBTimer = 2.0;
      }
      break;

    case 'magic_begin':
      if (state.stateTimer <= 0) {
        nextState = 'magic_loop';
        setTimed(state, 'magic_loop', 0.6);
      }
      break;

    case 'magic_loop': {
      if (triggerAttack && state.stateTimer > 0.3) {
        nextState = 'std_magic_begin';
        setTimed(state, 'std_magic_begin', 0.15);
        state.animFrameIndex = 0;
        sounds.push('swing');
        keys.j = false;
      } else if (state.stateTimer <= 0) {
        nextState = 'magic_end';
        setTimed(state, 'magic_end', 0.15);
      }
      break;
    }

    case 'magic_end':
      if (state.stateTimer <= 0) {
        nextState = 'idle_stand_B';
        state.idleStandBTimer = 2.0;
      }
      break;

    case 'std_magic_begin':
      if (state.stateTimer <= 0) {
        nextState = 'std_magic';
        setTimed(state, 'std_magic', 0.25);
      }
      break;

    case 'std_magic':
      if (state.stateTimer <= 0) {
        nextState = 'magic_end';
        setTimed(state, 'magic_end', 0.15);
      }
      break;

    case 'jump_magic':
      if (state.stateTimer <= 0) {
        nextState = 'jump_down';
      }
      break;

    case 'charm_magic_begin':
      if (state.stateTimer <= 0) {
        nextState = 'charm_magic_loop';
        setTimed(state, 'charm_magic_loop', 0.4);
      }
      break;

    case 'charm_magic_loop':
      if (state.stateTimer <= 0) {
        nextState = 'charm_magic_end';
        setTimed(state, 'charm_magic_end', 0.2);
      }
      break;

    case 'charm_magic_end':
      if (state.stateTimer <= 0) {
        nextState = 'crouch';
      }
      break;

    case 'enchant_begin':
      if (state.stateTimer <= 0) {
        nextState = 'enchant_loop';
        setTimed(state, 'enchant_loop', 0.4);
      }
      break;

    case 'enchant_loop':
      if (state.stateTimer <= 0) {
        nextState = 'enchant_end';
        setTimed(state, 'enchant_end', 0.15);
      }
      break;

    case 'enchant_end':
      if (state.stateTimer <= 0) {
        nextState = 'guard_stand';
      }
      break;

    case 'ultimate_begin':
      if (state.stateTimer <= 0) {
        nextState = 'ultimate';
        setTimed(state, 'ultimate', 0.6);
      }
      break;

    case 'ultimate':
      if (state.stateTimer <= 0) {
        nextState = 'idle_stand_B';
        state.idleStandBTimer = 2.0;
        state.damageFlashTimer = tuning.INVINCIBILITY_SECONDS;
      }
      break;
    }
  }

  if (nextState !== currentState) {
    state.playerState = nextState;
    state.animFrameIndex = 0;
    state.animTime = 0;
    if (nextState === 'turn_stand_A' || nextState === 'turn_stand_B' || nextState === 'turn_crouch') {
      if (targetDirection === -1 || targetDirection === 1) {
        state.playerDirection = targetDirection;
      }
    }
  }
  // `isGrounded` is owned by the render loop's physics pass; the FSM
  // must not touch it.
  return sounds;
}

function setTimed(state: PlayerFsmState, name: PlayerStateName, fallback?: number) {
  const duration = STATE_DURATIONS[name] ?? fallback ?? 0;
  state.stateTimer = duration;
  state.animFrameIndex = 0;
  state.animTime = 0;
}

function resetAnim(state: PlayerFsmState) {
  state.animFrameIndex = 0;
  state.animTime = 0;
}
