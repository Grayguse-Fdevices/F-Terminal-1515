/**
 * Coms: radio type selection (UHF / VHF / HF) → tuner, channel information, push-to-talk,
 * Morse transmit + live transcription (simulated loopback), export to Office notes.
 * NOTHING IS TRANSMITTED IN THE BETA.
 */
import { useEffect, useRef, useState } from 'react';
import { AppFrame, type AppProps } from '../shell/AppFrame';
import { IconRadio } from '../components/icons';
import { BigBoxes, SpinField, SubHeader } from '../components/ui';
import { pcPath, joinPath, userTag, useUi } from '../store';
import { api } from '../api';
import { ptt, pttDown, pttUp, txBlockedReason } from '../fkeyDispatch';
import { UHF_CHANNELS, UHF_MAX, UHF_MIN, uhfChannel } from '../../core/radio/uhf';
import { VHF_ENTRIES, vhfFind, vhfTuneMhz } from '../../core/radio/vhf';
import { HF_MAX_KHZ, HF_MIN_KHZ, HF_PRESETS, clampHf, hfPreset, type HfMode } from '../../core/radio/hf';
import { fmtWavelength, type RadioBand, type RadioSelection } from '../../core/radio/common';
import { decodeMorse, encodeMorse, looksLikeMorse, morseTimeline, unitMs } from '../../core/morse';
import { serialiseNote, dtgZ, safeFileName } from '../../core/notes';
import { SEC_OFFICIAL } from '../../core/security';
import { fmtDateUtc, fmtHhmmUtc } from '../../core/time';
import { GG } from '../../core/ggpc';
import type { RxSegment } from '../../hal/interfaces';
import { fmtKhz, hfSelection, noteName, uhfSelection, vhfSelection } from './comsModel';
import { useWlanPage } from './coms/WlanPage';
import { useEthernetPage } from './coms/EthernetPage';
import { useBluetoothPage } from './coms/BluetoothPage';
import { useCellularPage } from './coms/CellularPage';
import { useSignalPage } from './coms/SignalPage';
import { RadioInterfacePanel, useRadioIo } from './coms/RadioInterface';
import { radioUsb } from '../radioUsb';

type View = 'select' | 'radio' | 'wlan' | 'cellular' | 'ethernet' | 'bluetooth' | 'signal';
const CONNS: Array<[View, string]> = [['select', 'Radio UHF/VHF/HF'], ['wlan', 'WLAN'], ['cellular', 'Cellular'], ['ethernet', 'Ethernet'], ['bluetooth', 'Bluetooth'], ['signal', 'Signal messaging']];
const p2 = (n: number) => String(n).padStart(2, '0');

interface Line { id: number; at: number; channel: string; kind: 'voice-text' | 'morse' | 'translation' | 'tx' | 'rx-voice' | 'tx-voice'; text: string; simulated: boolean }
let lineId = 1;

/** Morse sidetone playback (Coms may use normal speaker output). Returns a stop function. */
function playSidetone(timeline: Array<[boolean, number]>, unit: number, onEnd: (aborted: boolean) => void): () => void {
  let ctx: AudioContext | null = null;
  let done = false;
  const total = timeline.reduce((s, [, u]) => s + u * unit, 0);
  const end = setTimeout(() => { if (!done) { done = true; void ctx?.close(); onEnd(false); } }, total + 50);
  if (!useUi.getState().quiet) {
    try {
      ctx = new AudioContext();
      const osc = ctx.createOscillator(); const g = ctx.createGain();
      osc.frequency.value = 700; g.gain.value = 0;
      osc.connect(g).connect(ctx.destination);
      let t = ctx.currentTime + 0.02;
      for (const [on, u] of timeline) {
        const dur = (u * unit) / 1000;
        if (on) { g.gain.setValueAtTime(0.08, t); g.gain.setValueAtTime(0, t + dur); }
        t += dur;
      }
      osc.start(); osc.stop(t + 0.05);
    } catch { /* audio unavailable – silent */ }
  }
  return () => { if (!done) { done = true; clearTimeout(end); void ctx?.close(); onEnd(true); } };
}

export function Coms({ slots, active }: AppProps) {
  const [view, setView] = useState<View>('select');
  const [band, setBand] = useState<RadioBand>('UHF');
  const [uhf, setUhf] = useState(11);
  const [vhf, setVhf] = useState(() => VHF_ENTRIES.findIndex((e) => e.designator === '16'));
  const [hf, setHf] = useState(8291);
  const [hfMode, setHfMode] = useState<HfMode>('USB');
  const [lines, setLines] = useState<Line[]>([]);
  const io = useRadioIo();
  // USB radio: every received / transmitted clip becomes a transcript line (and goes to the FT1515 overview).
  useEffect(() => radioUsb.onClip((c) => {
    const sel = useUi.getState().coms;
    const channel = sel?.label ?? 'RADIO';
    const text = c.error ? `[${c.error}]` : c.text || '[no speech recognised]';
    setLines((l) => [...l, { id: lineId++, at: c.at, channel, kind: c.dir === 'RX' ? 'rx-voice' : 'tx-voice', text: `${c.dir} ${c.seconds.toFixed(1)} s: ${text}`, simulated: false }]);
    void api.radioLog.add({ at: c.at, dir: c.dir, band: sel?.band ?? '', channel, text: c.error ? '' : c.text, seconds: c.seconds }).catch(() => {});
  }), []);
  const [noteFile, setNoteFile] = useState<string | null>(null);
  const [morseText, setMorseText] = useState('');
  const [wpm, setWpm] = useState(15);
  const [sending, setSending] = useState(false);
  const stopTx = useRef<(() => void) | null>(null);
  const pttState = useUi((s) => s.ptt);
  const killed = useUi((s) => s.comsKilled);
  const quiet = useUi((s) => s.quiet);
  const txBox = useRef<HTMLDivElement>(null);

  const back = () => setView('select');
  const wlanPage = useWlanPage(active && view === 'wlan', back);
  const ethPage = useEthernetPage(active && view === 'ethernet', back);
  const btPage = useBluetoothPage(active && view === 'bluetooth', back);
  const cellPage = useCellularPage(view === 'cellular', active, back);
  const signalPage = useSignalPage(active && view === 'signal', back);
  const page = view === 'wlan' ? wlanPage : view === 'ethernet' ? ethPage : view === 'bluetooth' ? btPage : view === 'cellular' ? cellPage : view === 'signal' ? signalPage : null;

  const selection = (b: RadioBand): RadioSelection => (b === 'UHF' ? uhfSelection(uhf) : b === 'VHF' ? vhfSelection(vhf) : hfSelection(hf, hfMode));

  // Tune whenever the visible radio page's value changes.
  useEffect(() => {
    if (view !== 'radio') return;
    const sel = selection(band);
    useUi.getState().set({ coms: sel });
    void api.radio.select(sel).catch(() => { /* signed out */ });
  }, [view, band, uhf, vhf, hf, hfMode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Received segments (simulated loopback today; hardware adapters later).
  useEffect(() => api.radio.onRx((s: RxSegment) => {
    setLines((l) => [...l, { id: lineId++, at: s.at, channel: s.channel, kind: s.kind, text: s.content, simulated: s.simulated }]);
  }), []);
  useEffect(() => { txBox.current?.scrollTo(0, txBox.current.scrollHeight); }, [lines]);
  // Quiet or coms kill stops an in-progress Morse transmission.
  useEffect(() => { if ((quiet || killed) && stopTx.current) stopTx.current(); }, [quiet, killed]);

  const openBand = (b: RadioBand) => { setBand(b); setView('radio'); };

  const transmitMorse = () => {
    const why = txBlockedReason();
    if (why) { useUi.getState().toast(`MORSE: ${why}`, 'warn'); return; }
    const { morse, unsupported } = encodeMorse(morseText);
    if (!morse) { useUi.getState().toast('MORSE: NOTHING TO SEND', 'warn'); return; }
    if (unsupported.length) useUi.getState().toast(`MORSE: SKIPPED ${unsupported.join(' ')}`, 'warn');
    const timeline = morseTimeline(morse);
    const unit = unitMs(wpm);
    const sel = useUi.getState().coms!;
    setSending(true);
    setLines((l) => [...l, { id: lineId++, at: Date.now(), channel: sel.label, kind: 'tx', text: `TX ${morseText.toUpperCase()}`, simulated: true }]);
    ptt.press();
    // Keying starts after the 500 ms WAIT.
    const startT = setTimeout(() => {
      stopTx.current = playSidetone(timeline, unit, (aborted) => {
        stopTx.current = null;
        setSending(false);
        if (aborted) { ptt.abort(); useUi.getState().toast('MORSE STOPPED', 'warn'); return; }
        ptt.release();
        void api.radio.morse(morse, timeline.map(([on, u]) => [on, u * unit] as [boolean, number])).catch((e) => useUi.getState().toast(`MORSE: ${String(e)}`, 'error'));
      });
    }, 500);
    stopTx.current = () => { clearTimeout(startT); ptt.abort(); setSending(false); stopTx.current = null; };
  };

  const translate = () => {
    setLines((l) => {
      const out: Line[] = [];
      l.forEach((x, i) => {
        out.push(x);
        const next = l[i + 1];
        if (x.kind === 'morse' && looksLikeMorse(x.text) && next?.kind !== 'translation') {
          out.push({ id: lineId++, at: x.at, channel: x.channel, kind: 'translation', text: decodeMorse(x.text), simulated: x.simulated });
        }
      });
      return out;
    });
  };

  const transcriptText = () => lines.map((x) => {
    const t = `${fmtHhmmUtc(new Date(x.at))}Z ${x.channel}`;
    if (x.kind === 'translation') return `    = ${x.text}`;
    if (x.kind === 'tx') return `${t} ${x.text}`;
    return `${t}${x.simulated ? ' [SIM RX]' : ' RX'} ${x.kind === 'morse' ? 'MORSE ' : ''}${x.text}`;
  }).join('\n');

  const exportNote = async (update: boolean) => {
    const sel = useUi.getState().coms;
    if (!sel) { useUi.getState().toast('EXPORT: NO CHANNEL', 'warn'); return; }
    const now = new Date();
    let file = noteFile;
    let created = dtgZ(now);
    if (!update || !file) {
      const name = safeFileName(noteName(sel, fmtDateUtc(now), fmtHhmmUtc(now), userTag()));
      file = joinPath(pcPath(GG.notes), `${name}.txt`);
    } else {
      const prev = await api.fs.readText(file);
      created = /CREATED: (.*)/.exec(prev ?? '')?.[1] ?? created;
    }
    const title = file.split(/[\\/]/).pop()!.replace(/\.txt$/, '');
    await api.fs.writeText(file, serialiseNote({ marking: SEC_OFFICIAL, title, created, updated: dtgZ(now), user: userTag(), body: transcriptText() }));
    setNoteFile(file);
    useUi.getState().toast(`${update ? 'NOTE UPDATED' : 'NOTE SAVED'}: ${title}`, 'info');
  };

  // ---------- radio page parts ----------
  const cur = view === 'radio' ? selection(band) : null;
  const tuner = () => {
    if (band === 'UHF') {
      const c = uhfChannel(uhf)!;
      return { field: (
        <SpinField testid="tune" value={`CH${p2(uhf)}`} width="16rem" invalid={c.emergency}
          onCommit={(t) => { const n = parseInt(t.replace(/\D/g, ''), 10); if (n >= UHF_MIN && n <= UHF_MAX) setUhf(n); else useUi.getState().toast('UHF: ENTER CH1–CH80', 'warn'); }}
          onStep={(d) => setUhf((v) => Math.min(UHF_MAX, Math.max(UHF_MIN, v + d)))} />
      ), rows: [['Frequency', `${c.mhz.toFixed(4)} MHz`], ['Use', c.use], ['Bandwidth', c.bandwidth]] };
    }
    if (band === 'VHF') {
      const e = VHF_ENTRIES[vhf];
      return { field: (
        <SpinField testid="tune" value={vhfTuneMhz(e).toFixed(3)} suffix="MHz" width="20rem" invalid={e.emergency}
          onCommit={(t) => { const f = parseFloat(t); if (Number.isFinite(f)) { const m = vhfFind(f); setVhf(m.index); if (Math.abs(vhfTuneMhz(m) - f) > 0.0005) useUi.getState().toast(`VHF: NEAREST ${vhfTuneMhz(m).toFixed(3)} MHz`, 'info'); } }}
          onStep={(d) => setVhf((i) => Math.min(VHF_ENTRIES.length - 1, Math.max(0, i + d)))} />
      ), rows: [['Channel', e.designator], ['Ship TX', e.ship ? `${e.ship.toFixed(3)} MHz` : '— (receive only)'], ['Coast TX', e.shore ? `${e.shore.toFixed(3)} MHz` : '— (simplex)'], ['Use', e.use]] };
    }
    const pr = hfPreset(hf);
    return { field: (
      <SpinField testid="tune" value={hf.toFixed(1)} suffix="kHz" width="20rem" invalid={!!pr?.emergency}
        onCommit={(t) => { const f = parseFloat(t); if (Number.isFinite(f) && f >= HF_MIN_KHZ && f <= HF_MAX_KHZ) setHf(clampHf(f)); else useUi.getState().toast(`HF: ENTER ${HF_MIN_KHZ}–${HF_MAX_KHZ} kHz`, 'warn'); }}
        onStep={(d) => setHf((v) => clampHf(v + d))} />
    ), rows: [['Frequency', `${hf.toFixed(1)} kHz (${(hf / 1000).toFixed(4)} MHz)`], ['Mode', hfMode], ['Use', pr?.use ?? 'Free tuning']] };
  };

  const radioMain = () => {
    const t = tuner();
    const blocked = cur?.noVoice ? 'NO VOICE / DATA ONLY ON THIS CHANNEL' : killed ? 'COMS KILLED (F3)' : null;
    return (
      <div className="main-body coms" data-testid="coms-radio">
        <SubHeader back="RADIO TYPE" onBack={() => setView('select')} title={<>Coms – {band} {io.running ? <span className="tag green" data-testid="radio-live">USB RADIO – LIVE</span> : <span className="tag amber">SIMULATED – NO TX</span>}</>} />
        <div className="coms-tuner">
          {t.field}
          {band === 'HF' && (
            <span className="row">{(['USB', 'LSB'] as HfMode[]).map((m) => <button key={m} className={`btn${hfMode === m ? ' sel' : ''}`} onClick={() => setHfMode(m)}>{m}</button>)}</span>
          )}
          <table className={`chan-info${cur?.emergency ? ' emergency' : ''}`} data-testid="chan-info">
            <tbody>
              {t.rows.map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}
              <tr><th>Wavelength</th><td>{cur ? fmtWavelength(cur.mhz) : ''}</td></tr>
              {cur?.emergency && <tr><th>Status</th><td>EMERGENCY CHANNEL</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="row" style={{ margin: '1rem 0' }}>
          <button className={`btn ptt ${pttState === 'idle' ? '' : 'sel'}`} data-testid="ptt-button" disabled={!!blocked || sending}
            onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); pttDown(); }}
            onPointerUp={() => pttUp()} onPointerCancel={() => pttUp()} onLostPointerCapture={() => pttUp()}>
            {pttState === 'wait' ? 'WAIT…' : pttState === 'idle' ? 'PUSH TO TALK (F4)' : 'PTT ACTIVE'}
          </button>
          {blocked && <span className="c-red">{blocked}</span>}
        </div>
        <div className="morse">
          <span className="morse-lbl">MORSE</span>
          <input className="field" placeholder="TESTING ON CHANNEL 5" value={morseText} onChange={(e) => setMorseText(e.target.value)} data-testid="morse-input" />
          <select className="field" style={{ width: '9rem' }} value={wpm} onChange={(e) => setWpm(Number(e.target.value))} aria-label="Words per minute">
            {[5, 10, 15, 20, 25].map((w) => <option key={w} value={w}>{w} WPM</option>)}
          </select>
          {sending
            ? <button className="btn sel" onClick={() => stopTx.current?.()}>STOP</button>
            : <button className="btn sel" onClick={transmitMorse} disabled={!!blocked} data-testid="morse-tx">TRANSMIT</button>}
        </div>
        <div className="row tx-head">
          <h3>Live transcription</h3>
          <span className="grow" />
          <button className="btn" onClick={translate} data-testid="translate-morse">TRANSLATE MORSE</button>
          <button className="btn" onClick={() => void exportNote(false)} data-testid="export-note">EXPORT TO NEW OFFICE NOTE</button>
          {noteFile && <button className="btn" onClick={() => void exportNote(true)} data-testid="update-note">UPDATE</button>}
        </div>
        <div className="transcript" ref={txBox} data-testid="transcript">
          {!lines.length && <span className="c-grey">{io.running ? 'Listening on the USB radio. Transmissions and their transcriptions appear here.' : 'Simulated radio: Morse you transmit is looped back here. Connect a USB radio interface (right panel) for live audio and transcription.'}</span>}
          {lines.map((x) => (
            <div key={x.id} className={`tl ${x.kind}`}>
              {x.kind === 'translation' ? <>= {x.text}</> : <><span className="c-grey">{fmtHhmmUtc(new Date(x.at))}Z {x.channel}{x.kind === 'tx' || x.kind === 'rx-voice' || x.kind === 'tx-voice' ? '' : x.simulated ? ' [SIM RX]' : ' RX'}</span> {x.text}</>}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const channelList = () => {
    if (band === 'UHF') return UHF_CHANNELS.map((c) => (
      <button key={c.ch} className={`chan-row${c.emergency ? ' emergency' : ''}${uhf === c.ch ? ' cur' : ''}`} onClick={() => setUhf(c.ch)}>
        <b>CH{p2(c.ch)}</b> {c.mhz.toFixed(4)}<br /><span>{c.use}</span>
      </button>));
    if (band === 'VHF') return VHF_ENTRIES.map((e) => (
      <button key={e.index} className={`chan-row${e.emergency ? ' emergency' : ''}${vhf === e.index ? ' cur' : ''}`} onClick={() => setVhf(e.index)}>
        <b>{e.designator}</b> {vhfTuneMhz(e).toFixed(3)}{e.ship === null ? ' RX' : ''}<br /><span>{e.use}</span>
      </button>));
    return HF_PRESETS.map((p) => (
      <button key={p.khz} className={`chan-row emergency${hf === p.khz ? ' cur' : ''}`} onClick={() => setHf(p.khz)}>
        <b>{fmtKhz(p.khz)} kHz</b><br /><span>{p.use}</span>
      </button>));
  };

  const bottomHelp = () => {
    if (view !== 'radio') return <div><b>F4</b> push to talk · <b>F3</b> isolate PC (all connections) · Radios are <span className="c-red">SIMULATED</span> unless a USB radio interface is connected (Radio › right panel).</div>;
    const help = band === 'UHF'
      ? { enter: 'Channel number 1–80 (type "5" or "CH5", or use ▲▼).', unit: 'Channel → frequency in MHz (476.4250–477.4125).', emerg: 'CH05 (Emergency repeater output), CH35 (Emergency repeater input)' }
      : band === 'VHF'
        ? { enter: 'Ship transmit frequency in MHz, e.g. 156.800 (▲▼ steps through the channel plan).', unit: 'MHz, 25 kHz channel spacing.', emerg: '16 (Distress, safety & calling), 67, 70 (DSC – data only), 06 (SAR), 13, repeaters 21^, 22^, 80^, 81^, 82^' }
        : { enter: `Frequency in kHz, ${HF_MIN_KHZ}–${HF_MAX_KHZ} (▲▼ = 1 kHz). Choose USB/LSB.`, unit: 'kHz (1 MHz = 1000 kHz).', emerg: HF_PRESETS.map((p) => `${p.khz} kHz`).join(', ') + ' (marine distress & safety)' };
    return (
      <div className="help-grid" data-testid="coms-help">
        <div><b>ENTER</b> {help.enter}</div>
        <div><b>UNIT</b> {help.unit} <b>WAVELENGTH</b> λ = 299.79 / f(MHz) m{cur ? ` → ${fmtWavelength(cur.mhz)}` : ''}</div>
        <div className="c-red"><b>EMERGENCY</b> {help.emerg}</div>
      </div>
    );
  };

  const main = view === 'select' ? (
    <div className="main-body" data-testid="coms-select">
      <h1><IconRadio />Coms – Radio</h1>
      <BigBoxes items={(['UHF', 'VHF', 'HF'] as RadioBand[]).map((b) => ({ id: b, label: b, sub: b === 'UHF' ? 'CB 476–477 MHz · CH1–80' : b === 'VHF' ? 'Marine 156–162 MHz' : '1.6–30 MHz', onClick: () => openBand(b) }))} />
    </div>
  ) : view === 'radio' ? radioMain() : page?.main;

  return (
    <AppFrame
      slots={slots} title="Coms" icon={<IconRadio />}
      main={main}
      side={<>
        <h3>Connections</h3>
        <div className="conn-list">
          {CONNS.map(([id, label]) => (
            <button key={id} className={`btn dark${(id === 'select' && (view === 'select' || view === 'radio')) || view === id ? ' sel' : ''}`} onClick={() => setView(id)} data-testid={`conn-${id}`}>{label}</button>
          ))}
        </div>
        {view === 'radio' && <><RadioInterfacePanel /><h3>{band} channels</h3><div className="chan-list" data-testid="chan-list">{channelList()}</div></>}
        {page?.side}
      </>}
      bottom={page ? page.bottom : bottomHelp()}
    />
  );
}
