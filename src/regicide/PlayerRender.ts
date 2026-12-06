/**
 * PlayerRender — selects the right sprite sheet for the player's
 * current FSM state and animates the UV offset.
 *
 * The engine is pure data; the host owns the THREE.Texture. The
 * component holds a reference to a host-provided SpriteSheetMap
 * (one THREE.Texture per FSM state) and applies the right one to
 * the entity's three.js sprite.
 *
 * Owned by: `RegicideScene`. Lives on the player entity.
 */
import { Component } from '../engine';
import * as THREE from 'three';
import type { SpriteSheetData } from './spriteSheet';
import type { PlayerFsmState } from './playerFsm';
import { setSpriteFrame } from './spriteSheet';

export type SpriteSheetMap = Record<string, SpriteSheetData>;

export const IDLE_SHEET_NAME = 'idle_stand_A';

/**
 * Map every FSM state name to a sprite-sheet key. State names that
 * share an animation use the same sheet (e.g. magic_begin/loop/end
 * all share `magicLoop`).
 */
export function sheetKeyForState(stateName: string): string {
  switch (stateName) {
    case 'idle_stand_A': return 'idle';
    case 'idle_stand_B': return 'idleB';
    case 'turn_stand_A': return 'turnStandA';
    case 'turn_stand_B': return 'turnStandB';
    case 'walk': return 'walk';
    case 'run': return 'run';
    case 'idle_to_crouch': return 'idleToCrouch';
    case 'crouch': return 'crouch';
    case 'crouch_to_idle': return 'crouchToIdle';
    case 'turn_crouch': return 'turnCrouch';
    case 'break': return 'break_';
    case 'jump_begin': return 'jumpBegin';
    case 'jump_up': return 'jumpUp';
    case 'jump': return 'jump';
    case 'jump_down': return 'jumpDown';
    case 'landing': return 'landing';
    case 'dragon_punch_begin': return 'risingBegin';
    case 'dragon_punch_up': return 'risingAttack';
    case 'dragon_punch_end': return 'risingEnd';
    case 'Combination1': return 'combo1';
    case 'Combination2': return 'combo2';
    case 'Combination3': return 'combo3';
    case 'Combination4': return 'combo4';
    case 'Knee': return 'knee';
    case 'crouch_attack1': return 'crouchAttack1';
    case 'crouch_attack2': return 'crouchAttack2';
    case 'run_kick_begin': return 'runKickBegin';
    case 'run_kick': return 'runKick';
    case 'run_kick_end': return 'runKickEnd';
    case 'jump_attack': return 'jumpAttack';
    case 'guard_stand': return 'guardStand';
    case 'guard_crouch': return 'guardCrouch';
    case 'dash': return 'shieldDashBegin';
    case 'circle_slash_begin':
    case 'circle_slash':
    case 'circle_slash_end':
      return 'circleSlash';
    case 'magic_begin': return 'magicBegin';
    case 'magic_loop': return 'magicLoop';
    case 'magic_end': return 'magicEnd';
    case 'std_magic_begin': return 'stdMagicBegin';
    case 'std_magic': return 'stdMagic';
    case 'jump_magic': return 'jumpMagic';
    case 'charm_magic_begin': return 'charmMagicBegin';
    case 'charm_magic_loop': return 'charmMagicLoop';
    case 'charm_magic_end': return 'charmMagicEnd';
    case 'enchant_begin':
    case 'enchant_loop':
    case 'enchant_end':
      return 'enchant';
    case 'ultimate_begin':
    case 'ultimate':
      return 'ultimate';
    case 'damage_head': return 'damageHead';
    case 'damage_body': return 'damageBody';
    case 'damage_crouch': return 'damageCrouch';
    case 'blow_begin': return 'blowBegin';
    case 'blow_air': return 'blowAir';
    case 'blow_landing': return 'blowLanding';
    case 'blow_lying': return 'blowLying';
    case 'standup': return 'standup';
    default: return 'idle';
  }
}

/** Per-state frame delays (ms between sprite frames). */
const FRAME_DELAYS: Record<string, number> = {
  walk: 90,
  run: 70,
  jump_up: 80,
  jump: 80,
  jump_down: 80,
};

const DEFAULT_FRAME_DELAY = 100;

export class PlayerRender extends Component {
  /** The player's FSM state. The host keeps a reference; we read it. */
  state: PlayerFsmState | null = null;
  /** The host-provided sprite-sheet map. */
  sheets: SpriteSheetMap = {} as SpriteSheetMap;
  /** The host-provided three.js sprite we drive. */
  sprite: THREE.Sprite | null = null;
  /** Mirrors the FSM's animTime. Reset on state change. */
  private animTimeMs = 0;
  private animFrame = 0;
  private currentSheetKey: string | null = null;

  onUpdate(dt: number): void {
    if (!this.state || !this.sprite) return;
    this.animTimeMs += dt * 1000;

    const newKey = sheetKeyForState(this.state.playerState);
    if (newKey !== this.currentSheetKey) {
      this.currentSheetKey = newKey;
      this.animFrame = 0;
      this.animTimeMs = 0;
    }

    const frameDelay = FRAME_DELAYS[this.state.playerState] ?? DEFAULT_FRAME_DELAY;
    if (this.animTimeMs > frameDelay) {
      this.animFrame++;
      this.animTimeMs -= frameDelay;
    }

    const sheet = this.sheets[newKey];
    if (sheet) {
      setSpriteFrame(this.sprite.material as unknown as THREE.MeshBasicMaterial, sheet, this.animFrame);
    }
  }
}
