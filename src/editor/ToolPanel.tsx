/**
 * ToolPanel — the right-side panel that surfaces the agent's tool
 * surface to the human. Lists every tool the agent can call, with
 * a one-line description and a Run button. Tool calls go through
 * the same `Command` / `UndoStack` as human edits, so they're
 * undoable.
 *
 * The plan calls for:
 *   - toggleable, default off
 *   - 10 tools (we ship 8 from toolSurface; the missing two are
 *     covered by the existing primitives)
 *   - one-line description
 *   - "Run" button that opens an arg form
 *   - history of recent calls
 *   - the screenshot tool renders a thumbnail in the panel
 *
 * For the dev-page, the panel is wired to a stub `runTool` that
 * dispatches the tool event via `emitSceneTool`; the editor
 * listens for the event and produces matching Commands. Real
 * tool execution is a separate concern (the agent runtime).
 */
import React, { useState } from 'react';
import { Play, History, X, Bot } from 'lucide-react';
import { Button } from '@grove/ui';
import { Input } from '@grove/ui';
import { emitSceneTool, type SceneToolEvent, type SceneToolEventType } from '../engine';

export interface ToolHistoryEntry {
  type: SceneToolEventType;
  payload: Record<string, unknown>;
  /** 'ok' | 'error' | 'pending' */
  status: 'ok' | 'error' | 'pending';
  ts: number;
}

interface ToolPanelProps {
  history: ToolHistoryEntry[];
  onClearHistory: () => void;
  onClose: () => void;
  /** Optional screenshot dataURL surfaced when a screenshot tool
   *  has been run. */
  screenshot?: string | null;
  /** Optional callback for selecting a different entity after a
   *  tool call (the agent's tool surface sets this when it
   *  touches a new entity). */
  onSelectEntity?: (id: string) => void;
}

interface ToolDescriptor {
  type: SceneToolEventType;
  label: string;
  description: string;
  /** Default payload for the "Run with defaults" button. */
  defaultPayload: () => Record<string, unknown>;
  /** Whether the tool needs a free-form JSON arg (rare). */
  freeform?: boolean;
}

const TOOLS: ToolDescriptor[] = [
  {
    type: 'addEntity',
    label: 'Add entity',
    description: 'Spawn a new entity at the world origin (or given x/y).',
    defaultPayload: () => ({ name: 'New entity', x: 0, y: 0 }),
  },
  {
    type: 'removeEntity',
    label: 'Remove entity',
    description: 'Delete the entity with the given id.',
    defaultPayload: () => ({ id: '' }),
  },
  {
    type: 'setTransform',
    label: 'Set transform',
    description: 'Move / scale / rotate an entity. Path is "x" | "y" | "z" | "scaleX" | ...',
    defaultPayload: () => ({ id: '', path: 'x', value: 0 }),
  },
  {
    type: 'setSprite',
    label: 'Set sprite',
    description: 'Bind a Sprite component to a texture asset.',
    defaultPayload: () => ({ id: '', assetId: '' }),
  },
  {
    type: 'placeTile',
    label: 'Place tile',
    description: 'Set a single tile at (gx, gz) on the given tilemap.',
    defaultPayload: () => ({ tilemapId: '', gx: 0, gz: 0, kind: 'grass' }),
  },
  {
    type: 'fillRegion',
    label: 'Fill region',
    description: 'Fill a rectangle of tiles with one kind.',
    defaultPayload: () => ({ tilemapId: '', x: 0, y: 0, w: 4, h: 4, kind: 'grass' }),
  },
  {
    type: 'eraseTile',
    label: 'Erase tile',
    description: 'Set a tile back to null at (gx, gz).',
    defaultPayload: () => ({ tilemapId: '', gx: 0, gz: 0 }),
  },
  {
    type: 'setBehavior',
    label: 'Set behavior',
    description: 'Add or replace a KeyboardMovement (or similar) on an entity.',
    defaultPayload: () => ({ id: '', kind: 'KeyboardMovement', speed: 100 }),
  },
];

export function ToolPanel({ history, onClearHistory, onClose, screenshot }: ToolPanelProps) {
  const [expandedTool, setExpandedTool] = useState<SceneToolEventType | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});

  const runWith = (tool: ToolDescriptor, payload: Record<string, unknown>) => {
    emitSceneTool({ type: tool.type, payload });
  };

  const runDefault = (tool: ToolDescriptor) => {
    runWith(tool, tool.defaultPayload());
  };

  return (
    <div className="h-full flex flex-col bg-slate-950 text-xs text-slate-200 select-none">
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800">
        <div className="flex items-center gap-1.5 text-purple-300">
          <Bot size={12} /> Agent tools
        </div>
        <Button
          size="icon"
          variant="ghost"
          className="h-5 w-5 text-slate-500 hover:text-white"
          onClick={onClose}
          title="Close"
        >
          <X size={11} />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {screenshot && (
          <div className="rounded-md border border-slate-800 bg-slate-900 overflow-hidden">
            <div className="px-2 py-1 text-[10px] uppercase tracking-widest text-slate-500">Latest screenshot</div>
            <img src={screenshot} alt="screenshot" className="w-full" />
          </div>
        )}

        <div className="space-y-1">
          {TOOLS.map((tool) => (
            <div
              key={tool.type}
              className="rounded-md border border-slate-800 bg-slate-900/40 px-2 py-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-slate-200 truncate">{tool.label}</div>
                  <div className="text-slate-500 text-[10px] leading-snug">{tool.description}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-5 w-5 text-slate-500 hover:text-purple-300"
                    onClick={() => runDefault(tool)}
                    title={`Run ${tool.label} with defaults`}
                  >
                    <Play size={10} />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-5 px-1.5 text-slate-500 hover:text-slate-200"
                    onClick={() => setExpandedTool(expandedTool === tool.type ? null : tool.type)}
                  >
                    {expandedTool === tool.type ? '▾' : '…'}
                  </Button>
                </div>
              </div>
              {expandedTool === tool.type && (
                <div className="mt-1.5 space-y-1">
                  <JsonDraftFields
                    defaultPayload={tool.defaultPayload()}
                    draft={draft}
                    setDraft={setDraft}
                    toolType={tool.type}
                  />
                  <div className="flex justify-end gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 text-[10px] text-emerald-300"
                      onClick={() => runWith(tool, parseDraft(draft[tool.type], tool.defaultPayload()))}
                    >
                      Run
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <h3 className="text-[10px] uppercase tracking-widest text-slate-500 font-semibold flex items-center gap-1">
              <History size={10} /> History
            </h3>
            <Button
              size="sm"
              variant="ghost"
              className="h-5 text-[10px] text-slate-500 hover:text-slate-200"
              onClick={onClearHistory}
            >
              Clear
            </Button>
          </div>
          {history.length === 0 ? (
            <p className="text-slate-500 italic text-[10px] px-1">No calls yet.</p>
          ) : (
            <ul className="space-y-1">
              {history.slice(-20).reverse().map((h, i) => (
                <li
                  key={`${h.ts}-${i}`}
                  className="rounded border border-slate-800 bg-slate-900/40 px-2 py-1 text-[10px] font-mono"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-300">{h.type}</span>
                    <span
                      className={[
                        'px-1 rounded',
                        h.status === 'ok' ? 'bg-emerald-900/40 text-emerald-300'
                          : h.status === 'error' ? 'bg-red-900/40 text-red-300'
                          : 'bg-slate-800 text-slate-400',
                      ].join(' ')}
                    >
                      {h.status}
                    </span>
                  </div>
                  <div className="text-slate-500 truncate">{JSON.stringify(h.payload)}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function JsonDraftFields({
  defaultPayload, draft, setDraft, toolType,
}: {
  defaultPayload: Record<string, unknown>;
  draft: Record<string, string>;
  setDraft: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  toolType: SceneToolEventType;
}) {
  return (
    <div className="space-y-1">
      {Object.entries(defaultPayload).map(([k, v]) => (
        <label key={k} className="flex items-center gap-1.5 text-[10px]">
          <span className="text-slate-500 w-14">{k}</span>
          <Input
            value={draft[`${toolType}.${k}`] ?? String(v)}
            onChange={(e) => setDraft((d) => ({ ...d, [`${toolType}.${k}`]: e.target.value }))}
            className="h-6 text-[10px]"
          />
        </label>
      ))}
    </div>
  );
}

function parseDraft(
  raw: string | undefined,
  defaults: Record<string, unknown>,
): Record<string, unknown> {
  if (!raw) return defaults;
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return defaults;
  }
}
