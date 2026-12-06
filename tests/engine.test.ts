/**
 * Engine tests — focused on the deterministic data layer. The render
 * integration (THREE.js sprite creation, scene graph wiring) is
 * covered by the demo scene in M3a.6 and the ports in M3b/c.
 *
 * Coverage:
 *   - Transform: setters, translate, copyFrom
 *   - Entity: add/remove components, tag management, destroy cleanup
 *   - Tilemap: inBounds, get/set, fillRect, findAll, raw buffer
 *   - SpriteSheet: frame slicing, fps timing, loop vs. one-shot
 *   - World: entity registry, byTag/byComponent, fixed-step tick,
 *     event bus (sync, re-entrant, removed-handler)
 *   - Camera: frame-rate independent lerp, follow target swap
 *   - InputManager: axis vector, binding remap, isDown
 */

import { describe, expect, it, vi } from 'vitest';
import {
  AssetCache,
  Camera,
  Component,
  Entity,
  InputManager,
  KeyboardMovement,
  Sprite,
  SpriteAnimation,
  SpriteSheet,
  Tilemap,
  Transform,
  World,
} from '../../src/renderer/src/lib/engine';

describe('Transform', () => {
  it('defaults to identity', () => {
    const t = new Transform();
    expect(t.x).toBe(0);
    expect(t.y).toBe(0);
    expect(t.scaleX).toBe(1);
    expect(t.scaleY).toBe(1);
    expect(t.rotation).toBe(0);
    expect(t.zIndex).toBe(0);
  });

  it('set applies only the fields that are provided', () => {
    const t = new Transform({ x: 1, y: 2 });
    t.set({ x: 10, scaleX: 2 });
    expect(t.x).toBe(10);
    expect(t.y).toBe(2);
    expect(t.scaleX).toBe(2);
    expect(t.scaleY).toBe(1);
  });

  it('translate adds and returns the transform for chaining', () => {
    const t = new Transform();
    expect(t.translate(3, 4).x).toBe(3);
    expect(t.translate(2, 1).y).toBe(5);
  });

  it('copyFrom copies all fields', () => {
    const a = new Transform({ x: 1, y: 2, scaleX: 3, scaleY: 4, rotation: 0.5, zIndex: 7 });
    const b = new Transform();
    b.copyFrom(a);
    expect(b.x).toBe(1);
    expect(b.scaleX).toBe(3);
    expect(b.rotation).toBe(0.5);
    expect(b.zIndex).toBe(7);
  });
});

describe('Entity', () => {
  it('add attaches the component, sets entity, and fires onAttach', () => {
    const e = new Entity('e1');
    const c = new (class extends Component {
      attached = false;
      onAttach() { this.attached = true; }
    })();
    e.add(c);
    expect(c.entity).toBe(e);
    expect(c.attached).toBe(true);
    expect(e.components).toContain(c);
  });

  it('remove detaches and clears the back-reference', () => {
    const e = new Entity('e1');
    const c = new (class extends Component {
      detached = false;
      onDetach() { this.detached = true; }
    })();
    e.add(c);
    expect(e.remove(c)).toBe(true);
    expect(c.entity).toBeNull();
    expect(c.detached).toBe(true);
    expect(e.remove(c)).toBe(false);
  });

  it('get returns the first component of the given class', () => {
    const e = new Entity('e1');
    const a = new Sprite({ texture: 'a.png', width: 1, height: 1 });
    const b = new KeyboardMovement({ speed: 50 });
    e.add(a).add(b);
    expect(e.get(Sprite)).toBe(a);
    expect(e.get(KeyboardMovement)).toBe(b);
  });

  it('destroy removes from the world and detaches every component', () => {
    const w = new World();
    const e = new Entity('e1');
    w.addEntity(e);
    const c = new (class extends Component {
      detached = false;
      onDetach() { this.detached = true; }
    })();
    e.add(c);
    e.destroy();
    expect(c.detached).toBe(true);
    expect(w.entities).not.toContain(e);
  });

  it('tags add and remove', () => {
    const e = new Entity('e1');
    e.addTag('player');
    expect(e.hasTag('player')).toBe(true);
    e.removeTag('player');
    expect(e.hasTag('player')).toBe(false);
  });

  it('addChild sets parent, child has no world yet', () => {
    const parent = new Entity('parent');
    const child = new Entity('child');
    parent.addChild(child);
    expect(child.parent).toBe(parent);
    expect(parent.children).toContain(child);
    expect(child.world).toBeNull();
  });

  it('addChild refuses entities that already have a parent', () => {
    const a = new Entity('a');
    const b = new Entity('b');
    const c = new Entity('c');
    a.addChild(b);
    expect(() => a.addChild(b)).toThrow(); // b already has parent a
    expect(() => b.addChild(c)).not.toThrow();
  });

  it('World.addEntity refuses children (use addChild instead)', () => {
    const w = new World();
    const a = new Entity('a');
    const b = new Entity('b');
    a.addChild(b);
    expect(() => w.addEntity(b)).toThrow();
  });

  it('Adding a root to a world registers all descendants', () => {
    const w = new World();
    const root = new Entity('root');
    const child = new Entity('child');
    const grand = new Entity('grand');
    root.addChild(child);
    child.addChild(grand);
    w.addEntity(root);
    expect(w.entities).toContain(root);
    expect(w.entities).toContain(child);
    expect(w.entities).toContain(grand);
    expect(w.byId(root.id)).toBe(root);
    expect(w.byId(child.id)).toBe(child);
    expect(w.byId(grand.id)).toBe(grand);
  });

  it('destroy propagates to children, detaches everything', () => {
    const w = new World();
    const root = new Entity('root');
    const child = new Entity('child');
    const grand = new Entity('grand');
    root.addChild(child);
    child.addChild(grand);

    let rootDetached = 0, childDetached = 0, grandDetached = 0;
    root.add(new (class extends Component {
      onDetach() { rootDetached++; }
    })());
    child.add(new (class extends Component {
      onDetach() { childDetached++; }
    })());
    grand.add(new (class extends Component {
      onDetach() { grandDetached++; }
    })());
    w.addEntity(root);

    root.destroy();
    expect(root.destroyed).toBe(true);
    expect(child.destroyed).toBe(true);
    expect(grand.destroyed).toBe(true);
    expect(w.entities).not.toContain(root);
    expect(w.entities).not.toContain(child);
    expect(w.entities).not.toContain(grand);
    // Detach fires exactly once per component.
    expect(rootDetached).toBe(1);
    expect(childDetached).toBe(1);
    expect(grandDetached).toBe(1);
  });

  it('removeChild detaches a child from the world and its parent', () => {
    const w = new World();
    const root = new Entity('root');
    const child = new Entity('child');
    root.addChild(child);
    w.addEntity(root);
    expect(w.entities).toContain(child);
    expect(root.removeChild(child)).toBe(true);
    expect(child.parent).toBeNull();
    expect(root.children).not.toContain(child);
    expect(w.entities).not.toContain(child);
    expect(w.byId(child.id)).toBeUndefined();
  });

  it('addChild to a parent already in a world registers the child', () => {
    const w = new World();
    const root = new Entity('root');
    w.addEntity(root);
    const child = new Entity('child');
    root.addChild(child);
    expect(child.world).toBe(w);
    expect(w.entities).toContain(child);
  });
});

describe('Entity world transform composition', () => {
  it('a root has worldX/Y equal to its local transform', () => {
    const e = new Entity('e', { x: 5, y: 7 });
    e._updateWorldTransform();
    expect(e.worldX).toBe(5);
    expect(e.worldY).toBe(7);
  });

  it('child world transform composes with parent (translation only)', () => {
    const parent = new Entity('p', { x: 10, y: 0 });
    const child = new Entity('c', { x: 2, y: 3 });
    parent.addChild(child);
    parent._updateWorldTransform();
    expect(child.worldX).toBe(12);
    expect(child.worldY).toBe(3);
  });

  it('child world transform composes with parent scale', () => {
    const parent = new Entity('p', { x: 10, y: 0, scaleX: 2, scaleY: 3 });
    const child = new Entity('c', { x: 4, y: 5 });
    parent.addChild(child);
    parent._updateWorldTransform();
    // Local offset is scaled by parent scale, then translated.
    expect(child.worldX).toBe(10 + 4 * 2);
    expect(child.worldY).toBe(0 + 5 * 3);
  });

  it('child world transform composes multiplicatively for scale', () => {
    const parent = new Entity('p', { scaleX: 2, scaleY: 2 });
    const child = new Entity('c', { scaleX: 0.5, scaleY: 3 });
    parent.addChild(child);
    parent._updateWorldTransform();
    expect(child.worldScaleX).toBe(1);
    expect(child.worldScaleY).toBe(6);
  });

  it('rotation composes additively through the tree', () => {
    const a = new Entity('a', { rotation: 0.5 });
    const b = new Entity('b', { rotation: 0.25 });
    const c = new Entity('c', { rotation: 0.125 });
    a.addChild(b);
    b.addChild(c);
    a._updateWorldTransform();
    expect(c.worldRotation).toBeCloseTo(0.875, 6);
  });

  it('zIndex composes additively through the tree', () => {
    const a = new Entity('a', { zIndex: 1 });
    const b = new Entity('b', { zIndex: 1 });
    const c = new Entity('c', { zIndex: 1 });
    a.addChild(b);
    b.addChild(c);
    a._updateWorldTransform();
    expect(a.worldZIndex).toBe(1);
    expect(b.worldZIndex).toBe(2);
    expect(c.worldZIndex).toBe(3);
  });

  it('World.updateWorldTransforms walks all roots', () => {
    const w = new World();
    const a = new Entity('a', { x: 1 });
    const b = new Entity('b', { x: 2 });
    const ac = new Entity('ac', { x: 0.5 });
    const bc = new Entity('bc', { x: 0.25 });
    a.addChild(ac);
    b.addChild(bc);
    w.addEntity(a).addEntity(b);
    w.updateWorldTransforms();
    expect(ac.worldX).toBe(1.5);
    expect(bc.worldX).toBe(2.25);
  });

  it('World.stepFixed recomputes world transforms automatically', () => {
    const w = new World();
    const root = new Entity('root', { x: 0 });
    const child = new Entity('child', { x: 1 });
    root.addChild(child);
    w.addEntity(root);
    w.start();
    w.tick(World.DT);
    expect(child.worldX).toBe(1);
    // Move the child; next tick recomputes.
    child.transform.x = 5;
    w.tick(World.DT);
    expect(child.worldX).toBe(5);
  });
});

describe('Tilemap', () => {
  it('inBounds respects cols and rows', () => {
    const m = new Tilemap({ cols: 5, rows: 3 });
    expect(m.inBounds(0, 0)).toBe(true);
    expect(m.inBounds(4, 2)).toBe(true);
    expect(m.inBounds(5, 0)).toBe(false);
    expect(m.inBounds(-1, 0)).toBe(false);
    expect(m.inBounds(0, 3)).toBe(false);
  });

  it('get returns null for out-of-bounds and the cell value otherwise', () => {
    const m = new Tilemap({ cols: 3, rows: 3, tiles: ['grass', null, 'water', 'grass', 'grass', 'sand', 'water', 'water', 'water'] });
    expect(m.get(0, 0)).toBe('grass');
    expect(m.get(1, 0)).toBeNull();
    expect(m.get(2, 0)).toBe('water');
    expect(m.get(-1, 0)).toBeNull();
    expect(m.get(99, 0)).toBeNull();
  });

  it('set returns true on success, false on out-of-bounds', () => {
    const m = new Tilemap({ cols: 2, rows: 2 });
    expect(m.set(0, 0, 'grass')).toBe(true);
    expect(m.get(0, 0)).toBe('grass');
    expect(m.set(99, 0, 'water')).toBe(false);
    expect(m.get(99, 0)).toBeNull();
  });

  it('fillRect paints a rectangle', () => {
    const m = new Tilemap({ cols: 5, rows: 5 });
    m.fillRect(1, 1, 3, 2, 'grass');
    expect(m.get(0, 0)).toBeNull();
    expect(m.get(1, 1)).toBe('grass');
    expect(m.get(3, 2)).toBe('grass');
    expect(m.get(4, 2)).toBeNull();
    expect(m.get(2, 3)).toBeNull();
  });

  it('findAll returns every cell matching a kind', () => {
    const m = new Tilemap({ cols: 3, rows: 3 });
    m.set(0, 0, 'water');
    m.set(2, 1, 'water');
    m.set(1, 2, 'water');
    const found = m.findAll('water').sort((a, b) => a.gz - b.gz || a.gx - b.gx);
    expect(found).toEqual([
      { gx: 0, gz: 0 },
      { gx: 2, gz: 1 },
      { gx: 1, gz: 2 },
    ]);
  });

  it('rejects tile buffers of the wrong length', () => {
    expect(() => new Tilemap({ cols: 2, rows: 2, tiles: ['a', 'b'] })).toThrow();
  });
});

describe('SpriteSheet', () => {
  it('frame() slices in row-major order', () => {
    const sheet = new SpriteSheet({ image: 'a.png', imageWidth: 64, frameWidth: 16, frameHeight: 16, frameCount: 6 });
    expect(sheet.cols).toBe(4); // 64 / 16
    expect(sheet.frame(0)).toEqual({ x: 0, y: 0, width: 16, height: 16 });
    expect(sheet.frame(3)).toEqual({ x: 48, y: 0, width: 16, height: 16 });
    expect(sheet.frame(4)).toEqual({ x: 0, y: 16, width: 16, height: 16 });
  });

  it('cols is derived from imageWidth / frameWidth', () => {
    const sheet = new SpriteSheet({ image: 'a.png', imageWidth: 32, frameWidth: 8, frameHeight: 8, frameCount: 4 });
    expect(sheet.cols).toBe(4);
  });

  it('update at 8 fps advances one frame every 1/8s', () => {
    const sheet = new SpriteSheet({ image: 'a.png', imageWidth: 32, frameWidth: 8, frameHeight: 8, frameCount: 4, fps: 8 });
    // 1/16s of accumulated time is below one frame (1/8s); no advance.
    sheet.update(1 / 16);
    expect(sheet.currentFrame).toBe(0);
    // Two more 1/16s ticks = 3/16s total → exactly one frame advance.
    sheet.update(1 / 16);
    sheet.update(1 / 16);
    expect(sheet.currentFrame).toBe(1);
    // Now 4/16s of additional time → two more frame advances (total 3).
    sheet.update(1 / 4);
    expect(sheet.currentFrame).toBe(3);
  });

  it('non-looping stops at the last frame', () => {
    const sheet = new SpriteSheet({ image: 'a.png', imageWidth: 24, frameWidth: 8, frameHeight: 8, frameCount: 3, fps: 4, loop: false });
    sheet.update(1);
    expect(sheet.currentFrame).toBe(2);
    expect(sheet.playing).toBe(false);
  });

  it('setFrame normalises negative indices', () => {
    const sheet = new SpriteSheet({ image: 'a.png', imageWidth: 32, frameWidth: 8, frameHeight: 8, frameCount: 4 });
    sheet.setFrame(-1);
    expect(sheet.currentFrame).toBe(3);
  });
});

describe('World — entity registry, tick, events', () => {
  it('addEntity assigns the world and fires onAttach for every component', () => {
    const w = new World();
    const e = new Entity('e1');
    const c = new (class extends Component {
      attached = false;
      onAttach() { this.attached = true; }
    })();
    e.add(c);
    w.addEntity(e);
    expect(c.attached).toBe(true);
    expect(w.byId(e.id)).toBe(e);
  });

  it('byTag returns matching entities', () => {
    const w = new World();
    const a = new Entity('a'); a.addTag('enemy');
    const b = new Entity('b'); b.addTag('player');
    const c = new Entity('c'); c.addTag('enemy');
    w.addEntity(a).addEntity(b).addEntity(c);
    expect(w.byTag('enemy').map((e) => e.id).sort()).toEqual([a.id, c.id].sort());
  });

  it('byName returns the entity with the given name', () => {
    const w = new World();
    const a = new Entity('player');
    const b = new Entity('enemy');
    w.addEntity(a).addEntity(b);
    expect(w.byName('player')?.id).toBe(a.id);
    expect(w.byName('enemy')?.id).toBe(b.id);
    expect(w.byName('nope')).toBeUndefined();
  });

  it('byName finds entities added via addChild and spawned from a prefab', () => {
    const w = new World();
    w.registerPrefab('goblin', { name: 'goblin-template', components: [{ type: 'Sprite', texture: 'g.png', width: 1, height: 1 }] });
    const root = new Entity('level-1');
    const child = new Entity('boss');
    root.addChild(child);
    w.addEntity(root);
    const spawned = w.spawn('goblin', { name: 'Grubnak' });
    expect(w.byName('boss')?.id).toBe(child.id);
    expect(w.byName('Grubnak')?.id).toBe(spawned.id);
  });

  it('byName clears the entry when the entity is destroyed', () => {
    const w = new World();
    const a = new Entity('temp');
    w.addEntity(a);
    expect(w.byName('temp')?.id).toBe(a.id);
    a.destroy();
    expect(w.byName('temp')).toBeUndefined();
  });

  it('byComponent finds the first entity with the component', () => {
    const w = new World();
    const e1 = new Entity('e1');
    e1.add(new Sprite({ texture: 'a.png', width: 1, height: 1 }));
    const e2 = new Entity('e2');
    w.addEntity(e1).addEntity(e2);
    expect(w.byComponent(Sprite)?.id).toBe(e1.id);
  });

  it('tick(1/60) calls onUpdate once with dt=1/60', () => {
    const w = new World();
    const e = new Entity('e');
    let received = 0;
    e.add(new (class extends Component {
      onUpdate(dt: number) { received += dt; }
    })());
    w.addEntity(e);
    w.start();
    w.tick(World.DT);
    expect(received).toBeCloseTo(World.DT, 6);
  });

  it('tick accumulates and runs multiple fixed steps for a long frame', () => {
    const w = new World();
    const e = new Entity('e');
    let count = 0;
    e.add(new (class extends Component {
      onUpdate() { count += 1; }
    })());
    w.addEntity(e);
    w.start();
    w.tick(World.DT * 3);
    expect(count).toBe(3);
  });

  it('events: emit calls handlers in registration order', () => {
    const w = new World();
    const calls: string[] = [];
    w.on('ping', (...args) => calls.push(args.join('|')));
    w.on('ping', () => calls.push('second'));
    w.emit('ping', 'a', 1);
    expect(calls).toEqual(['a|1', 'second']);
  });

  it('events: handler errors do not break the dispatch', () => {
    const w = new World();
    const calls: string[] = [];
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    w.on('boom', () => { throw new Error('handler crash'); });
    w.on('boom', () => calls.push('after'));
    w.emit('boom');
    expect(calls).toEqual(['after']);
    expect(err).toHaveBeenCalled();
  });

  it('events: re-entrant emits are deferred to flush', () => {
    const w = new World();
    const calls: string[] = [];
    w.on('a', () => {
      calls.push('a');
      w.emit('b');
    });
    w.on('b', () => calls.push('b'));
    w.emit('a');
    // After the first dispatch, 'a' has fired and queued 'b' for the
    // next flush. The queue is only drained by an explicit `events.flush()`
    // or by the world's end-of-tick flush. For a user-driven emit chain,
    // we expose flush() so the test can deterministically wait.
    w.events.flush();
    expect(calls).toEqual(['a', 'b']);
  });
});

describe('Camera', () => {
  it('follow snaps when lerp=1', () => {
    const cam = new Camera();
    const target = { x: 10, y: 20 };
    cam.follow(target, { lerp: 1 });
    cam.update(World.DT);
    expect(cam.x).toBe(10);
    expect(cam.y).toBe(20);
  });

  it('follow eases towards the target frame-rate independently', () => {
    const cam = new Camera();
    const target = { x: 100, y: 0 };
    cam.follow(target, { lerp: 0.1 });
    cam.update(World.DT); // 1/60s
    const afterOne = cam.x;
    expect(afterOne).toBeGreaterThan(0);
    expect(afterOne).toBeLessThan(100);
    // Doubling the dt should roughly double the motion for small steps.
    cam.x = 0;
    cam.update(World.DT * 2);
    expect(cam.x).toBeGreaterThan(afterOne);
  });

  it('unfollow freezes the camera', () => {
    const cam = new Camera();
    const target = { x: 50, y: 50 };
    cam.follow(target, { lerp: 1 });
    cam.update(World.DT);
    cam.unfollow();
    cam.x = 7;
    cam.update(World.DT);
    expect(cam.x).toBe(7);
  });
});

describe('InputManager', () => {
  it('axis returns the correct 4-way vector', () => {
    const i = new InputManager();
    i.keyDown('w');
    i.keyDown('d');
    expect(i.axis()).toEqual({ dx: 1, dy: -1 });
    i.keyUp('w');
    i.keyUp('d');
    expect(i.axis()).toEqual({ dx: 0, dy: 0 });
  });

  it('bind() remaps an action', () => {
    const i = new InputManager();
    i.bind('jump', ['j']);
    expect(i.isDown('jump')).toBe(false);
    i.keyDown('j');
    expect(i.isDown('jump')).toBe(true);
    i.keyDown(' ');
    expect(i.isDown('jump')).toBe(true);
  });

  it('reset clears all state', () => {
    const i = new InputManager();
    i.keyDown('w');
    i.pointerDown(10, 20);
    i.reset();
    expect(i.isDown('up')).toBe(false);
    expect(i.pointer.down).toBe(false);
  });

  it('wasPressed fires only on the transition from up to down', () => {
    const i = new InputManager();
    // First keyDown is a press (prevKeys empty).
    i.keyDown('w');
    expect(i.wasPressed('up')).toBe(true);
    i.endFrame();
    // Held: not a press anymore.
    expect(i.wasPressed('up')).toBe(false);
    // Release — wasReleased fires before endFrame.
    i.keyUp('w');
    expect(i.wasReleased('up')).toBe(true);
    i.endFrame();
    expect(i.wasReleased('up')).toBe(false);
    // Re-press in a new frame.
    i.keyDown('w');
    expect(i.wasPressed('up')).toBe(true);
  });

  it('wasReleased fires only on the transition from down to up', () => {
    const i = new InputManager();
    i.keyDown('w');
    i.endFrame();
    // Stable-held: not a release.
    expect(i.wasReleased('up')).toBe(false);
    i.keyUp('w');
    expect(i.wasReleased('up')).toBe(true);
    i.endFrame();
    // Released-stable: not a release anymore.
    expect(i.wasReleased('up')).toBe(false);
  });

  it('World.stepFixed calls endFrame consuming edge transitions', () => {
    const w = new World();
    w.start();
    // Press between ticks — the edge is consumed inside stepFixed.
    w.input.keyDown('w');
    expect(w.input.wasPressed('up')).toBe(true);
    w.tick(World.DT);
    // After tick, prevKeys = current keys, so wasPressed is false.
    expect(w.input.wasPressed('up')).toBe(false);
    // ...and remains false while held.
    w.tick(World.DT);
    expect(w.input.wasPressed('up')).toBe(false);
    // Release between ticks.
    w.input.keyUp('w');
    expect(w.input.wasReleased('up')).toBe(true);
    w.tick(World.DT);
    expect(w.input.wasReleased('up')).toBe(false);
  });
});

describe('SpriteAnimation emits done on non-looping completion', () => {
  it('fires spriteAnimationDone when the sheet stops playing', () => {
    const w = new World();
    const e = new Entity('e');
    const sheet = new SpriteSheet({ image: 'a.png', imageWidth: 16, frameWidth: 8, frameHeight: 8, frameCount: 2, fps: 20, loop: false });
    e.add(new SpriteAnimation({ sheet }));
    w.addEntity(e);
    let doneWith: Entity | null = null;
    w.on('spriteAnimationDone', (entity) => { doneWith = entity as Entity; });
    w.start();
    // tick() clamps frameDt to 0.1s; two calls = 0.2s simulated, which
    // is enough to advance two frames at fps=20 (frame duration 0.05s).
    w.tick(1);
    w.tick(1);
    expect(doneWith).toBe(e);
  });
});

describe('AssetCache', () => {
  it('has() reflects the registered paths', () => {
    const c = new AssetCache();
    expect(c.has('a.png')).toBe(false);
    const img = { naturalWidth: 1, naturalHeight: 1, width: 1, height: 1 } as HTMLImageElement;
    c.set('a.png', img);
    expect(c.has('a.png')).toBe(true);
  });
});
