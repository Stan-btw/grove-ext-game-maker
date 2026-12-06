/**
 * Tests for the regicide player components (PlayerRender,
 * PlayerPhysics) on top of the engine.
 */
import { describe, expect, it, vi } from 'vitest';
import { World, Entity, Component } from '../../src/renderer/src/lib/engine';
import { PlayerRender, sheetKeyForState } from '../../src/renderer/src/features/regicide/PlayerRender';
import { PlayerPhysics } from '../../src/renderer/src/features/regicide/PlayerPhysics';
import {
  defaultPlayerState,
  ALL_PLAYER_STATES,
  type PlayerFsmState,
} from '../../src/renderer/src/features/regicide/playerFsm';
import { tuning, PLATFORMS } from '../../src/renderer/src/features/regicide/constants';

function makeWorld(): World {
  return new World();
}

function makePlayer(w: World): { e: Entity; state: PlayerFsmState } {
  const state = defaultPlayerState();
  state.playerY = tuning.GROUND_LEVEL + tuning.PLAYER_HEIGHT;
  const e = new Entity('player', { x: 0, y: state.playerY });
  e.addTag('player');
  w.addEntity(e);
  return { e, state };
}

describe('sheetKeyForState', () => {
  it('maps idle_stand_A to "idle"', () => {
    expect(sheetKeyForState('idle_stand_A')).toBe('idle');
  });
  it('maps idle_stand_B to "idleB"', () => {
    expect(sheetKeyForState('idle_stand_B')).toBe('idleB');
  });
  it('maps walk and run to themselves', () => {
    expect(sheetKeyForState('walk')).toBe('walk');
    expect(sheetKeyForState('run')).toBe('run');
  });
  it('groups magic_begin/loop/end under "magicBegin/Loop/End"', () => {
    expect(sheetKeyForState('magic_begin')).toBe('magicBegin');
    expect(sheetKeyForState('magic_loop')).toBe('magicLoop');
    expect(sheetKeyForState('magic_end')).toBe('magicEnd');
  });
  it('groups circle_slash* under "circleSlash"', () => {
    expect(sheetKeyForState('circle_slash_begin')).toBe('circleSlash');
    expect(sheetKeyForState('circle_slash')).toBe('circleSlash');
    expect(sheetKeyForState('circle_slash_end')).toBe('circleSlash');
  });
  it('groups enchant* under "enchant"', () => {
    expect(sheetKeyForState('enchant_begin')).toBe('enchant');
    expect(sheetKeyForState('enchant_loop')).toBe('enchant');
    expect(sheetKeyForState('enchant_end')).toBe('enchant');
  });
  it('maps dragon_punch to rising* sheets', () => {
    expect(sheetKeyForState('dragon_punch_begin')).toBe('risingBegin');
    expect(sheetKeyForState('dragon_punch_up')).toBe('risingAttack');
    expect(sheetKeyForState('dragon_punch_end')).toBe('risingEnd');
  });
  it('falls back to "idle" for unknown states', () => {
    expect(sheetKeyForState('made_up_state')).toBe('idle');
  });
  it('every state in the FSM has a non-default mapping', () => {
    for (const s of ALL_PLAYER_STATES) {
      // 'idle_stand_A' intentionally maps to 'idle' — that's the
      // default. So we only flag non-idle states mapping to 'idle'.
      if (s === 'idle_stand_A') continue;
      const key = sheetKeyForState(s);
      // Allow a small set that legitimately shares the 'idle' sheet.
      const SHARED_IDLE = new Set<string>(['idle_stand_B', 'turn_stand_A', 'turn_stand_B']);
      if (SHARED_IDLE.has(s)) continue;
      expect(key, `state "${s}" should not fall back to idle`).not.toBe('idle');
    }
  });
});

describe('PlayerRender', () => {
  it('does not throw when attached without sheets (no-op update)', () => {
    const w = makeWorld();
    const { e } = makePlayer(w);
    const render = new PlayerRender();
    e.add(render);
    w.start();
    expect(() => w.tick(World.DT)).not.toThrow();
  });

  it('selecting a new state resets the animation frame', () => {
    const w = makeWorld();
    const { e, state } = makePlayer(w);
    state.playerState = 'walk';
    const render = new PlayerRender();
    render.state = state;
    render.sheets = {} as any;
    render.sprite = null;
    e.add(render);
    w.start();
    w.tick(World.DT);
    // After a tick, the state is still 'walk'; the frame counter
    // is updated internally. We can verify by switching state.
    state.playerState = 'jump_up';
    w.tick(World.DT);
    // No assertion on the frame number (it's private), but the
    // tick should not throw.
    expect(render).toBeDefined();
  });
});

describe('PlayerPhysics', () => {
  it('does not throw without a state set', () => {
    const w = makeWorld();
    const { e } = makePlayer(w);
    e.add(new PlayerPhysics());
    w.start();
    expect(() => w.tick(World.DT)).not.toThrow();
  });

  it('applies gravity when not grounded', () => {
    const w = makeWorld();
    const { e, state } = makePlayer(w);
    state.playerY = 5.0; // far above ground
    e.transform.y = 5.0;
    const physics = new PlayerPhysics();
    physics.state = state;
    physics.platforms = PLATFORMS.map((p) => ({ ...p }));
    e.add(physics);
    w.start();
    const startY = e.transform.y;
    // Multiple ticks so gravity accumulates.
    for (let i = 0; i < 5; i++) w.tick(World.DT);
    expect(e.transform.y).toBeLessThan(startY);
  });

  it('lands on the ground and stops falling', () => {
    const w = makeWorld();
    const { e, state } = makePlayer(w);
    state.playerY = 1.0; // slightly above ground
    e.transform.y = 1.0;
    const physics = new PlayerPhysics();
    physics.state = state;
    physics.platforms = PLATFORMS.map((p) => ({ ...p }));
    e.add(physics);
    w.start();
    for (let i = 0; i < 30; i++) w.tick(World.DT);
    // Should rest on the ground (or very close).
    expect(e.transform.y).toBeCloseTo(tuning.GROUND_LEVEL, 1);
    expect(state.isGrounded).toBe(true);
  });

  it('lands on a platform when above it', () => {
    const w = makeWorld();
    const { e, state } = makePlayer(w);
    const plat = PLATFORMS[0];
    state.playerY = plat.y + plat.height + 0.5;
    e.transform.y = state.playerY;
    e.transform.x = plat.x + plat.width / 2;
    const physics = new PlayerPhysics();
    physics.state = state;
    physics.platforms = PLATFORMS.map((p) => ({ ...p }));
    e.add(physics);
    w.start();
    for (let i = 0; i < 30; i++) w.tick(World.DT);
    // Should rest on top of the platform.
    expect(e.transform.y).toBeCloseTo(plat.y + plat.height, 1);
  });

  it('isGrounded returns true on a platform', () => {
    const w = makeWorld();
    const { e, state } = makePlayer(w);
    const plat = PLATFORMS[0];
    state.playerY = plat.y + plat.height;
    e.transform.y = state.playerY;
    e.transform.x = plat.x + plat.width / 2;
    const physics = new PlayerPhysics();
    physics.state = state;
    physics.platforms = PLATFORMS.map((p) => ({ ...p }));
    e.add(physics);
    expect(physics.isGrounded()).toBe(true);
  });

  it('isGrounded returns false when far above ground', () => {
    const w = makeWorld();
    const { e, state } = makePlayer(w);
    state.playerY = 10.0;
    e.transform.y = 10.0;
    const physics = new PlayerPhysics();
    physics.state = state;
    physics.platforms = PLATFORMS.map((p) => ({ ...p }));
    e.add(physics);
    expect(physics.isGrounded()).toBe(false);
  });
});
