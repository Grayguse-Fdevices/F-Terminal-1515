/** Typed contract between the renderer (UI) and the main process. Types only. */
import type { FKey, FKeyPhase } from './fkeys';
import type { Reading, SystemSnapshot } from './status';
import type { Settings } from './settings';

export interface SessionInfo { userNumber: number; startedAt: number; rights: string[] }

export interface AuthState {
  db: 'ok' | 'missing' | 'corrupt';
  session: SessionInfo | null;
  attemptsRemaining: number;
}

export type SignInResponse =
  | { ok: true; session: SessionInfo }
  | { ok: false; error: 'USER NOT FOUND' | 'INCORRECT PASSWORD' | 'NOT PROVISIONED'; attemptsRemaining: number; terminate: boolean };

export type ProvisionResponse = { ok: true } | { ok: false; error: string };

export interface NightResult { brightness: string; volume: string }
export interface QuietResult { systemMuted: boolean; uav: string; leds: string }

export interface AdapterSummary { status: string; uav: string; radio: string; sat: string; platform: string; beta: true }

export interface FKeyEvent { key: FKey; phase: FKeyPhase; repeat: boolean }

export interface GrayGuseApi {
  auth: {
    state(): Promise<AuthState>;
    provision(username: string, password: string, encryptionKey: string): Promise<ProvisionResponse>;
    signIn(username: string, password: string): Promise<SignInResponse>;
    signOut(): Promise<void>;
  };
  sys: {
    snapshot(): Promise<SystemSnapshot>;
    applyNight(): Promise<NightResult>;
    setQuiet(on: boolean): Promise<QuietResult>;
    setComsKilled(killed: boolean): Promise<{ killed: boolean; blockedRequests: number }>;
    adapters(): Promise<AdapterSummary>;
    quit(): Promise<void>;
  };
  radio: {
    select(band: 'UHF' | 'VHF' | 'HF', channel: number): Promise<void>;
    ptt(down: boolean): Promise<void>;
  };
  settings: {
    get(): Promise<Settings>;
    set(s: Settings): Promise<Settings>;
  };
  log(level: 'info' | 'warn' | 'error', message: string): void;
  onFKey(cb: (e: FKeyEvent) => void): () => void;
  onFocusLost(cb: () => void): () => void;
}

export type { Reading };
