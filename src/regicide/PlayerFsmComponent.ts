import { Component } from '../engine';
import {
  stepPlayerFsm,
  emptyKeys,
  type PlayerFsmState,
  type PlayerKeys,
  type SoundCue,
  type Direction,
} from './playerFsm';

export class PlayerFsmComponent extends Component {
  state: PlayerFsmState;
  keys: PlayerKeys = emptyKeys();
  grounded = false;
  isPlaying = false;
  targetDirection: Direction = 1;
  lastCues: SoundCue[] = [];

  constructor(state: PlayerFsmState) {
    super();
    this.state = state;
  }

  onUpdate(dt: number) {
    const isCrouching = !!(this.keys.s || this.keys.ArrowDown);
    const isMovingInput = !!(this.keys.a || this.keys.d || this.keys.ArrowLeft || this.keys.ArrowRight);
    const isRunningInput = isMovingInput && (!!this.keys.Shift || this.state.isDoubleTapRunning);

    this.lastCues = stepPlayerFsm(this.state, {
      keys: this.keys,
      grounded: this.grounded,
      isPlaying: this.isPlaying,
      targetDirection: this.targetDirection,
      isMovingInput,
      isRunningInput,
      isCrouching,
    }, dt);
  }
}
