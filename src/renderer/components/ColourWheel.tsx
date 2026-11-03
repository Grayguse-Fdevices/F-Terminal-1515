/** Colour wheel (hue = angle, saturation = radius) + lightness slider + hex field. */
import { useRef } from 'react';
import { hexToHsl, hslToHex, isHex } from '../../core/colour';

export function ColourWheel({ value, onChange, label, testid }: { value: string; onChange: (hex: string) => void; label: string; testid?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [h, s, l] = hexToHsl(value);
  const pick = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const rad = Math.min(1, Math.hypot(dx, dy) / (r.width / 2));
    const hue = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
    onChange(hslToHex(hue, rad, l === 0 || l === 1 ? 0.5 : l));
  };
  const angle = (h * Math.PI) / 180;
  return (
    <div className="cw" data-testid={testid}>
      <span className="cw-label">{label}</span>
      <div className="cw-wheel" ref={ref}
        onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); pick(e); }}
        onPointerMove={(e) => { if (e.buttons) pick(e); }}>
        <span className="cw-dot" style={{ left: `${50 + Math.cos(angle) * s * 50}%`, top: `${50 + Math.sin(angle) * s * 50}%`, background: value }} />
      </div>
      <input type="range" min={0} max={100} value={Math.round(l * 100)} aria-label={`${label} lightness`} className="cw-light"
        style={{ background: `linear-gradient(90deg, #000, ${hslToHex(h, s, 0.5)}, #fff)` }}
        onChange={(e) => onChange(hslToHex(h, s, Number(e.target.value) / 100))} />
      <input className="field cw-hex" value={value} spellCheck={false} data-testid={testid ? `${testid}-hex` : undefined}
        onChange={(e) => { const v = e.target.value.trim().toLowerCase(); if (isHex(v)) onChange(v); }} />
    </div>
  );
}
