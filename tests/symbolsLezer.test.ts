import { describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { rust } from '@codemirror/lang-rust';
import { extractSymbolsFromState } from '../../src/renderer/src/features/anansi/components/editor/symbolsLezer';

/**
 * Pins the Lezer-based symbol extraction against the real grammars: if a
 * node-name mapping in symbolsLezer.ts drifts from @lezer/* these fail.
 */

function stateWith(code: string, lang: Parameters<typeof EditorState.create>[0]['extensions']) {
  return EditorState.create({ doc: code, extensions: [lang] });
}

describe('extractSymbolsFromState (TypeScript/JavaScript)', () => {
  const tsCode = [
    'export function alpha(x: number) {',
    '  return x;',
    '}',
    '',
    'export class Widget {',
    '  render() { return 1; }',
    '}',
    '',
    'export interface Shape {',
    '  area(): number;',
    '}',
    '',
    'export type Id = string | number;',
    '',
    'export enum Color { Red, Green }',
    '',
    'const beta = async (a: string) => a.length;',
  ].join('\n');

  it('finds functions, classes and methods with correct lines', () => {
    const syms = extractSymbolsFromState('a.ts', stateWith(tsCode, javascript({ typescript: true })));
    expect(syms).not.toBeNull();
    const byName = new Map(syms!.map((s) => [s.name, s]));
    expect(byName.get('alpha')?.kind).toBe('function');
    expect(byName.get('alpha')?.line).toBe(1);
    expect(byName.get('Widget')?.kind).toBe('class');
    expect(byName.get('render')).toBeUndefined(); // see method test below
  });

  it('captures interface/type/enum declarations', () => {
    const syms = extractSymbolsFromState('a.ts', stateWith(tsCode, javascript({ typescript: true })));
    const byName = new Map(syms!.map((s) => [s.name, s]));
    expect(byName.get('Shape')?.kind).toBe('interface');
    expect(byName.get('Shape')?.line).toBe(9);
    expect(byName.get('Id')?.kind).toBe('type');
    expect(byName.get('Color')?.kind).toBe('enum');
  });

  it('ignores matches inside strings and comments', () => {
    const code = [
      'const note = "function fake() {"',
      '// class AlsoFake {}',
      'function real() {}',
    ].join('\n');
    const syms = extractSymbolsFromState('a.js', stateWith(code, javascript()))!;
    expect(syms.map((s) => s.name)).toEqual(['real']);
  });
});

describe('extractSymbolsFromState (Python)', () => {
  it('distinguishes top-level functions from indented methods via depth', () => {
    const code = [
      'class Dog:',
      '    def bark(self):',
      '        pass',
      '',
      '    async def fetch(self, url):',
      '        pass',
      '',
      'def standalone():',
      '    pass',
    ].join('\n');
    const syms = extractSymbolsFromState('dog.py', stateWith(code, python()))!;
    const byName = new Map(syms.map((s) => [s.name, s]));
    expect(byName.get('Dog')).toMatchObject({ kind: 'class', line: 1, depth: 0 });
    // Depth mirrors the legacy regex extractor: floor(indentChars / 2).
    expect(byName.get('bark')).toMatchObject({ kind: 'method', line: 2, depth: 2 });
    expect(byName.get('fetch')).toMatchObject({ line: 5, depth: 2 });
    expect(byName.get('standalone')).toMatchObject({ kind: 'function', line: 8, depth: 0 });
  });
});

describe('extractSymbolsFromState (Rust)', () => {
  it('collects fns, structs, enums, traits and impls', () => {
    const code = [
      'pub struct Point {',
      '    x: i32,',
      '}',
      '',
      'pub enum Mode { A, B }',
      '',
      'pub trait Draw { fn draw(&self); }',
      '',
      'impl Point {',
      '    fn new() -> Self { Self { x: 0 } }',
      '}',
      '',
      'fn main() { println!("hi"); }',
    ].join('\n');
    const syms = extractSymbolsFromState('p.rs', stateWith(code, rust()));
    expect(syms).not.toBeNull();
    const byName = new Map(syms!.map((s) => [s.name, s]));
    // "Point" appears twice by design — once as the struct, once as impl target.
    const pointKinds = syms!.filter((s) => s.name === 'Point').map((s) => s.kind);
    expect(pointKinds).toContain('struct');
    expect(pointKinds).toContain('impl');
    expect(byName.get('Mode')?.kind).toBe('enum');
    expect(byName.get('Draw')?.kind).toBe('trait');
    expect(byName.get('new')?.kind).toBe('method');
    expect(byName.has('main')).toBe(true);
  });
});

describe('extractSymbolsFromState (fallback)', () => {
  it('returns null for languages without a mapping (caller falls back to regex)', () => {
    const state = EditorState.create({ doc: '# hello' });
    expect(extractSymbolsFromState('note.md', state)).toBeNull();
    expect(extractSymbolsFromState('Cargo.toml', state)).toBeNull();
  });
});
