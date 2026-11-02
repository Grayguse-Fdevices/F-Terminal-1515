/** Shared LLM types and the AI-media layout. */
export const AI_DIR = 'GRAYGUSE_AI';
export type LlmPhase = 'no-media' | 'ready' | 'starting' | 'running' | 'error';
export interface LlmStatus {
  phase: LlmPhase;
  mediaPath: string | null;
  runtime: string | null;
  models: string[];
  model: string | null;
  detail: string;
}
export interface LlmMessage { role: 'system' | 'user' | 'assistant'; content: string }
export interface LlmChunk { id: number; text?: string; reasoning?: string; done?: boolean; error?: string }

/** Split Qwen-style "<think>…</think>" reasoning from the visible answer (streaming-safe). */
export function splitThinking(raw: string): { reasoning: string; answer: string } {
  const open = raw.indexOf('<think>');
  if (open < 0) return { reasoning: '', answer: raw };
  const close = raw.indexOf('</think>', open);
  if (close < 0) return { reasoning: raw.slice(open + 7), answer: raw.slice(0, open) };
  return { reasoning: raw.slice(open + 7, close), answer: (raw.slice(0, open) + raw.slice(close + 8)).replace(/^\s+/, '') };
}
