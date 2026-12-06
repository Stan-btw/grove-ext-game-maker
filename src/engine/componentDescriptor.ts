/**
 * Component descriptor registry — declarative UI metadata for the
 * editor's Inspector. Each component class registers a
 * `ComponentDescriptor` that describes its fields; the Inspector
 * renders from the registry and ships zero per-component code.
 *
 * Adding a new component becomes a one-file change: define the
 * component, register its descriptor, and it appears in the
 * Inspector's "Add component" dropdown automatically.
 */

import type { Component } from './Entity';

/** A single field the Inspector should render. */
export type FieldDescriptor =
  | { kind: 'number'; path: string; label: string; step?: number; min?: number; max?: number }
  | { kind: 'text'; path: string; label: string }
  | { kind: 'checkbox'; path: string; label: string }
  | { kind: 'color'; path: string; label: string }
  | { kind: 'asset-picker'; path: string; label: string };

/** A descriptor for one component class. */
export interface ComponentDescriptor {
  /** Class name, used as the unique key (e.g. "Sprite", "BoxCollider"). */
  type: string;
  /** Display label in the Inspector's "Add component" dropdown. */
  label: string;
  /** Whether only one of this kind may be on an entity at a time. */
  unique?: boolean;
  /** Fields to render, in order. */
  fields: FieldDescriptor[];
}

const descriptors = new Map<string, ComponentDescriptor>();

/** Register a descriptor. Idempotent — re-registering the same type
 *  replaces the previous entry. */
export function registerComponentDescriptor(desc: ComponentDescriptor): void {
  descriptors.set(desc.type, desc);
}

/** Look up a descriptor by type name. */
export function getComponentDescriptor(type: string): ComponentDescriptor | undefined {
  return descriptors.get(type);
}

/** List every registered descriptor (e.g. to populate the
 *  "Add component" dropdown). */
export function listComponentDescriptors(): ComponentDescriptor[] {
  return [...descriptors.values()];
}

/** Read a field by dotted path from an object. Used by the
 *  Inspector to project a descriptor path like "sheet.fps" onto
 *  a real value. */
export function readField(target: object, path: string): unknown {
  const parts = path.split('.');
  let cur: unknown = target;
  for (const p of parts) {
    if (cur === null || cur === undefined) return undefined;
    cur = (cur as Record<string, unknown>)[p];
  }
  return cur;
}

/** Write a field by dotted path, returning a new object with the
 *  change applied (used for nested fields like SpriteAnimation's
 *  `sheet.fps`). Top-level fields are written via simple assignment. */
export function writeField(target: object, path: string, value: unknown): object {
  const parts = path.split('.');
  if (parts.length === 1) {
    return { ...(target as Record<string, unknown>), [parts[0]!]: value };
  }
  const [head, ...rest] = parts;
  const sub = (target as Record<string, unknown>)[head!];
  const next = writeField((sub ?? {}) as object, rest.join('.'), value);
  return { ...(target as Record<string, unknown>), [head!]: next };
}

/** Convenience: get the type name (constructor.name) of a component
 *  instance. This is the key used to look up descriptors. */
export function typeOfComponent(c: Component): string {
  return c.constructor.name;
}
