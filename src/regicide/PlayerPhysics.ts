/**
 * PlayerPhysics — gravity, ground detection, platform collision,
 * world bounds. Reads the player's FSM state, applies velocity,
 * writes back to the entity's transform.
 *
 * The full regicide game has very specific per-state movement
 * (dash, dragon punch, run kick, etc.) — this is a baseline
 * implementation that handles gravity, walking, and platforms.
 * The full per-state movement will be ported incrementally.
 */
import { Component } from '../engine';
import { tuning } from './constants';
import type { PlayerFsmState } from './playerFsm';

const GROUND_TOL = 0.05;

export interface Platform {
  x: number;
  y: number;
  width: number;
  height: number;
}

export class PlayerPhysics extends Component {
  state: PlayerFsmState | null = null;
  platforms: Platform[] = [];
  velocityY = 0;

  /**
   * True if the player is at ground level (no platforms considered).
   * Used by the FSM to decide whether jumps and landings are allowed.
   */
  isAtGround(): boolean {
    if (!this.entity) return false;
    return Math.abs(this.entity.transform.y - tuning.GROUND_LEVEL) < GROUND_TOL;
  }

  /** True if the player is standing on a platform. */
  isOnPlatform(p: Platform): boolean {
    if (!this.entity) return false;
    const top = p.y + p.height;
    return (
      Math.abs(this.entity.transform.y - top) < GROUND_TOL &&
      this.entity.transform.x >= p.x &&
      this.entity.transform.x <= p.x + p.width
    );
  }

  /** True if the player is on the ground OR a platform. */
  isGrounded(): boolean {
    if (!this.entity) return false;
    if (this.isAtGround()) return true;
    for (const p of this.platforms) {
      if (this.isOnPlatform(p)) return true;
    }
    return false;
  }

  onUpdate(dt: number): void {
    if (!this.entity || !this.state) return;
    const t = this.entity.transform;

    // ── Apply gravity ─────────────────────────────────────────────
    this.velocityY -= tuning.GRAVITY * dt;

    // ── Remember the pre-step Y for swept collision ──────────────
    const prevY = t.y;

    // ── Apply vertical velocity ───────────────────────────────────
    t.y += this.velocityY * dt;

    // ── World-bound clamp on Y (don't fall off the bottom) ───────
    if (t.y < tuning.GROUND_LEVEL) {
      t.y = tuning.GROUND_LEVEL;
      this.velocityY = 0;
    }

    // ── Platform collision (swept: did we cross a platform top this tick?) ──
    if (this.velocityY <= 0) {
      for (const p of this.platforms) {
        const top = p.y + p.height;
        const wasAbove = prevY >= top - GROUND_TOL;
        const isAtOrBelow = t.y <= top + GROUND_TOL;
        const inXRange = t.x >= p.x && t.x <= p.x + p.width;
        if (wasAbove && isAtOrBelow && inXRange) {
          t.y = top;
          this.velocityY = 0;
          break;
        }
      }
    }

    // ── Update FSM's grounded state ──────────────────────────────
    const grounded = this.isGrounded();
    this.state.isGrounded = grounded;
    this.state.isGrounded = grounded;
  }
}
