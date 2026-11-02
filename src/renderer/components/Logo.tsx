/**
 * GrayGuse wordmark (original). V-formation chevrons + extended heavy wordmark + small ®.
 * Lettering is fixed artwork (Inter), independent of the interface font.
 */
export function Logo({ subtitle = true, className }: { subtitle?: boolean; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 1000 240" role="img" aria-label="GrayGuse F-TERMINAL 1515" fill="currentColor">
      <polygon points="0,30 52,30 112,100 52,170 0,170 60,100" />
      <polygon points="74,62 104,62 136,100 104,138 74,138 106,100" opacity="0.75" />
      <text x="160" y="160" fontFamily="GG Logo, Arial Black, sans-serif" fontWeight="900" fontSize="170"
        textLength="780" lengthAdjust="spacingAndGlyphs">GRAYGUSE</text>
      <text x="946" y="74" fontFamily="GG Logo, Arial, sans-serif" fontWeight="700" fontSize="30">®</text>
      {subtitle && (
        <text x="550" y="218" textAnchor="middle" fontFamily="GG Logo, Arial, sans-serif" fontWeight="900" fontSize="44" letterSpacing="4">F-TERMINAL 1515</text>
      )}
    </svg>
  );
}
