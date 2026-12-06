/**
 * Tests for the ThreeSceneGraph render hook. Lives in its own file
 * because it pulls in three.js as a transitive dependency; the
 * engine's pure-data layer is covered by `engine.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { World, Entity, ThreeSceneGraph, Sprite } from '../../src/renderer/src/lib/engine';

describe('ThreeSceneGraph', () => {
  function setup() {
    const world = new World();
    const scene = new THREE.Scene();
    const graph = new ThreeSceneGraph(scene);
    world.setRenderHook(graph);
    world.start();
    return { world, scene, graph };
  }

  it('attaching a root creates a three.js group under the scene', () => {
    const { world, scene, graph } = setup();
    const e = new Entity('e', { x: 1, y: 2 });
    world.addEntity(e);
    world.tick(World.DT);
    expect(graph.nodes.get(e.id)).toBeDefined();
    expect(scene.children).toContain(graph.nodes.get(e.id));
  });

  it('child entity is nested under its parent in the three tree', () => {
    const { world, scene, graph } = setup();
    const parent = new Entity('parent');
    const child = new Entity('child');
    parent.addChild(child);
    world.addEntity(parent);
    world.tick(World.DT);

    const parentNode = graph.nodes.get(parent.id)!;
    const childNode = graph.nodes.get(child.id)!;
    expect(parentNode.children).toContain(childNode);
    expect(scene.children).toContain(parentNode);
    expect(scene.children).not.toContain(childNode);
  });

  it('sync copies world transform to the three node', () => {
    const { world, graph } = setup();
    const e = new Entity('e', { x: 3, y: 4 });
    world.addEntity(e);
    world.tick(World.DT);
    const node = graph.nodes.get(e.id)!;
    expect(node.position.x).toBe(3);
    expect(node.position.y).toBe(4);
  });

  it('sync propagates child world transform from the parent', () => {
    const { world, graph } = setup();
    const parent = new Entity('p', { x: 10, y: 0, scaleX: 2, scaleY: 1 });
    const child = new Entity('c', { x: 1, y: 1 });
    parent.addChild(child);
    world.addEntity(parent);
    world.tick(World.DT);
    const childNode = graph.nodes.get(child.id)!;
    // Three.js composes its own parent chain, but our sync writes
    // the world transform directly. The child node's position is
    // its worldX/worldY after the engine composes the hierarchy.
    expect(childNode.position.x).toBeCloseTo(12);
    expect(childNode.position.y).toBeCloseTo(1);
  });

  it('zIndex drives the z component of the three node', () => {
    const { world, graph } = setup();
    const back = new Entity('back', { x: 0, y: 0, zIndex: 0 });
    const front = new Entity('front', { x: 0, y: 0, zIndex: 5 });
    world.addEntity(back);
    world.addEntity(front);
    world.tick(World.DT);
    const backNode = graph.nodes.get(back.id)!;
    const frontNode = graph.nodes.get(front.id)!;
    expect(frontNode.position.z).toBeLessThan(backNode.position.z);
  });

  it('adding a new entity after attach still creates a node', () => {
    const { world, graph } = setup();
    world.tick(World.DT); // initial sync with no entities
    const e = new Entity('late');
    world.addEntity(e);
    world.tick(World.DT);
    expect(graph.nodes.get(e.id)).toBeDefined();
  });

  it('destroying an entity removes its three node', () => {
    const { world, scene, graph } = setup();
    const e = new Entity('e');
    world.addEntity(e);
    world.tick(World.DT);
    const node = graph.nodes.get(e.id)!;
    expect(scene.children).toContain(node);

    e.destroy();
    world.tick(World.DT);
    expect(graph.nodes.has(e.id)).toBe(false);
    expect(scene.children).not.toContain(node);
  });

  it('destroying a parent removes all descendant nodes', () => {
    const { world, scene, graph } = setup();
    const root = new Entity('root');
    const child = new Entity('child');
    const grand = new Entity('grand');
    root.addChild(child);
    child.addChild(grand);
    world.addEntity(root);
    world.tick(World.DT);

    const rootNode = graph.nodes.get(root.id)!;
    const childNode = graph.nodes.get(child.id)!;
    const grandNode = graph.nodes.get(grand.id)!;
    expect(rootNode.children).toContain(childNode);
    expect(childNode.children).toContain(grandNode);

    root.destroy();
    world.tick(World.DT);
    expect(graph.nodes.has(root.id)).toBe(false);
    expect(graph.nodes.has(child.id)).toBe(false);
    expect(graph.nodes.has(grand.id)).toBe(false);
  });

  it('addChild on an in-world parent registers the child node', () => {
    const { world, scene, graph } = setup();
    const parent = new Entity('p');
    world.addEntity(parent);
    world.tick(World.DT);
    const child = new Entity('c');
    parent.addChild(child);
    world.tick(World.DT);
    const childNode = graph.nodes.get(child.id)!;
    const parentNode = graph.nodes.get(parent.id)!;
    expect(parentNode.children).toContain(childNode);
    expect(scene.children).not.toContain(childNode);
  });

  it('detach removes all nodes from the scene', () => {
    const { world, scene, graph } = setup();
    const a = new Entity('a');
    const b = new Entity('b');
    world.addEntity(a);
    world.addEntity(b);
    world.tick(World.DT);
    expect(scene.children.length).toBeGreaterThan(0);
    world.setRenderHook(null);
    expect(graph.nodes.size).toBe(0);
  });

  it('Sprite component is exposed on the entity (host decides the three sprite)', () => {
    const { world } = setup();
    const e = new Entity('e', { x: 0 });
    e.add(new Sprite({ texture: 'p.png', width: 16, height: 16 }));
    world.addEntity(e);
    // The hook does not need to know about Sprite — the host can
    // detect it via `entity.get(Sprite)` and create a THREE.Sprite.
    expect(e.get(Sprite)?.texture).toBe('p.png');
  });
});
