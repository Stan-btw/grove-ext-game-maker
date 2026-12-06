/**
 * UndoStack — a journal of Commands that have been applied to a
 * scene. Pure data, no React. Owned by `EditorApp`; UI subscribes
 * via `subscribe` so the Undo/Redo buttons and shortcut state
 * stay in sync.
 *
 * A Command is a pair of `do`/`undo` functions plus a stable
 * `id` (used for coalescing) and a `label` (for the menus and
 * the status bar). The Command does *not* know about React or
 * the EditorScene; the editor wraps every mutation in a
 * Command so the agent tool surface and the human end up
 * sharing one history.
 *
 * Coalescing: when the user types into a number field, dozens
 * of `setTransform` commands fire. A command whose `id` is
 * `'transform:ent-7:x'` can declare `coalesceWith` to merge
 * the new value into the previous command instead of pushing
 * a fresh entry — one undo undoes the whole typing burst.
 */
export interface Command {
  /** Stable identifier; the same logical edit produces the same id. */
  id: string;
  /** Human-readable label, e.g. "Set Transform", "Add Entity". */
  label: string;
  /** Apply the change. Called once on push, again on redo. */
  do(): void;
  /** Reverse the change. Called once on undo. */
  undo(): void;
  /**
   * Optional. If a freshly-pushed command has the same id as the
   * top of the stack, return a merged command (typically: keep
   * the older one's undo, but use the new value's do). Returning
   * `null` means "don't merge, just push".
   */
  coalesceWith?(next: Command): Command | null;
}

export type CommandListener = (stack: UndoStack) => void;

export class UndoStack {
  private _undo: Command[] = [];
  private _redo: Command[] = [];
  private _listeners = new Set<CommandListener>();
  /** Optional hard cap to bound memory; defaults to 200. */
  readonly limit: number;

  constructor(limit: number = 200) {
    this.limit = limit;
  }

  get canUndo(): boolean { return this._undo.length > 0; }
  get canRedo(): boolean { return this._redo.length > 0; }

  /** Label of the command that `undo` would reverse, or null. */
  get undoLabel(): string | null {
    return this._undo[this._undo.length - 1]?.label ?? null;
  }
  /** Label of the command that `redo` would re-apply, or null. */
  get redoLabel(): string | null {
    return this._redo[this._redo.length - 1]?.label ?? null;
  }

  /**
   * Apply `cmd` and push it onto the undo stack. If the top of
   * the stack has the same id and supports `coalesceWith`, the
   * two are merged instead. The redo stack is always cleared.
   */
  push(cmd: Command): void {
    const top = this._undo[this._undo.length - 1];
    if (top && top.id === cmd.id && top.coalesceWith) {
      const merged = top.coalesceWith(cmd);
      if (merged) {
        // Apply the new value (the merge keeps the old `before`
        // and the new `after`). The merged command's `do` is
        // observably equivalent to `cmd.do`, so calling it is
        // the right thing — but we call `cmd.do` directly so any
        // side-effects land in the same call frame as the user
        // action.
        cmd.do();
        this._undo[this._undo.length - 1] = merged;
        this._redo.length = 0;
        this._emit();
        return;
      }
    }
    cmd.do();
    this._undo.push(cmd);
    if (this._undo.length > this.limit) this._undo.shift();
    this._redo.length = 0;
    this._emit();
  }

  /** Run the top command's `undo` and move it to the redo stack. */
  undo(): boolean {
    const cmd = this._undo.pop();
    if (!cmd) return false;
    cmd.undo();
    this._redo.push(cmd);
    this._emit();
    return true;
  }

  /** Re-apply the top redo command. */
  redo(): boolean {
    const cmd = this._redo.pop();
    if (!cmd) return false;
    cmd.do();
    this._undo.push(cmd);
    this._emit();
    return true;
  }

  /** Drop the entire history. The scene is unchanged. */
  clear(): void {
    this._undo.length = 0;
    this._redo.length = 0;
    this._emit();
  }

  subscribe(fn: CommandListener): () => void {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  private _emit(): void {
    for (const fn of this._listeners) fn(this);
  }
}
