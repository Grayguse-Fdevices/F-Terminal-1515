/** Application and status icons (original line-art, currentColor, kept inside a 2px safe margin). */
import type { ReactElement, SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;
const S = ({ children, ...p }: P & { children: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>{children}</svg>
);
const dim = (on: boolean) => (on ? 1 : 0.18);

/** 0..100 → 0..3 bars: ≤33 = 1, ≤66 = 2, >66 = 3 (0 = none). */
export function level3(pct: number | null | undefined): number {
  if (pct === null || pct === undefined || !Number.isFinite(pct) || pct <= 0) return 0;
  return pct <= 33 ? 1 : pct <= 66 ? 2 : 3;
}

export const IconSpeaker = ({ level = 3, muted = false, ...p }: P & { level?: number; muted?: boolean }) => (
  <S {...p}>
    <path d="M3 9.5h3.5L11 6v12l-4.5-3.5H3z" fill="currentColor" />
    {muted ? <path d="M15 9.5l5 5M20 9.5l-5 5" /> : (
      <>
        <path d="M14 10a3 3 0 0 1 0 4" opacity={dim(level >= 1)} />
        <path d="M16.5 8a6 6 0 0 1 0 8" opacity={dim(level >= 2)} />
        <path d="M19 6a9 9 0 0 1 0 12" opacity={dim(level >= 3)} />
      </>
    )}
  </S>
);
export const IconArcs = ({ level = 3, ...p }: P & { level?: number }) => (
  <S {...p}>
    <circle cx="5" cy="19" r="1.8" fill="currentColor" stroke="none" />
    <path d="M4 13.5a6.5 6.5 0 0 1 6.5 6.5" opacity={dim(level >= 1)} />
    <path d="M4 9a11 11 0 0 1 11 11" opacity={dim(level >= 2)} />
    <path d="M4 4.5A15.5 15.5 0 0 1 19.5 20" opacity={dim(level >= 3)} />
  </S>
);
export const IconBluetooth = (p: P) => (<S {...p}><path d="M7 7.5l10 9-5 4.5V3l5 4.5-10 9" /></S>);
export const IconDrone = (p: P) => (
  <S {...p} strokeWidth={1.6}>
    <circle cx="6" cy="6" r="3" /><circle cx="18" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="18" r="3" />
    <rect x="9.5" y="9.5" width="5" height="5" rx="1" fill="currentColor" /><path d="M8 8l1.5 1.5M16 8l-1.5 1.5M8 16l1.5-1.5M16 16l-1.5-1.5" />
  </S>
);
export const IconMap = (p: P) => (
  <S {...p} strokeWidth={1.6}><path d="M3 6.5l5.5-2 7 2 5.5-2v13l-5.5 2-7-2-5.5 2z" /><path d="M8.5 4.5v13M15.5 6.5v13" /></S>
);
/** Simple satellite: body with a solar panel either side. */
export const IconSatellite = (p: P) => (
  <S {...p} strokeWidth={1.8}>
    <rect x="9" y="8" width="6" height="8" fill="currentColor" />
    <rect x="2" y="9.5" width="5" height="5" /><rect x="17" y="9.5" width="5" height="5" />
    <path d="M7 12h2M15 12h2M12 8V5" />
  </S>
);
export const IconRadio = (p: P) => (
  <S {...p} strokeWidth={1.6}>
    <path d="M9 2v6" /><rect x="7" y="8" width="10" height="14" rx="1.5" fill="currentColor" />
    <rect x="9" y="10" width="6" height="3" fill="white" stroke="none" /><circle cx="12" cy="17.5" r="1.6" fill="white" stroke="none" />
  </S>
);
export const IconCamera = (p: P) => (
  <S {...p} strokeWidth={1.6}>
    <path d="M2.5 8h4.5l2-3h6l2 3h4.5v11.5h-19z" fill="currentColor" /><circle cx="12" cy="13.5" r="3.6" fill="white" stroke="white" /><circle cx="12" cy="13.5" r="2" fill="currentColor" stroke="none" />
  </S>
);
export const IconSearch = (p: P) => (<S {...p}><circle cx="10" cy="10" r="6" /><path d="M14.5 14.5l6 6" strokeWidth={3} /></S>);
export const IconGlobe = (p: P) => (
  <S {...p} strokeWidth={1.5}><circle cx="12" cy="12" r="9.5" /><path d="M2.5 12h19M12 2.5c3 3 3 16 0 19M12 2.5c-3 3-3 16 0 19M4.5 7h15M4.5 17h15" /></S>
);
export const IconText = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}><text x="12" y="17.5" textAnchor="middle" fontSize="14" fontWeight="700" fill="currentColor" fontFamily="GG Sans, monospace">Aa</text></svg>
);
export const IconPerson = (p: P) => (<S {...p}><circle cx="12" cy="7.5" r="4" fill="currentColor" /><path d="M3.5 21.5c0-5 3.8-8 8.5-8s8.5 3 8.5 8z" fill="currentColor" /></S>);
export const IconPlus = (p: P) => (<S {...p} strokeWidth={4}><path d="M12 5v14M5 12h14" /></S>);
export const IconBack = (p: P) => (<S {...p} strokeWidth={3}><path d="M15 4l-8 8 8 8" /></S>);
export const IconFolder = (p: P) => (<S {...p} strokeWidth={1.6}><path d="M2.5 6.5a1 1 0 0 1 1-1h6l2 2.5h9a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1h-17a1 1 0 0 1-1-1z" fill="currentColor" /></S>);
export const IconStar = (p: P) => (<S {...p} strokeWidth={1.6}><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.3L12 17.1l-5.7 3.1 1.2-6.3-4.7-4.4 6.4-.8z" fill="currentColor" /></S>);
export const IconDrive = (p: P) => (<S {...p} strokeWidth={1.6}><rect x="2.5" y="8" width="19" height="9" rx="1.5" /><circle cx="17.5" cy="12.5" r="1" fill="currentColor" /><path d="M5.5 12.5h7" /></S>);
export const IconClock = (p: P) => (<S {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></S>);
export const IconCalendar = (p: P) => (<S {...p} strokeWidth={1.7}><rect x="3" y="5" width="18" height="16" rx="1" /><path d="M3 10h18M8 3v4M16 3v4" /></S>);
export const IconCalc = (p: P) => (<S {...p} strokeWidth={1.7}><rect x="5" y="2.5" width="14" height="19" rx="1.5" /><rect x="8" y="5.5" width="8" height="3.5" /><path d="M8.5 13h.01M12 13h.01M15.5 13h.01M8.5 17h.01M12 17h.01M15.5 17h.01" strokeWidth={2.6} /></S>);
export const IconNote = (p: P) => (<S {...p} strokeWidth={1.7}><path d="M5 2.5h10l4 4v15H5z" /><path d="M15 2.5v4h4M8 11h8M8 14.5h8M8 18h5" /></S>);
export const IconRoute = (p: P) => (<S {...p} strokeWidth={1.8}><circle cx="5" cy="18" r="2.2" /><circle cx="19" cy="6" r="2.2" /><path d="M7 17c6-1 2-8 10-10" strokeDasharray="2.5 2.5" /></S>);
export const IconCloud = (p: P) => (<S {...p} strokeWidth={1.8}><path d="M7 18.5a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.5 1.5 4 4 0 0 1-.5 7.5z" /></S>);
export const IconFile = ({ label, ...p }: P & { label?: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}>
    <path d="M5 1.5h10l4.5 4.5v16.5H5z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M15 1.5V6h4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    {label && <><rect x="2.5" y="12" width="19" height="7" fill="currentColor" /><text x="12" y="17.6" textAnchor="middle" fontSize="5.6" fontWeight="700" fill="white" fontFamily="GG Sans, monospace">{label.slice(0, 4)}</text></>}
  </svg>
);
export const IconBattery = ({ level, ...p }: P & { level: number | null }) => (
  <svg viewBox="0 0 16 26" aria-hidden="true" {...p}>
    <rect x="5" y="0.5" width="6" height="2.5" fill="currentColor" />
    <rect x="1" y="3" width="14" height="22" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2" />
    {[0, 1, 2].map((i) => (
      <rect key={i} x="3.5" y={18.5 - i * 6.5} width="9" height="4.8" fill="currentColor" opacity={level !== null && level3(level) > i ? 1 : 0.12} />
    ))}
  </svg>
);

export type IconComponent = (p: P) => ReactElement;
