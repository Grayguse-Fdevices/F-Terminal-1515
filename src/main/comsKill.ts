/**
 * F3 – Communications disconnect (beta scope, approved):
 * terminates and blocks only connections made by GrayGuse itself (all Electron
 * sessions: UI, weather, future browser tabs, LLM HTTP calls) and disconnects
 * GrayGuse-managed device links. Windows network adapters are NOT touched.
 * The Linux build will extend this to a machine-wide kill switch.
 */
import { app, session, type Session } from 'electron';

const NET = /^(https?|wss?|ftp):/i; // custom ggapp:/ggfile: (local) are never blocked
const LOCAL = /^(https?|wss?):\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//i;

export class ComsKill {
  killed = false;
  blocked = 0;
  private hooked = new Set<Session>();
  /** Sessions where even localhost is blocked while killed (the Internet Browser). */
  private strict = new WeakSet<Session>();
  /** Extra per-session request filter (true = cancel) applied at all times. */
  private extra = new WeakMap<Session, (url: string) => boolean>();

  install() {
    this.hook(session.defaultSession);
    app.on('session-created', (s) => this.hook(s));
  }

  /** Register a session with stricter rules (one onBeforeRequest listener per session, so filters live here). */
  configure(s: Session, opts: { strict?: boolean; filter?: (url: string) => boolean }) {
    if (opts.strict) this.strict.add(s);
    if (opts.filter) this.extra.set(s, opts.filter);
    this.hook(s);
  }

  private hook(s: Session) {
    if (this.hooked.has(s)) return;
    this.hooked.add(s);
    s.webRequest.onBeforeRequest((details, cb) => {
      // Local services (e.g. a local LLM on 127.0.0.1) are not external communications – except in strict sessions.
      const killedHit = this.killed && NET.test(details.url) && (this.strict.has(s) || !LOCAL.test(details.url));
      if (killedHit) this.blocked += 1;
      cb({ cancel: killedHit || (this.extra.get(s)?.(details.url) ?? false) });
    });
  }

  set(killed: boolean) {
    this.killed = killed;
    if (killed) {
      this.blocked = 0;
      // Drop open sockets held by GrayGuse sessions.
      for (const s of this.hooked) void s.closeAllConnections?.();
    }
  }
}
