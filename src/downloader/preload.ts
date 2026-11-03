import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('dl', {
  info: () => ipcRenderer.invoke('info'),
  free: (p: string) => ipcRenderer.invoke('free', p),
  choose: () => ipcRenderer.invoke('choose'),
  open: (p: string) => ipcRenderer.invoke('open', p),
  start: (o: unknown) => ipcRenderer.invoke('start', o),
  stop: () => ipcRenderer.invoke('stop'),
  onProgress: (cb: (p: unknown) => void) => ipcRenderer.on('progress', (_e, p) => cb(p)),
  onLog: (cb: (m: string) => void) => ipcRenderer.on('log', (_e, m) => cb(m)),
});
