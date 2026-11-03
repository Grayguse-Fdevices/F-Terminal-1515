/** Compass rose with degree marks; rotates with the map. Click to reset north. */
export function Compass({ bearing, onReset }: { bearing: number; onReset: () => void }) {
  const b = ((bearing % 360) + 360) % 360;
  const ticks = Array.from({ length: 36 }, (_, i) => i * 10);
  return (
    <button className="compass" onClick={onReset} title="Click: north up" data-testid="compass">
      <svg viewBox="-60 -60 120 120">
        <g transform={`rotate(${-b})`}>
          <circle r="56" fill="rgba(0,0,0,0.75)" stroke="#fff" strokeWidth="1.5" />
          {ticks.map((t) => (
            <line key={t} x1="0" y1={t % 30 === 0 ? -56 : -56} x2="0" y2={t % 90 === 0 ? -44 : t % 30 === 0 ? -48 : -52} stroke="#fff" strokeWidth={t % 90 === 0 ? 2 : 1} transform={`rotate(${t})`} />
          ))}
          {ticks.filter((t) => t % 30 === 0 && t % 90 !== 0).map((t) => (
            <text key={t} x="0" y="-34" fill="#ddd" fontSize="9" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${t}) rotate(${-t} 0 -34)`} fontFamily="GG Sans, monospace">{t}</text>
          ))}
          {[['N', 0], ['E', 90], ['S', 180], ['W', 270]].map(([l, t]) => (
            <text key={l} x="0" y="-34" fill={l === 'N' ? '#ff3030' : '#fff'} fontSize="14" fontWeight="700" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${t}) rotate(${-Number(t)} 0 -34)`} fontFamily="GG Sans, monospace">{l}</text>
          ))}
          <polygon points="0,-24 6,0 0,-4 -6,0" fill="#ff3030" />
          <polygon points="0,24 6,0 0,4 -6,0" fill="#ddd" />
        </g>
        <text x="0" y="46" fill="#ffdc00" fontSize="11" fontWeight="700" textAnchor="middle" fontFamily="GG Sans, monospace">{String(Math.round(b) % 360).padStart(3, '0')}°</text>
      </svg>
    </button>
  );
}
