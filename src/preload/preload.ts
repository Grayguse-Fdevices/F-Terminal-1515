/** Narrow, typed bridge. The renderer has no Node.js access. */
import { contextBridge, ipcRenderer } from 'electron';
import type { FKeyEvent, GrayGuseApi } from '../core/ipcContract';

const api: GrayGuseApi = {
  auth: {
    state: () => ipcRenderer.invoke('auth:state'),
    provision: (u, p, k) => ipcRenderer.invoke('auth:provision', u, p, k),
    signIn: (u, p) => ipcRenderer.invoke('auth:signIn', u, p),
    signOut: () => ipcRenderer.invoke('auth:signOut'),
  },
  sys: {
    snapshot: () => ipcRenderer.invoke('sys:snapshot'),
    applyNight: () => ipcRenderer.invoke('sys:applyNight'),
    setQuiet: (on) => ipcRenderer.invoke('sys:setQuiet', on),
    setComsKilled: (k) => ipcRenderer.invoke('sys:setComsKilled', k),
    adapters: () => ipcRenderer.invoke('sys:adapters'),
    quit: () => ipcRenderer.invoke('sys:quit'),
  },
  radio: {
    select: (band, ch) => ipcRenderer.invoke('radio:select', band, ch),
    ptt: (down) => ipcRenderer.invoke('radio:ptt', down),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    set: (s) => ipcRenderer.invoke('settings:set', s),
  },
  log: (level, message) => ipcRenderer.send('log', level, message),
  onFKey: (cb) => {
    const h = (_e: unknown, ev: FKeyEvent) => cb(ev);
    ipcRenderer.on('gg:fkey', h);
    return () => { ipcRenderer.removeListener('gg:fkey', h); };
  },
  onFocusLost: (cb) => {
    const h = () => cb();
    ipcRenderer.on('gg:focus-lost', h);
    return () => { ipcRenderer.removeListener('gg:focus-lost', h); };
  },
};

contextBridge.exposeInMainWorld('grayguse', api);
