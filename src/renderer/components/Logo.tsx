/**
 * GrayGuse wordmark (original, created for the beta).
 * A V-formation chevron (geese fly in V formation) + extended heavy wordmark.
 * Uses currentColor so it is red on the sign-in screens and white on the landing page.
 */
export function Logo({ subtitle = true, className }: { subtitle?: boolean; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 1000 240" role="img" aria-label="GrayGuse F-TERMINAL 1515" fill="currentColor">
      {/* V-formation chevrons */}
      <polygon points="0,30 52,30 112,100 52,170 0,170 60,100" />
      <polygon points="74,62 104,62 136,100 104,138 74,138 106,100" opacity="0.75" />
      <text x="160" y="160" fontFamily="GG Sans, Arial Black, sans-serif" fontWeight="900" fontSize="170"
        textLength="790" lengthAdjust="spacingAndGlyphs">GRAYGUSE</text>
      <text x="958" y="62" fontFamily="GG Sans, Arial, sans-serif" fontWeight="700" fontSize="34">®</text>
      {subtitle && (
        <g>
          <rect x="160" y="196" width="130" height="8" />
          <text x="555" y="218" textAnchor="middle" fontFamily="GG Sans, Arial, sans-serif" fontWeight="900" fontSize="44" letterSpacing="4">F-TERMINAL 1515</text>
          <rect x="820" y="196" width="130" height="8" />
        </g>
      )}
    </svg>
  );
}
