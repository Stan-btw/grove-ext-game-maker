/**
 * Static configuration for the Regicide arcade.
 *
 * All balance / tuning values live in a single `tuning` object so the
 * FSM and render loop stay readable and every value is tweakable from
 * a single place (including live via lil-gui).
 */

export interface Platform {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const PLATFORMS: Platform[] = [
  { x: -14, y: 2.2, width: 6, height: 0.5 },
  { x: -7, y: 4.5, width: 5, height: 0.5 },
  { x: 0, y: 2.5, width: 6, height: 0.5 },
  { x: 7, y: 4.8, width: 5, height: 0.5 },
  { x: 14, y: 3.0, width: 6, height: 0.5 },
];

/**
 * Mutable tuning values. Bound to lil-gui for live debug tweaks;
 * mutations apply immediately — no `applyDebugSettings()` needed.
 */
export const tuning = {
  GRAVITY: 36.0,
  GROUND_LEVEL: -0.8,
  PLAYER_HEIGHT: 1.0,
  WORLD_BOUND_X: 23.5,
  INVINCIBILITY_FRAMES: 14,
  get INVINCIBILITY_SECONDS() { return this.INVINCIBILITY_FRAMES / 60; },
  DRAGON_PUNCH_LAUNCH: 11.5,
  JUMP_VELOCITY: 13.0,
  DASH_DURATION: 0.3,
  DASH_COOLDOWN: 0.6,
  DASH_VELOCITY: 16.0,
  AIR_CONTROL_SPEED: 4.0,
  COMBO_CHAIN_WINDOW: 0.18,
  SKELETON_MAX_ALIVE: 4,
  SKELETON_WALK_SPEED: 3.5,
  SKELETON_SPAWN_MIN: 3.5,
  SKELETON_SPAWN_MAX: 6.0,
  SKELETON_ATTACK_RANGE: 1.3,
  SKELETON_TRIGGER_RANGE: 1.3,
  SKELETON_ATTACK_DURATION: 0.45,
  SKELETON_DAMAGE_DURATION: 0.4,
  SKELETON_HITBOX_RANGE: 1.8,
  SKELETON_HITBOX_Y: 1.5,
  BAT_MAX_ALIVE: 8,
  BAT_WALK_SPEED: 3.0,
  BAT_TRIGGER_RANGE: 2.5,
  BAT_ATTACK_DURATION: 0.4,
  BAT_HURT_DURATION: 0.3,
  BAT_BASE_HEALTH: 1,
  SLIME_MAX_ALIVE: 6,
  SLIME_WALK_SPEED: 0.5,
  SLIME_TRIGGER_RANGE: 1.2,
  SLIME_ATTACK_DURATION: 0.5,
  SLIME_HURT_DURATION: 0.3,
  SLIME_BASE_HEALTH: 2,
  ENEMY_HEALTH_SCALE: 0.15,
  ENEMY_SPEED_SCALE: 0.05,
  ENEMY_DAMAGE_SCALE: 0.1,
  SCORE_PER_KILL: 10,
  RUNES_PER_KILL_BAT: 50,
  RUNES_PER_KILL_SLIME: 120,
  RUNES_PER_KILL_SKELETON: 280,
  SCORE_PER_COIN: 50,
  MAX_HEALTH: 5,
  MAX_MANA: 100,
};

export const COMBO_DURATIONS = {
  Combination1: 0.36,
  Combination2: 0.36,
  Combination3: 0.42,
  Combination4: 0.66,
} as const;

/** Map an FSM state to the wall-clock duration of its non-looping playback. */
export const STATE_DURATIONS: Record<string, number> = {
  idle_to_crouch: 0.1,
  crouch_to_idle: 0.1,
  turn_stand_A: 0.1,
  turn_stand_B: 0.1,
  turn_crouch: 0.1,
  jump_begin: 0.08,
  landing: 0.14,
  break: 0.2,
  run_kick_begin: 0.12,
  run_kick: 0.12,
  run_kick_end: 0.3,
  jump_attack: 0.38,
  crouch_attack1: 0.36,
  crouch_attack2: 0.54,
  dragon_punch_begin: 0.15,
  dragon_punch_end: 0.18,
  blow_begin: 0.2,
  blow_landing: 0.2,
  blow_lying: 0.25,
  standup: 0.3,
  circle_slash_begin: 0.1,
  circle_slash: 0.3,
  circle_slash_end: 0.15,
  magic_begin: 0.15,
  magic_loop: 0.6,
  magic_end: 0.15,
  std_magic_begin: 0.15,
  std_magic: 0.25,
  jump_magic: 0.35,
  charm_magic_begin: 0.2,
  charm_magic_loop: 0.4,
  charm_magic_end: 0.2,
  enchant_begin: 0.2,
  enchant_loop: 0.4,
  enchant_end: 0.15,
  ultimate_begin: 0.2,
  ultimate: 0.6,
};
