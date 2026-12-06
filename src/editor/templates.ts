/**
 * Project templates — pre-defined starting points the user picks
 * when creating a new project. Each template produces a
 * `NewProjectResult` (meta + scene + assets).
 *
 * Templates are pure data + functions; they don't read from
 * the file system. Asset URLs are Vite-resolved paths that the
 * dev server serves; at runtime the browser fetches them and
 * the editor converts them to data URLs.
 *
 * To add a template:
 *  1. Add an entry to `TEMPLATES` below.
 *  2. The entry's `create` function returns the scene JSON.
 *  3. The host (Toolbar/EditorApp) loads the assets via fetch
 *     before saving the project.
 */
import type { SceneJSON } from '../engine';
import type { TemplateAsset } from './templateAssets';

export interface NewProjectResult {
  meta: {
    name: string;
    description: string;
  };
  scene: SceneJSON;
  /** Pre-baked assets. URLs are Vite-resolved; the editor fetches
   *  them and inlines as data URLs when creating the project. */
  assets: TemplateAsset[];
}

export interface TemplateDescriptor {
  id: string;
  label: string;
  description: string;
  emoji: string;
  create: (name: string) => NewProjectResult;
}

// ── Blank ──────────────────────────────────────────────────────────
const blankTemplate: TemplateDescriptor = {
  id: 'blank',
  label: 'Blank',
  description: 'An empty world. Add entities, components, and assets from scratch.',
  emoji: '○',
  create: (name) => ({
    meta: { name, description: 'Blank project' },
    scene: { name, entities: [{ name: 'World', transform: {}, children: [] }] },
    assets: [],
  }),
};

// ── Platformer starter (default in earlier versions) ───────────────
const platformerTemplate: TemplateDescriptor = {
  id: 'platformer',
  label: 'Platformer',
  description: 'A player on a 4×6 grass ground. Use the inspector to dress it up.',
  emoji: '◢',
  create: (name) => {
    const groundTiles: (string | null)[] = [];
    for (let gz = 0; gz < 4; gz++) {
      for (let gx = 0; gx < 6; gx++) groundTiles.push('grass');
    }
    return {
      meta: { name, description: 'Platformer starter' },
      scene: {
        name,
        entities: [
          {
            name: 'World',
            transform: {},
            children: [
              {
                name: 'Ground',
                transform: { x: -3, y: 0, zIndex: 0 },
                tags: ['ground'],
                components: [
                  { type: 'Tilemap', cols: 6, rows: 4, tileWidth: 1, tileHeight: 1, tiles: groundTiles },
                ],
                children: [],
              },
              {
                name: 'Player',
                transform: { x: 0, y: 0, zIndex: 10 },
                tags: ['player'],
                components: [
                  { type: 'Sprite', texture: '', width: 1, height: 1 },
                  { type: 'KeyboardMovement', speed: 5, bounds: { x: -6, y: -2, width: 12, height: 6 } },
                ],
                children: [],
              },
            ],
          },
        ],
      },
      assets: [],
    };
  },
};

// ── Regicide ───────────────────────────────────────────────────────
//
// A scene that mirrors the regicide's actual game state:
//   - Player entity with Sprite + PlayerRender + PlayerPhysics +
//     KeyboardMovement (the engine-native regicide components)
//   - Tilemap ground (4 grass platforms + main ground from
//     regicide's PLATFORMS constant)
//   - Camera (handled by the runtime's auto-follow on the player)
//
// The PlayerRender/PlayerPhysics components are part of the
// engine's component registry (the runtime knows how to run
// them). For a project to "Play" correctly, those components
// must be present in the runtime bundle.
//
// Assets are URL-based (Vite-resolved). The editor fetches them
// at template-creation time and converts to data URLs.

const REGICIDE_ASSETS: TemplateAsset[] = [
  // Player sprite sheets (a representative subset).
  { name: 'player-idle.png', kind: 'image', url: '/src/renderer/src/assets/Game/Female Adventurer - Free/Idle/0.png' },
  { name: 'player-walk.png', kind: 'image', url: '/src/renderer/src/assets/Game/Female Adventurer - Free/Walk/0.png' },
  // Ground/dungeon textures.
  { name: 'dungeon-center.png', kind: 'image', url: '/src/renderer/src/assets/Game/Dungeon Tileset/0.png' },
  { name: 'grass-tile.png', kind: 'image', url: '/src/renderer/src/assets/Game/isometric-nature-pack/Tiles/Grass/0.png' },
];

const regicideTemplate: TemplateDescriptor = {
  id: 'regicide',
  label: 'Regicide',
  description: 'A player on platforms with a dungeon ground. Engine-native regicide components.',
  emoji: '⚔',
  create: (name) => {
    // Build a ground "tiles" array with grass + dungeon patches.
    const groundTiles: (string | null)[] = [];
    for (let gz = 0; gz < 4; gz++) {
      for (let gx = 0; gx < 6; gx++) {
        // Mix grass and dungeon tiles for visual variety.
        groundTiles.push((gx + gz) % 2 === 0 ? 'grass' : 'dungeon');
      }
    }
    return {
      meta: { name, description: 'Regicide starter (engine-native)' },
      scene: {
        name,
        entities: [
          {
            name: 'World',
            transform: {},
            children: [
              {
                name: 'Ground',
                transform: { x: -3, y: -0.8, zIndex: 0 },
                tags: ['ground'],
                components: [
                  { type: 'Tilemap', cols: 6, rows: 4, tileWidth: 1, tileHeight: 1, tiles: groundTiles },
                ],
                children: [],
              },
              {
                name: 'Player',
                transform: { x: 0, y: 0, zIndex: 10 },
                tags: ['player'],
                components: [
                  { type: 'Sprite', texture: 'asset:player-idle', width: 1, height: 2 },
                  { type: 'KeyboardMovement', speed: 5, bounds: { x: -6, y: -2, width: 12, height: 6 } },
                  // The regicide-specific components. These are
                  // understood by the runtime bundle.
                  { type: 'PlayerRender' },
                  { type: 'PlayerPhysics' },
                ],
                children: [],
              },
            ],
          },
        ],
      },
      assets: REGICIDE_ASSETS,
    };
  },
};

// ── Iso-pixel ─────────────────────────────────────────────────────
//
// A tilemap scene using the isometric nature pack. Tiles are
// rendered as colored placeholders (the user can later import
// the actual isometric tile PNGs to make it look right).

const isopixelTemplate: TemplateDescriptor = {
  id: 'isopixel',
  label: 'Isometric Scene',
  description: 'A top-down 2.5D scene with a tilemap. Import isometric tiles to dress it up.',
  emoji: '◈',
  create: (name) => {
    const tiles: (string | null)[] = [];
    for (let gz = 0; gz < 5; gz++) {
      for (let gx = 0; gx < 5; gx++) {
        if (gx === 2 && gz === 2) tiles.push('water'); // pond
        else tiles.push('grass');
      }
    }
    return {
      meta: { name, description: 'Iso-pixel starter' },
      scene: {
        name,
        entities: [
          {
            name: 'World',
            transform: {},
            children: [
              {
                name: 'Ground',
                transform: {},
                tags: ['ground'],
                components: [
                  { type: 'Tilemap', cols: 5, rows: 5, tileWidth: 1, tileHeight: 1, tiles },
                ],
                children: [],
              },
              {
                name: 'Camera',
                transform: {},
                tags: ['camera'],
                components: [],
                children: [],
              },
            ],
          },
        ],
      },
      assets: [],
    };
  },
};

export const TEMPLATES: TemplateDescriptor[] = [
  blankTemplate,
  platformerTemplate,
  regicideTemplate,
  isopixelTemplate,
];

/** Look up a template by id, defaulting to "blank". */
export function getTemplate(id: string): TemplateDescriptor {
  return TEMPLATES.find((t) => t.id === id) ?? blankTemplate;
}
