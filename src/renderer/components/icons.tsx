/** Application and status icons (original line-art, currentColor). */
import type { ReactElement, SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;
const S = (p: P & { children: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p} />
);

export const IconSpeaker = (p: P) => (<S {...p}><path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11M20.5 4a11 11 0 0 1 0 16" /></S>);
export const IconSpeakerX = (p: P) => (<S {...p}><path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor" /><path d="M16 9l5 6M21 9l-5 6" /></S>);
/** Wireless arcs; `level` 0-3 = number of arcs drawn solid. */
export const IconArcs = ({ level = 3, ...p }: P & { level?: number }) => (
  <S {...p}>
    <circle cx="5" cy="19" r="1.8" fill="currentColor" stroke="none" />
    <path d="M4 13a7 7 0 0 1 7 7" opacity={level >= 1 ? 1 : 0.2} />
    <path d="M4 8.5a11.5 11.5 0 0 1 11.5 11.5" opacity={level >= 2 ? 1 : 0.2} />
    <path d="M4 4a16 16 0 0 1 16 16" opacity={level >= 3 ? 1 : 0.2} />
  </S>
);
export const IconBluetooth = (p: P) => (<S {...p}><path d="M7 7l10 10-5 4V3l5 4L7 17" /></S>);
export const IconDrone = (p: P) => (
  <S {...p} strokeWidth={1.6}>
    <circle cx="5.5" cy="5.5" r="3.2" /><circle cx="18.5" cy="5.5" r="3.2" /><circle cx="5.5" cy="18.5" r="3.2" /><circle cx="18.5" cy="18.5" r="3.2" />
    <path d="M3.6 3.6l3.8 3.8M16.6 7.4l3.8-3.8M3.6 20.4l3.8-3.8M16.6 16.6l3.8 3.8" />
    <rect x="9" y="9" width="6" height="6" rx="1" fill="currentColor" /><path d="M7.5 7.5L9 9M16.5 7.5L15 9M7.5 16.5L9 15M16.5 16.5L15 15" />
  </S>
);
export const IconMap = (p: P) => (
  <S {...p} strokeWidth={1.6}>
    <path d="M3 8l5-2 4 2 4-2 5 2v13l-5-2-4 2-4-2-5 2z" /><path d="M8 6v13M16 6v13" />
    <path d="M12 1.5a3.4 3.4 0 0 1 3.4 3.4c0 2.6-3.4 6-3.4 6s-3.4-3.4-3.4-6A3.4 3.4 0 0 1 12 1.5z" fill="white" /><circle cx="12" cy="4.9" r="1.1" />
  </S>
);
export const IconSatellite = (p: P) => (
  <S {...p} strokeWidth={1.6}>
    <rect x="9" y="7" width="6" height="6" rx="1" transform="rotate(45 12 10)" fill="currentColor" />
    <path d="M3 4l4 4M6 1l4 4M14 13l4 4M17 10l4 4" /><path d="M2 7l5-5M13 16l5-5" />
    <path d="M14.5 19.5a5 5 0 0 0 5-5M14 23a9 9 0 0 0 9-9" />
  </S>
);
export const IconRadio = (p: P) => (
  <S {...p} strokeWidth={1.6}>
    <path d="M9 1v8" /><rect x="7" y="9" width="10" height="14" rx="1.5" fill="currentColor" />
    <rect x="9" y="11" width="6" height="3" fill="white" stroke="none" /><circle cx="12" cy="18.5" r="1.6" fill="white" stroke="none" />
  </S>
);
export const IconCamera = (p: P) => (
  <S {...p} strokeWidth={1.6}>
    <path d="M2 8h5l2-3h6l2 3h5v12H2z" fill="currentColor" /><circle cx="12" cy="13.5" r="4" fill="white" stroke="white" /><circle cx="12" cy="13.5" r="2.4" fill="currentColor" stroke="none" />
  </S>
);
export const IconSearch = (p: P) => (<S {...p}><circle cx="10" cy="10" r="6.5" /><path d="M15 15l7 7" strokeWidth={3} /></S>);
export const IconGlobe = (p: P) => (
  <S {...p} strokeWidth={1.5}><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2c3 3 3 17 0 20M12 2c-3 3-3 17 0 20M4 6.5h16M4 17.5h16" /></S>
);
export const IconText = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}><text x="12" y="18" textAnchor="middle" fontSize="17" fontWeight="900" fill="currentColor" fontFamily="GG Sans, Arial">Aa</text></svg>
);
export const IconPerson = (p: P) => (<S {...p}><circle cx="12" cy="7" r="4" fill="currentColor" /><path d="M3 22c0-5 4-8 9-8s9 3 9 8z" fill="currentColor" /></S>);
export const IconPlus = (p: P) => (<S {...p} strokeWidth={4}><path d="M12 5v14M5 12h14" /></S>);
export const IconHome = (p: P) => (<S {...p} strokeWidth={2.4}><path d="M3 11l9-8 9 8" /><path d="M5.5 9.5V21h5v-6h3v6h5V9.5" /></S>);
export const IconMoon = (p: P) => (<S {...p}><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" fill="currentColor" /></S>);
export const IconBattery = ({ level, ...p }: P & { level: number | null }) => (
  <svg viewBox="0 0 16 26" aria-hidden="true" {...p}>
    <rect x="5" y="0.5" width="6" height="2.5" fill="currentColor" />
    <rect x="1" y="3" width="14" height="22" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2" />
    {level !== null && Array.from({ length: 5 }, (_, i) => (
      <rect key={i} x="3.5" y={21 - i * 4} width="9" height="2.6" fill="currentColor" opacity={level >= (i + 0.5) * 20 ? 1 : 0.12} />
    ))}
  </svg>
);

export type IconComponent = (p: P) => ReactElement;
