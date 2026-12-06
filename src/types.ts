export interface ToolDef {
  name: string;
  category?: string;
  promptLine: string;
  parameters?: Record<string, unknown>;
  execute: (args: Record<string, unknown>, ctx?: unknown) => Promise<string> | string;
}
