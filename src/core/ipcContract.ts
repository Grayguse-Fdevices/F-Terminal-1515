/** Typed contract between the renderer (UI) and the main process. Types only. */
import type { FKey, FKeyPhase } from './fkeys';
import type { Reading, SystemSnapshot } from './status';
import type { Settings } from './settings';
import type { FsEntry, FsRoot } from './ggpc';
import type { MedLog, MedLogSummary } from './medical';
import type { LlmChunk, LlmMessage, LlmStatus } from './llm';
import type { RadioSelection } from './radio/common';
import type { RxSegment } from '../hal/interfaces';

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
export interface ComsKillResult { killed: boolean; details: string[] }
export interface AdapterSummary { status: string; uav: string; radio: string; sat: string; platform: string; pcRoot: string; beta: true }
export interface FKeyEvent { key: FKey; phase: FKeyPhase; repeat: boolean }
export interface WeatherResult { source: 'live' | 'cache'; fetchedAt: number; lat: number; lon: number; data: unknown; error?: string }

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
    setComsKilled(killed: boolean): Promise<ComsKillResult>;
    adapters(): Promise<AdapterSummary>;
    quit(): Promise<void>;
  };
  radio: {
    select(sel: RadioSelection): Promise<void>;
    ptt(down: boolean): Promise<void>;
    morse(morse: string, timeline: Array<[boolean, number]>): Promise<void>;
    onRx(cb: (s: RxSegment) => void): () => void;
  };
  fs: {
    roots(): Promise<FsRoot[]>;
    list(dir: string): Promise<FsEntry[]>;
    readText(p: string): Promise<string | null>;
    writeText(p: string, text: string): Promise<void>;
    readBinary(p: string): Promise<Uint8Array>;
    readRange(p: string, offset: number, length: number): Promise<Uint8Array>;
    writeBinary(p: string, data: Uint8Array): Promise<void>;
    remove(p: string): Promise<void>;
    copyInto(src: string, destDir: string): Promise<string>;
    search(q: string, under?: string): Promise<FsEntry[]>;
  };
  medical: {
    unlock(encryptionKey: string): Promise<boolean>;
    lock(): Promise<void>;
    isUnlocked(): Promise<boolean>;
    list(): Promise<MedLogSummary[]>;
    get(id: string): Promise<MedLog | null>;
    save(log: MedLog): Promise<MedLog>;
    remove(id: string): Promise<void>;
    exportPdf(id: string): Promise<string>;
  };
  llm: {
    detect(): Promise<LlmStatus>;
    start(model: string): Promise<LlmStatus>;
    stop(): Promise<void>;
    chat(id: number, messages: LlmMessage[]): void;
    abort(id: number): void;
    onStatus(cb: (s: LlmStatus) => void): () => void;
    onChunk(cb: (c: LlmChunk) => void): () => void;
  };
  nav: {
    weather(lat: number, lon: number): Promise<WeatherResult>;
    elevation(points: Array<{ lat: number; lon: number }>): Promise<Array<number | null>>;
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
