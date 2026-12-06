import { describe, it, expect } from 'vitest';
import { EditorState } from '@codemirror/state';

/**
 * Pins the CodeMirror behavior EditorPanel relies on for CRLF preservation:
 * CM normalizes \r\n → \n when creating the doc, and saving restores the
 * original endings via content.replace(/\n/g, '\r\n') when the file was
 * detected as CRLF at load time.
 */
describe('CodeMirror CRLF roundtrip', () => {
  it('normalizes CRLF to LF inside the doc', () => {
    const state = EditorState.create({ doc: 'a\r\nb\r\n' });
    expect(state.doc.toString()).toBe('a\nb\n');
  });

  it('restores CRLF exactly using the save-time replacement', () => {
    const original = 'const x = 1\r\n\r\nexport { x };\r\n';
    const crlf = original.includes('\r\n');
    const doc = crlf ? original.replace(/\r\n/g, '\n') : original;
    const state = EditorState.create({ doc });
    let saved = state.doc.toString();
    if (crlf) saved = saved.replace(/\n/g, '\r\n');
    expect(saved).toBe(original);
  });

  it('leaves LF files untouched', () => {
    const original = 'a\nb\n';
    expect(original.replace(/\n/g, '\r\n')).not.toBe(original);
    expect(original.includes('\r\n')).toBe(false);
  });
});
