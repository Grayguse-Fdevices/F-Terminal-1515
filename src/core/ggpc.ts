/** GRAYGUSE PC folder layout (created by the installer and verified at every start). */
export const GGPC_FOLDERS = [
  'downloads', 'use grayguse', 'RATEL', 'NAV', 'NAV/maps', 'NAV/elevation', 'NAV/routes',
  'medical', 'medical/Med Info', 'medical/logs', 'medical/exports',
  'photos', 'photos/edited', 'videos', 'procedures', 'survival', 'office', 'office/notes', 'articles',
] as const;

/** Well-known relative locations used by the applications. */
export const GG = {
  notes: 'office/notes',
  calculations: 'office/calculations.json',
  timers: 'office/timers.json',
  calendar: 'office/calendar.json',
  articles: 'articles',
  medInfo: 'medical/Med Info',
  medLogs: 'medical/logs',
  medExports: 'medical/exports',
  photos: 'photos',
  photosEdited: 'photos/edited',
  videos: 'videos',
  maps: 'NAV/maps',
  elevation: 'NAV/elevation',
  routes: 'NAV/routes',
  pois: 'NAV/poi.json',
  weatherCache: 'NAV/weather-cache.json',
} as const;

export type FileKind = 'dir' | 'pdf' | 'image' | 'raw' | 'video' | 'text' | 'map' | 'other';
const EXT: Record<string, FileKind> = {
  pdf: 'pdf',
  jpg: 'image', jpeg: 'image', png: 'image', webp: 'image', gif: 'image', bmp: 'image', avif: 'image',
  cr2: 'raw', cr3: 'raw', nef: 'raw', nrw: 'raw', arw: 'raw', srf: 'raw', sr2: 'raw', dng: 'raw', orf: 'raw', raf: 'raw', rw2: 'raw', pef: 'raw', srw: 'raw', '3fr': 'raw', iiq: 'raw',
  mp4: 'video', m4v: 'video', webm: 'video', mov: 'video', mkv: 'video', ogv: 'video',
  txt: 'text', md: 'text', csv: 'text', log: 'text', json: 'text',
  pmtiles: 'map', mbtiles: 'map',
};
export const extOf = (name: string) => (/\.([^.\\/]+)$/.exec(name)?.[1] ?? '').toLowerCase();
export const kindOf = (name: string, isDir: boolean): FileKind => (isDir ? 'dir' : EXT[extOf(name)] ?? 'other');

export interface FsEntry { name: string; path: string; kind: FileKind; ext: string; size: number; mtime: number }
export interface FsRoot { id: string; label: string; path: string; removable: boolean }
