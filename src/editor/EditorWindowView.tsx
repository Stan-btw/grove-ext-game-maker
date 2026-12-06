/**
 * EditorWindowView — opens the scene editor in a Tauri window.
 *
 * Unlike other windows (Regicide, Canva) this view does NOT
 * wrap the editor in a WindowFrame: the editor's own Toolbar
 * acts as the window's top chrome, and the three panels
 * (tree | viewport | inspector) fill the rest.
 *
 * The window is opened via `?mode=editor`, which lands in
 * `WindowManager.tsx` and dispatches to this component.
 */
import React from 'react';
import { EditorApp } from './EditorApp';

export function EditorWindowView() {
  return <EditorApp />;
}
