/** Map search box: place name (all Australia), lat/long or grid reference. Enter jumps to the first hit. */
import { useState } from 'react';
import { mapSearch, type SearchHit } from '../../../core/placeSearch';
import { useUi } from '../../store';

export function MapSearch({ onGo, centre }: { onGo: (h: SearchHit) => void; centre: () => { lat: number; lon: number } | undefined }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [open, setOpen] = useState(false);
  const run = (v: string) => { setQ(v); setHits(v.trim().length >= 2 ? mapSearch(v, centre()) : []); setOpen(true); };
  const go = (h: SearchHit) => { onGo(h); setOpen(false); setQ(h.label); };
  return (
    <span className="map-search">
      <input className="field" value={q} placeholder="Search place, lat/long or GR" spellCheck={false} data-testid="map-search"
        onChange={(e) => run(e.target.value)} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { if (hits[0]) go(hits[0]); else useUi.getState().toast('NO MATCH – TRY A LARGER PLACE, LAT/LONG OR GR', 'warn'); }
          if (e.key === 'Escape') setOpen(false);
        }} />
      {open && hits.length > 0 && (
        <ul className="map-search-hits" data-testid="map-search-results">
          {hits.map((h, i) => (
            <li key={`${h.label}-${i}`}><button onMouseDown={(e) => { e.preventDefault(); go(h); }} data-testid="map-search-hit"><b>{h.label}</b><span>{h.detail}</span></button></li>
          ))}
        </ul>
      )}
    </span>
  );
}
