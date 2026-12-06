import React from 'react';
import { defineExtension, type GroveExtensionModule } from '@grove/sdk';
import { EditorWindowView } from './editor/EditorWindowView';
import { sceneTools } from './agent/scene';
import { buildSceneSnapshot, getRegisteredWorld } from './engine/toolSurface';

const ext: GroveExtensionModule & Record<string, unknown> = {
  id: 'game-maker',
  DashboardView: () => <EditorWindowView />,
  windows: {
    'game-maker': () => <EditorWindowView />,
  },
  tools: sceneTools,
  ambientContext: {
    toolPrefix: 'scene_',
    describe: async () => {
      const world = getRegisteredWorld();
      if (!world) return '';
      const s = buildSceneSnapshot(world);
      return `<scene_context>Entities: ${s.entities.length}, Tilemaps: ${s.tilemaps.length}, Camera: (${s.camera.x}, ${s.camera.y})</scene_context>`;
    },
  },
};

export default defineExtension(ext);
