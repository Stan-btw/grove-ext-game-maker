import { describe, expect, it } from 'vitest';
import {
  ALL_PLAYER_STATES,
  applyHeavyHit,
  defaultPlayerState,
  emptyKeys,
  isPlayerControllable,
  KNOCKBACK_STATES,
  stepPlayerFsm,
  type PlayerFsmInput,
  type PlayerFsmState,
  type PlayerKeys,
} from '../../src/renderer/src/features/regicide/playerFsm';
import { tuning } from '../../src/renderer/src/features/regicide/constants';

const DT = 1 / 60;

function baseInput(overrides: Partial<PlayerFsmInput> = {}): PlayerFsmInput {
  return {
    keys: emptyKeys(),
    grounded: true,
    isPlaying: true,
    targetDirection: 1,
    isMovingInput: false,
    isRunningInput: false,
    isCrouching: false,
    ...overrides,
  };
}

function withKey(state: PlayerFsmState, key: keyof PlayerKeys, value = true): PlayerFsmState {
  state.playerState = state.playerState;
  // We don't mutate keys here — the test passes a fresh keys object via input.
  void key;
  void value;
  return state;
}

describe('Regicide player FSM', () => {
  it('exposes the complete state catalogue', () => {
    expect(ALL_PLAYER_STATES.length).toBeGreaterThan(30);
    for (const expected of [
      'idle_stand_A',
      'idle_stand_B',
      'walk',
      'run',
      'turn_stand_A',
      'turn_stand_B',
      'jump',
      'Combination1',
      'dragon_punch_up',
      'blow_begin',
      'standup',
      'dash',
    ]) {
      expect(ALL_PLAYER_STATES).toContain(expected);
    }
  });

  it('starts in idle_stand_A on a fresh state', () => {
    const s = defaultPlayerState();
    expect(s.playerState).toBe('idle_stand_A');
    expect(s.health).toBeUndefined();
    expect(s.playerX).toBe(0);
    expect(s.playerY).toBe(1.0);
  });

  it('idle → attack starts the first combo step', () => {
    const state = defaultPlayerState();
    const keys = emptyKeys();
    keys.j = true;
    const cues = stepPlayerFsm(
      state,
      baseInput({ keys }),
      DT
    );
    expect(state.playerState).toBe('Combination1');
    expect(state.stateTimer).toBeCloseTo(0.36, 2);
    expect(cues).toContain('swing');
    expect(keys.j).toBe(false); // FSM consumes the key
  });

  it('chained attack in the last 180ms advances to the next combo step', () => {
    const state = defaultPlayerState();
    state.playerState = 'Combination1';
    state.stateTimer = tuning.COMBO_CHAIN_WINDOW - 0.01; // inside the queue window
    const keys = emptyKeys();
    keys.j = true;
    stepPlayerFsm(state, baseInput({ keys }), DT);
    // We are still mid-animation, so the state shouldn't change yet — the
    // queue is recorded, and the next step that drops the timer below zero
    // will advance to Combination2.
    expect(state.comboChainQueued).toBe(true);
    expect(state.playerState).toBe('Combination1');
    state.stateTimer = 0.001;
    stepPlayerFsm(state, baseInput({ keys: emptyKeys() }), DT);
    expect(state.playerState).toBe('Combination2');
    expect(state.comboChainQueued).toBe(false);
  });

  it('W + J on the ground triggers the dragon punch chain', () => {
    const state = defaultPlayerState();
    const keys = emptyKeys();
    keys.j = true;
    keys.w = true;
    const cues = stepPlayerFsm(state, baseInput({ keys, grounded: true }), DT);
    expect(state.playerState).toBe('dragon_punch_begin');
    expect(state.stateTimer).toBeCloseTo(0.15, 2);
    expect(cues).toContain('swing');
  });

  it('dragon_punch_begin → dragon_punch_up launches the player', () => {
    const state = defaultPlayerState();
    state.playerState = 'dragon_punch_begin';
    state.stateTimer = 0.0001;
    stepPlayerFsm(state, baseInput(), DT);
    expect(state.playerState).toBe('dragon_punch_up');
    expect(state.velocityY).toBe(tuning.DRAGON_PUNCH_LAUNCH);
    expect(state.isGrounded).toBe(false);
  });

  it('walking + attack starts the run_kick chain (no dragon punch mid-run)', () => {
    const state = defaultPlayerState();
    state.playerState = 'run';
    const keys = emptyKeys();
    keys.j = true;
    const cues = stepPlayerFsm(state, baseInput({ keys }), DT);
    expect(state.playerState).toBe('run_kick_begin');
    expect(cues).toContain('swing');
  });

  it('crouch → attack enters crouch_attack1', () => {
    const state = defaultPlayerState();
    state.playerState = 'crouch';
    const keys = emptyKeys();
    keys.j = true;
    const cues = stepPlayerFsm(state, baseInput({ keys, isCrouching: true }), DT);
    expect(state.playerState).toBe('crouch_attack1');
    expect(cues).toContain('swing');
  });

  it('jump from idle goes through the full jump chain', () => {
    const state = defaultPlayerState();
    const keys = emptyKeys();
    keys.w = true;
    stepPlayerFsm(state, baseInput({ keys, grounded: true }), DT);
    expect(state.playerState).toBe('jump_begin');
    state.stateTimer = 0.0001;
    stepPlayerFsm(state, baseInput({ keys: emptyKeys() }), DT);
    expect(state.playerState).toBe('jump_up');
    expect(state.velocityY).toBe(tuning.JUMP_VELOCITY);
  });

  it('damage states return to idle / crouch and grant invincibility frames', () => {
    const state = defaultPlayerState();
    state.playerState = 'damage_head';
    state.stateTimer = 0.0001;
    stepPlayerFsm(state, baseInput(), DT);
    expect(state.playerState).toBe('idle_stand_B');
    expect(state.idleStandBTimer).toBeCloseTo(2.0, 2);
    expect(state.damageFlashTimer).toBeGreaterThan(0);
  });

  it('the heavy knockback chain ends in idle with i-frames', () => {
    const state = defaultPlayerState();
    state.playerState = 'blow_begin';
    state.stateTimer = 0.0001;
    stepPlayerFsm(state, baseInput(), DT);
    expect(state.playerState).toBe('blow_air');
    // Without grounding, blow_air never resolves — the test just confirms the
    // transition. Land the player to advance the rest of the chain.
    state.stateTimer = 0.0001;
    stepPlayerFsm(state, baseInput({ grounded: true }), DT);
    expect(state.playerState).toBe('blow_landing');
    state.stateTimer = 0.0001;
    stepPlayerFsm(state, baseInput({ grounded: true }), DT);
    expect(state.playerState).toBe('blow_lying');
    state.stateTimer = 0.0001;
    stepPlayerFsm(state, baseInput({ grounded: true }), DT);
    expect(state.playerState).toBe('standup');
    state.stateTimer = 0.0001;
    stepPlayerFsm(state, baseInput({ grounded: true }), DT);
    expect(state.playerState).toBe('idle_stand_B');
    expect(state.idleStandBTimer).toBeCloseTo(2.0, 2);
    expect(state.damageFlashTimer).toBeGreaterThan(0);
  });

  it('applyHeavyHit forces the player into the knockback chain', () => {
    const state = defaultPlayerState();
    applyHeavyHit(state, 0, 0);
    expect(state.playerState).toBe('blow_begin');
    expect(state.stateTimer).toBeCloseTo(0.2, 2);
    expect(state.damageFlashTimer).toBeGreaterThan(0);
  });

  it('attack input is ignored during a knockback state', () => {
    const state = defaultPlayerState();
    state.playerState = 'blow_air';
    const keys = emptyKeys();
    keys.j = true;
    stepPlayerFsm(state, baseInput({ keys, grounded: false }), DT);
    // Should still be in blow_air, not transition to an attack.
    expect(state.playerState).toBe('blow_air');
    expect(keys.j).toBe(true);
  });

  it('dash expires back to idle and decrements the cooldown', () => {
    const state = defaultPlayerState();
    state.playerState = 'dash';
    state.stateTimer = 0.005;
    state.dashCooldown = 0.5;
    stepPlayerFsm(state, baseInput(), DT);
    expect(state.playerState).toBe('idle_stand_B');
    expect(state.idleStandBTimer).toBeCloseTo(2.0, 2);
    expect(state.dashCooldown).toBeLessThan(0.5);
  });

  it('guard_stand requires Shift and reverts when released', () => {
    const state = defaultPlayerState();
    state.playerState = 'guard_stand';
    const keys = emptyKeys();
    keys.Shift = true;
    stepPlayerFsm(state, baseInput({ keys }), DT);
    expect(state.playerState).toBe('guard_stand');
    keys.Shift = false;
    stepPlayerFsm(state, baseInput({ keys }), DT);
    expect(state.playerState).toBe('idle_stand_A');
  });

  it('lists every knockback state', () => {
    for (const s of [
      'blow_begin',
      'blow_air',
      'blow_landing',
      'blow_lying',
      'standup',
      'damage_head',
      'damage_body',
      'damage_crouch',
    ]) {
      expect(KNOCKBACK_STATES).toContain(s);
    }
  });

  it('isPlayerControllable returns false during knockback', () => {
    const state = defaultPlayerState();
    state.playerState = 'blow_air';
    expect(isPlayerControllable(state)).toBe(false);
    state.playerState = 'idle_stand_A';
    expect(isPlayerControllable(state)).toBe(true);
    // Silence unused import warnings from helper test scaffolding.
    void withKey;
  });

  it('horizontal input during a jump does not steal the state from the air-control layer', () => {
    // The game loop owns horizontal motion in jump states (air control). The
    // FSM must not transition out of a jump just because A or D is pressed.
    for (const jumpState of ['jump_begin', 'jump_up', 'jump', 'jump_down', 'jump_attack']) {
      const state = defaultPlayerState();
      state.playerState = jumpState as PlayerFsmState['playerState'];
      // jump_begin has a non-looping 80ms timer; jump_up auto-advances when
      // velocityY drops below 2.0. Pin both so the FSM doesn't auto-advance
      // the state during the assertion.
      if (jumpState === 'jump_begin') state.stateTimer = 0.5;
      if (jumpState === 'jump_up') state.velocityY = tuning.JUMP_VELOCITY;
      if (jumpState === 'jump_attack') state.stateTimer = 0.5;
      const keys = emptyKeys();
      keys.a = true;
      keys.d = true;
      stepPlayerFsm(
        state,
        baseInput({ keys, isMovingInput: true, targetDirection: -1, grounded: false }),
        DT
      );
      expect(state.playerState).toBe(jumpState);
    }
  });

  it('flips the turning direction immediately upon entering turn states', () => {
    const state = defaultPlayerState();
    state.playerState = 'idle_stand_A';
    state.playerDirection = 1;
    // Walk input left
    const keys = emptyKeys();
    keys.a = true;
    stepPlayerFsm(state, baseInput({ keys, isMovingInput: true, targetDirection: -1 }), DT);
    expect(state.playerState).toBe('turn_stand_A');
    expect(state.playerDirection).toBe(-1); // Flipped immediately!
  });

  it('falls off platforms and transitions to jump_down', () => {
    const state = defaultPlayerState();
    state.playerState = 'walk';
    state.isGrounded = true;
    stepPlayerFsm(state, baseInput({ grounded: false }), DT);
    expect(state.playerState).toBe('jump_down');
  });

  it('cancels landing animation immediately if crouch key is held', () => {
    const state = defaultPlayerState();
    state.playerState = 'landing';
    state.stateTimer = 0.1;
    const keys = emptyKeys();
    keys.s = true;
    stepPlayerFsm(state, baseInput({ keys, isCrouching: true }), DT);
    expect(state.playerState).toBe('crouch');
  });

  it('re-routes run break to idle_stand_B and sets timer', () => {
    const state = defaultPlayerState();
    state.playerState = 'break';
    state.stateTimer = 0.0001;
    stepPlayerFsm(state, baseInput(), DT);
    expect(state.playerState).toBe('idle_stand_B');
    expect(state.idleStandBTimer).toBeCloseTo(2.0, 2);
  });

  it('maintains run state when isRunningInput is true but keys.Shift is false (double-tap run)', () => {
    const state = defaultPlayerState();
    state.playerState = 'run';
    state.isDoubleTapRunning = true;
    const keys = emptyKeys();
    keys.a = true;
    stepPlayerFsm(state, baseInput({ keys, isMovingInput: true, isRunningInput: true }), DT);
    expect(state.playerState).toBe('run');

    // If isRunningInput becomes false, it drops to walk
    stepPlayerFsm(state, baseInput({ keys, isMovingInput: true, isRunningInput: false }), DT);
    expect(state.playerState).toBe('walk');
  });

  it('allows late jump within coyote time window when falling', () => {
    const state = defaultPlayerState();
    state.playerState = 'jump_down';
    state.coyoteTimer = 0.1; // Coyote time window is still active
    const keys = emptyKeys();
    keys.w = true;

    stepPlayerFsm(state, baseInput({ keys, grounded: false }), DT);
    expect(state.playerState).toBe('jump_begin');
    expect(state.coyoteTimer).toBe(0); // coyote time consumed
  });

  it('caps velocityY when jump key is released early during jump_up (variable jump height)', () => {
    const state = defaultPlayerState();
    state.playerState = 'jump_up';
    state.velocityY = tuning.JUMP_VELOCITY; // 13.0
    const keys = emptyKeys();
    keys.w = false; // key released

    stepPlayerFsm(state, baseInput({ keys, grounded: false }), DT);
    expect(state.playerState).toBe('jump_up');
    expect(state.velocityY).toBe(4.0); // capped velocity
  });
});
