/**
 * Placeholder for modules not yet implemented in Milestone 1. It documents the planned
 * three-panel content and includes a working-notes field that demonstrates state preservation.
 */
import { useState } from 'react';
import type { AppId } from '../../core/apps';
import { AppFrame, type AppProps } from '../shell/AppFrame';
import { APPS } from './registry';

const PLAN: Partial<Record<AppId, { main: string; side: string[]; bottom: string }>> = {
  uav: { main: 'Camera view with essential flight controls and flight information.', side: ['Link & aircraft selection', 'Camera / gimbal settings', 'Advanced flight parameters'], bottom: 'Telemetry detail, warnings and control reference. No real drone hardware is connected in the beta; no commands are transmitted.' },
  maps: { main: 'Offline map (NSW & QLD, 300 km inland from the coast) with navigation and saved locations.', side: ['Map layers / imagery source', 'Saved locations', 'Weather (current vs cached clearly marked)'], bottom: 'Coordinates, scale and data-source information.' },
  sat: { main: 'Satellite systems viewer with locally stored reference content.', side: ['Constellation / receiver settings', 'Stored information'], bottom: 'Hardware reception and tracking are deferred in the beta.' },
  image: { main: 'Image viewer and editor: crop, rotate, exposure, contrast, export. RAW support under investigation.', side: ['Adjustments', 'Export format', 'Source (SD card / removable media)'], bottom: 'Image metadata and edit history.' },
  lookup: { main: 'Searchable local procedures & reference database, with optional local LLM from AI media (USB).', side: ['Search filters', 'LLM: insert AI media / status'], bottom: 'Works as a reference database without any LLM.' },
  browser: { main: 'Basic browser, up to 10 tabs, no GrayGuse-managed history.', side: ['Tabs', 'CLOSE BROWSER'], bottom: 'WARNING: INSECURE DURING OPERATIONS. Not suitable for operational use.' },
  office: { main: 'Calendar, Calculator, Notepad, Stopwatch.', side: ['Tool selection', 'Stopwatch / timer controls'], bottom: 'The Office timer appears in the status bar.' },
  medical: { main: 'Medical log entry, viewing, editing and export (encrypted with the user encryption key).', side: ['Unlock with encryption key', 'Patients / entries', 'Export'], bottom: 'Not a certified medical-record system.' },
};

export function makePlaceholder(id: AppId) {
  return function Placeholder({ slots }: AppProps) {
    const def = APPS.find((a) => a.id === id)!;
    const plan = PLAN[id];
    const [notes, setNotes] = useState('');
    return (
      <AppFrame
        slots={slots}
        title={def.title}
        icon={<def.Icon />}
        main={
          <div className="main-body" data-testid={`app-${id}`}>
            <h1><def.Icon />{def.title}</h1>
            <p><span className="tag amber">MODULE NOT YET IMPLEMENTED – BETA MILESTONE 1</span></p>
            <p>Planned main view: {plan?.main}</p>
            <p style={{ fontSize: '1.4rem', color: '#bbb' }}>Working notes (kept while you switch applications):</p>
            <textarea className="field" rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} data-testid={`notes-${id}`} />
          </div>
        }
        side={<><h3>Planned settings & information</h3><ul>{plan?.side.map((s) => <li key={s}>{s}</li>)}</ul></>}
        bottom={<div>{plan?.bottom}</div>}
      />
    );
  };
}
