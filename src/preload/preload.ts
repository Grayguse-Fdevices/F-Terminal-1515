/** Narrow, typed bridge. The renderer has no Node.js access. */
import { contextBridge, ipcRenderer } from 'electron';
import type { GrayGuseApi } from '../core/ipcContract';

const inv = (ch: string, ...a: unknown[]) => ipcRenderer.invoke(ch, ...a);
function on<T>(ch: string, cb: (v: T) => void): () => void {
  const h = (_e: unknown, v: T) => cb(v);
  ipcRenderer.on(ch, h);
  return () => { ipcRenderer.removeListener(ch, h); };
}

const api: GrayGuseApi = {
  auth: {
    state: () => inv('auth:state'),
    provision: (u, p, k) => inv('auth:provision', u, p, k),
    signIn: (u, p) => inv('auth:signIn', u, p),
    signOut: () => inv('auth:signOut'),
  },
  sys: {
    snapshot: () => inv('sys:snapshot'),
    applyNight: () => inv('sys:applyNight'),
    setQuiet: (on) => inv('sys:setQuiet', on),
    setComsKilled: (k) => inv('sys:setComsKilled', k),
    adapters: () => inv('sys:adapters'),
    quit: () => inv('sys:quit'),
    setVolume: (l) => inv('sys:setVolume', l),
    setMute: (m) => inv('sys:setMute', m),
    setBrightness: (l) => inv('sys:setBrightness', l),
    setRadio: (k, on) => inv('sys:setRadio', k, on),
    power: (a) => inv('sys:power', a),
    info: () => inv('sys:info'),
  },
  users: {
    list: () => inv('users:list'),
    create: (u, p, k, a) => inv('users:create', u, p, k, a),
  },
  shared: {
    status: () => inv('shared:status'),
    initContacts: (k) => inv('shared:initContacts', k),
  },
  contacts: {
    unlock: (k) => inv('contacts:unlock', k),
    lock: () => inv('contacts:lock'),
    get: () => inv('contacts:get'),
    save: (d) => inv('contacts:save', d),
  },
  prefs: {
    get: () => inv('prefs:get'),
    set: (p) => inv('prefs:set', p),
  },
  radio: {
    select: (sel) => inv('radio:select', sel),
    ptt: (down) => inv('radio:ptt', down),
    morse: (m, t) => inv('radio:morse', m, t),
    onRx: (cb) => on('gg:radio-rx', cb),
  },
  fs: {
    roots: () => inv('fs:roots'),
    list: (d) => inv('fs:list', d),
    readText: (p) => inv('fs:readText', p),
    writeText: (p, t) => inv('fs:writeText', p, t),
    readBinary: (p) => inv('fs:readBinary', p),
    readRange: (p, o, l) => inv('fs:readRange', p, o, l),
    writeBinary: (p, d) => inv('fs:writeBinary', p, d),
    remove: (p) => inv('fs:remove', p),
    copyInto: (s, d) => inv('fs:copyInto', s, d),
    search: (q, u) => inv('fs:search', q, u),
  },
  medical: {
    unlock: (k) => inv('med:unlock', k),
    lock: () => inv('med:lock'),
    isUnlocked: () => inv('med:isUnlocked'),
    list: () => inv('med:list'),
    get: (id) => inv('med:get', id),
    save: (log) => inv('med:save', log),
    remove: (id) => inv('med:remove', id),
    exportPdf: (id) => inv('med:exportPdf', id),
  },
  llm: {
    detect: () => inv('llm:detect'),
    start: (m) => inv('llm:start', m),
    stop: () => inv('llm:stop'),
    chat: (id, msgs) => ipcRenderer.send('llm:chat', id, msgs),
    abort: (id) => ipcRenderer.send('llm:abort', id),
    onStatus: (cb) => on('gg:llm-status', cb),
    onChunk: (cb) => on('gg:llm-chunk', cb),
  },
  nav: {
    weather: (lat, lon) => inv('nav:weather', lat, lon),
    elevation: (pts) => inv('nav:elevation', pts),
  },
  settings: {
    get: () => inv('settings:get'),
    set: (s) => inv('settings:set', s),
  },
  log: (level, message) => ipcRenderer.send('log', level, message),
  onFKey: (cb) => on('gg:fkey', cb),
  onFocusLost: (cb) => on('gg:focus-lost', () => cb()),
};

contextBridge.exposeInMainWorld('grayguse', api);
