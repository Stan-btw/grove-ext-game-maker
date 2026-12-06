/**
 * Inspector — the right-hand panel. Shows the selected entity's
 * identity, transform, and a per-component editor for every
 * component attached. Each component's UI is driven by its
 * `ComponentDescriptor` from the engine's component registry,
 * so adding a new component automatically gets an editor.
 */
import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ContextMenu } from '@grove/ui';
import {
  type Entity, type Component, type FieldDescriptor, type ComponentDescriptor,
  getComponentDescriptor, listComponentDescriptors, readField,
  typeOfComponent,
} from '../engine';
import { Input } from '@grove/ui';
import { Button } from '@grove/ui';
import { Separator } from '@grove/ui';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { AssetBrowser } from './AssetBrowser';
import type { Asset } from './projectStore';

interface InspectorProps {
  entity: Entity | null;
  projectName: string | null;
  assets: Asset[];
  readOnly: boolean;
  onNameChange: (entity: Entity, name: string) => void;
  onTransformField: (entity: Entity, field: 'x' | 'y' | 'z' | 'scaleX' | 'scaleY' | 'rotation' | 'zIndex', value: number) => void;
  onTagsChange: (entity: Entity, next: string[]) => void;
  onAddComponent: (entity: Entity, type: string) => void;
  onRemoveComponent: (entity: Entity, component: Component) => void;
  /** Set a field on a component by dotted path. The path "sheet.fps"
   *  writes the `fps` property of the component's `sheet` field. */
  onComponentField: (component: Component, path: string, value: unknown) => void;
}

export function Inspector({
  entity, projectName, assets, readOnly,
  onNameChange, onTransformField, onTagsChange,
  onAddComponent, onRemoveComponent, onComponentField,
}: InspectorProps) {
  if (!entity) {
    return (
      <div className="h-full p-3 text-xs text-slate-500 select-none">
        <p>No entity selected.</p>
        <p className="mt-1">Click an entity in the tree, or use the + button to add one.</p>
      </div>
    );
  }
  return (
    <div className="h-full overflow-y-auto p-3 text-xs text-slate-200 select-none">
      <div className="flex items-center gap-2 mb-2">
        <div className="font-mono text-slate-500 truncate">{entity.id}</div>
        {entity.lastModifiedBy !== 'human' && (
          <span
            className={[
              'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono shrink-0',
              entity.lastModifiedBy === 'agent'
                ? 'bg-amber-900/40 text-amber-300'
                : 'bg-emerald-900/40 text-emerald-300',
            ].join(' ')}
            title={
              entity.lastModifiedBy === 'agent'
                ? 'Last edited by agent'
                : 'Last edited by template'
            }
          >
            {entity.lastModifiedBy}
          </span>
        )}
      </div>

      <Section title="Identity">
        <Field label="name">
          <Input
            value={entity.name}
            disabled={readOnly}
            onChange={(e) => onNameChange(entity, e.target.value)}
            className="h-7 text-xs"
          />
        </Field>
        <Field label="tags">
          <TagEditor
            tags={[...entity.tags]}
            readOnly={readOnly}
            onChange={(next) => onTagsChange(entity, next)}
          />
        </Field>
      </Section>

      <Separator className="my-3 bg-slate-800" />

      <Section title="Transform">
        <div className="grid grid-cols-2 gap-2">
          <NumField label="x" value={entity.transform.x} disabled={readOnly}
            onChange={(v) => onTransformField(entity, 'x', v)} />
          <NumField label="y" value={entity.transform.y} disabled={readOnly}
            onChange={(v) => onTransformField(entity, 'y', v)} />
          <NumField label="z (depth)" value={entity.transform.z} step={0.1} disabled={readOnly}
            onChange={(v) => onTransformField(entity, 'z', v)} />
          <NumField label="scale x" value={entity.transform.scaleX} step={0.1} disabled={readOnly}
            onChange={(v) => onTransformField(entity, 'scaleX', v)} />
          <NumField label="scale y" value={entity.transform.scaleY} step={0.1} disabled={readOnly}
            onChange={(v) => onTransformField(entity, 'scaleY', v)} />
          <NumField label="rotation" value={entity.transform.rotation} step={0.01} disabled={readOnly}
            onChange={(v) => onTransformField(entity, 'rotation', v)} />
          <NumField label="z index" value={entity.transform.zIndex} step={1} disabled={readOnly}
            onChange={(v) => onTransformField(entity, 'zIndex', v)} />
        </div>
      </Section>

      <Separator className="my-3 bg-slate-800" />

      <Section title={`Components (${entity.components.length})`}>
        {!readOnly && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="ghost" className="h-6 text-xs mb-2 text-slate-300">
                <Plus size={11} className="mr-1" /> Add component
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {listComponentDescriptors().map((d) => {
                const alreadyPresent = d.unique
                  ? entity.components.some((c) => typeOfComponent(c) === d.type)
                  : false;
                return (
                  <DropdownMenuItem
                    key={d.type}
                    disabled={alreadyPresent}
                    onClick={() => onAddComponent(entity, d.type)}
                  >
                    {d.label}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {entity.components.length === 0 && (
          <p className="text-slate-500 italic">No components.</p>
        )}
        {entity.components.map((c) => (
          <ComponentCard
            key={typeOfComponent(c) + ':' + entity.components.indexOf(c)}
            component={c}
            projectName={projectName}
            assets={assets}
            readOnly={readOnly}
            onField={onComponentField}
            onRemove={() => onRemoveComponent(entity, c)}
          />
        ))}
      </Section>
    </div>
  );
}

function ComponentCard({
  component, projectName, assets, readOnly, onField, onRemove,
}: {
  component: Component;
  projectName: string | null;
  assets: Asset[];
  readOnly: boolean;
  onField: (component: Component, path: string, value: unknown) => void;
  onRemove: () => void;
}) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const type = typeOfComponent(component);
  const desc = getComponentDescriptor(type);
  return (
    <div
      className="mb-2 rounded-md border border-slate-800 bg-slate-900/40 p-2"
      onContextMenu={(e) => {
        if (readOnly) return;
        e.preventDefault();
        e.stopPropagation();
        setMenu({ x: e.clientX, y: e.clientY });
      }}
    >
      <div className="flex items-center justify-between mb-1.5">
        <span className="font-mono text-purple-300 text-[11px]">{type}</span>
        {!readOnly && (
          <Button
            size="icon"
            variant="ghost"
            className="h-5 w-5 text-slate-500 hover:text-red-400"
            onClick={onRemove}
            title="Remove component"
          >
            <Trash2 size={11} />
          </Button>
        )}
      </div>
      {desc ? (
        <DescriptorFields
          desc={desc}
          component={component}
          projectName={projectName}
          assets={assets}
          readOnly={readOnly}
          onField={onField}
        />
      ) : (
        <p className="text-slate-500 italic text-[10px]">
          No descriptor for <span className="font-mono">{type}</span>.
        </p>
      )}
      {menu && (
        <ComponentMenu
          x={menu.x}
          y={menu.y}
          onRemove={() => { onRemove(); setMenu(null); }}
          onClose={() => setMenu(null)}
          label={type}
        />
      )}
    </div>
  );
}

function DescriptorFields({
  desc, component, projectName, assets, readOnly, onField,
}: {
  desc: ComponentDescriptor;
  component: Component;
  projectName: string | null;
  assets: Asset[];
  readOnly: boolean;
  onField: (component: Component, path: string, value: unknown) => void;
}) {
  // Group fields into "primary" and "vec3"-like, but for now just
  // lay them out in a 2-column grid, except asset-pickers which
  // get full width.
  const pickers = desc.fields.filter((f) => f.kind === 'asset-picker');
  const others = desc.fields.filter((f) => f.kind !== 'asset-picker');
  return (
    <div className="space-y-1.5">
      {pickers.map((f) => (
        <FieldRenderer
          key={f.path}
          field={f}
          component={component}
          projectName={projectName}
          assets={assets}
          readOnly={readOnly}
          onField={onField}
        />
      ))}
      {others.length > 0 && (
        <div className="grid grid-cols-2 gap-1.5">
          {others.map((f) => (
            <FieldRenderer
              key={f.path}
              field={f}
              component={component}
              projectName={projectName}
              assets={assets}
              readOnly={readOnly}
              onField={onField}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function FieldRenderer({
  field, component, projectName, assets, readOnly, onField,
}: {
  field: FieldDescriptor;
  component: Component;
  projectName: string | null;
  assets: Asset[];
  readOnly: boolean;
  onField: (component: Component, path: string, value: unknown) => void;
}) {
  const value = readField(component, field.path);
  if (field.kind === 'number') {
    return (
      <NumField
        label={field.label}
        value={typeof value === 'number' ? value : 0}
        step={field.step}
        min={field.min}
        max={field.max}
        disabled={readOnly}
        onChange={(v) => onField(component, field.path, v)}
      />
    );
  }
  if (field.kind === 'text') {
    return (
      <Field label={field.label}>
        <Input
          value={typeof value === 'string' ? value : ''}
          disabled={readOnly}
          onChange={(e) => onField(component, field.path, e.target.value)}
          className="h-7 text-xs"
        />
      </Field>
    );
  }
  if (field.kind === 'checkbox') {
    return (
      <label className="flex items-center gap-1.5 text-xs">
        <input
          type="checkbox"
          disabled={readOnly}
          checked={Boolean(value)}
          onChange={(e) => onField(component, field.path, e.target.checked)}
        />
        <span className="text-slate-500">{field.label}</span>
      </label>
    );
  }
  if (field.kind === 'color') {
    return (
      <Field label={field.label}>
        <Input
          type="color"
          disabled={readOnly}
          value={typeof value === 'number' ? intToHex(value) : '#ffffff'}
          onChange={(e) => onField(component, field.path, parseInt(e.target.value.slice(1), 16))}
          className="h-7 text-xs w-16"
        />
      </Field>
    );
  }
  if (field.kind === 'asset-picker') {
    return (
      <AssetPickerField
        field={field}
        component={component}
        projectName={projectName}
        assets={assets}
        readOnly={readOnly}
        onField={onField}
      />
    );
  }
  return null;
}

function AssetPickerField({
  field, component, projectName, assets, readOnly, onField,
}: {
  field: FieldDescriptor;
  component: Component;
  projectName: string | null;
  assets: Asset[];
  readOnly: boolean;
  onField: (component: Component, path: string, value: unknown) => void;
}) {
  const [open, setOpen] = useState(false);
  const value = readField(component, field.path);
  const id = typeof value === 'string' && value.startsWith('asset:')
    ? value.slice('asset:'.length) : '';
  const currentAsset = id ? assets.find((a) => a.id === id) : undefined;
  return (
    <Field label={field.label}>
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={readOnly}
          onClick={() => setOpen((v) => !v)}
          className="h-7 text-[11px] flex-1 justify-start"
        >
          {currentAsset
            ? <span className="truncate">{currentAsset.name}</span>
            : (typeof value === 'string' && value)
              ? <span className="truncate text-slate-400">{value}</span>
              : <span className="text-slate-500">pick an image…</span>}
        </Button>
        {currentAsset && !readOnly && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-slate-500 hover:text-red-400"
            onClick={() => onField(component, field.path, '')}
            title="Clear"
          >
            <Trash2 size={11} />
          </Button>
        )}
      </div>
      {open && (
        <div className="mt-1 border border-slate-800 rounded-md bg-slate-950 p-1 max-h-64 overflow-y-auto">
          <AssetBrowser
            projectName={projectName}
            assets={assets}
            onAssetsChanged={() => { /* picker mode */ }}
            compact
            onPick={(a) => {
              onField(component, field.path, `asset:${a.id}`);
              setOpen(false);
            }}
          />
        </div>
      )}
    </Field>
  );
}

function intToHex(n: number): string {
  return '#' + n.toString(16).padStart(6, '0');
}

function ComponentMenu({
  x, y, onRemove, onClose, label,
}: {
  x: number; y: number;
  onRemove: () => void;
  onClose: () => void;
  label: string;
}) {
  return (
    <ContextMenu
      x={x}
      y={y}
      onClose={onClose}
      entries={[
        { type: 'item', label: `Remove ${label}`, sfSymbol: 'trash', danger: true, onSelect: onRemove },
      ]}
    />
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-2">
      <h3 className="text-[10px] uppercase tracking-widest text-slate-500 font-semibold mb-2">
        {title}
      </h3>
      {children}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block mb-1.5">
      <span className="text-slate-500 mr-2">{label}</span>
      {children}
    </label>
  );
}

function NumField({
  label, value, onChange, step = 0.1, min, max, disabled,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  disabled?: boolean;
}) {
  const [text, setText] = useState(String(value));
  React.useEffect(() => { setText(String(value)); }, [value]);
  return (
    <label className="flex items-center gap-1.5 text-xs">
      <span className="text-slate-500 w-14 shrink-0">{label}</span>
      <Input
        type="number"
        step={step}
        min={min}
        max={max}
        value={text}
        disabled={disabled}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(n);
        }}
        className="h-7 text-xs"
      />
    </label>
  );
}

function TagEditor({
  tags, onChange, readOnly,
}: {
  tags: string[];
  onChange: (next: string[]) => void;
  readOnly?: boolean;
}) {
  const [draft, setDraft] = useState('');
  return (
    <div>
      <div className="flex flex-wrap gap-1 mb-1.5">
        {tags.map((t) => (
          <span
            key={t}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-900/40 text-purple-200 text-[10px] font-mono"
          >
            {t}
            {!readOnly && (
              <button
                onClick={() => onChange(tags.filter((x) => x !== t))}
                className="text-purple-300 hover:text-red-300"
                title="Remove tag"
              >
                ×
              </button>
            )}
          </span>
        ))}
      </div>
      {!readOnly && (
        <div className="flex gap-1">
          <Input
            value={draft}
            placeholder="add tag"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && draft.trim()) {
                if (!tags.includes(draft.trim())) onChange([...tags, draft.trim()]);
                setDraft('');
              }
            }}
            className="h-6 text-xs"
          />
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              if (draft.trim() && !tags.includes(draft.trim())) onChange([...tags, draft.trim()]);
              setDraft('');
            }}
            className="h-6 text-xs"
          >
            <Plus size={11} />
          </Button>
        </div>
      )}
    </div>
  );
}
