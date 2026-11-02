/**
 * Clearly defined storage locations.
 *  Windows: data  %APPDATA%\GrayGuse        (users.json, settings.json)
 *           logs  %LOCALAPPDATA%\GrayGuse\logs
 *  Linux:   data  $XDG_CONFIG_HOME/GrayGuse  logs  <data>/logs
 *  Override everything with GRAYGUSE_DATA_DIR (used by tests).
 */
import path from 'node:path';
import { app } from 'electron';

export function resolvePaths() {
  const override = process.env.GRAYGUSE_DATA_DIR;
  const data = override ?? app.getPath('userData');
  const logs = override
    ? path.join(override, 'logs')
    : process.platform === 'win32' && process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, 'GrayGuse', 'logs')
      : path.join(data, 'logs');
  return { data, logs, users: path.join(data, 'users.json'), settings: path.join(data, 'settings.json') };
}

export function resourcePath(name: string): string {
  return app.isPackaged ? path.join(process.resourcesPath, name) : path.join(app.getAppPath(), 'resources', name);
}
