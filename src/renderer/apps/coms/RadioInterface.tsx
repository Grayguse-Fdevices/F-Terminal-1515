/** Coms › Radio side panel: choose SIMULATED or USB interface, audio devices, squelch, monitor, transcription. */
import { useEffect, useState } from 'react';
import { api } from '../../api';
import { useUi } from '../../store';
import { audioDevices, radioUsb, type RadioIoStatus } from '../../radioUsb';
import type { SpeechStatus } from '../../../core/ipcContract';

export function useRadioIo() {
  const [st, setSt] = useState<RadioIoStatus>(radioUsb.status);
  useEffect(() => radioUsb.onStatus(setSt), []);
  return st;
}

export function RadioInterfacePanel() {
  const settings = useUi((s) => s.settings);
  const killed = useUi((s) => s.comsKilled);
  const st = useRadioIo();
  const [devs, setDevs] = useState<{ inputs: MediaDeviceInfo[]; outputs: MediaDeviceInfo[] }>({ inputs: [], outputs: [] });
  const [speech, setSpeech] = useState<SpeechStatus | null>(null);
  const [dl, setDl] = useState<number | null>(null);
  const toast = useUi.getState().toast;
  const usb = settings.radioIface === 'usb';

  const save = async (patch: Partial<typeof settings>) => {
    const s = await api.settings.set({ ...settings, ...patch });
    useUi.getState().set({ settings: s });
    radioUsb.configure({ squelch: s.radioSquelch, monitor: s.radioMonitor, transcribe: s.radioTranscribe });
    return s;
  };
  const refresh = () => { void audioDevices().then(setDevs).catch(() => {}); void api.speech.status().then(setSpeech).catch(() => {}); };
  useEffect(() => { if (usb) refresh(); }, [usb, st.running]);
  useEffect(() => api.speech.onProgress(setDl), []);

  const connect = async () => {
    const s = settings;
    const r = await radioUsb.start({ inputId: s.radioInputId, outputId: s.radioOutputId, squelch: s.radioSquelch, monitor: s.radioMonitor, transcribe: s.radioTranscribe, serial: true, ptt: s.radioPtt });
    toast(r.running ? `RADIO INTERFACE CONNECTED${r.serial === 'ok' ? ' · PTT READY' : ''}` : `RADIO INTERFACE: ${r.detail}`, r.running && r.serial === 'ok' ? 'info' : 'warn', 5000);
    refresh();
  };
  const download = async () => {
    try { setDl(0); await api.speech.downloadModel(); toast('SPEECH MODEL INSTALLED – TRANSCRIPTION READY', 'info'); }
    catch (e) { toast(`SPEECH MODEL: ${String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')}`, 'error', 6000); }
    finally { setDl(null); refresh(); }
  };

  return (
    <div className="radio-io" data-testid="radio-io">
      <h3>Radio interface</h3>
      <div className="row">
        <button className={`btn ${!usb ? 'sel' : 'dark'}`} onClick={() => { void radioUsb.stop(); void save({ radioIface: 'simulated' }); }} data-testid="rio-sim">SIMULATED</button>
        <button className={`btn ${usb ? 'sel' : 'dark'}`} onClick={() => void save({ radioIface: 'usb' })} data-testid="rio-usb">USB RADIO</button>
      </div>
      {usb && (
        <>
          <label className="rio-field">Radio audio IN
            <select className="field" value={settings.radioInputId} onChange={(e) => void save({ radioInputId: e.target.value })} data-testid="rio-input">
              <option value="">Default input</option>
              {devs.inputs.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Input ${d.deviceId.slice(0, 6)}`}</option>)}
            </select></label>
          <label className="rio-field">Radio audio OUT
            <select className="field" value={settings.radioOutputId} onChange={(e) => void save({ radioOutputId: e.target.value })} data-testid="rio-output">
              <option value="">Default output</option>
              {devs.outputs.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Output ${d.deviceId.slice(0, 6)}`}</option>)}
            </select></label>
          <label className="rio-field">PTT
            <select className="field" value={settings.radioPtt} disabled={st.running} onChange={(e) => void save({ radioPtt: e.target.value as 'aioc' | 'rts' })} data-testid="rio-ptt">
              <option value="aioc">AIOC cable (DTR)</option>
              <option value="rts">Digirig / USB-serial (RTS)</option>
            </select></label>
          <div className="row" style={{ marginTop: '0.5rem' }}>
            {st.running
              ? <button className="btn dark" onClick={() => void radioUsb.stop()} data-testid="rio-disconnect">DISCONNECT</button>
              : <button className="btn sel" disabled={killed} onClick={() => void connect()} data-testid="rio-connect">CONNECT</button>}
            <span className={st.running ? 'c-green' : 'c-red'} data-testid="rio-status">{st.running ? `AUDIO OK · PTT ${st.serial === 'ok' ? 'OK' : 'N/A'}` : 'OFF'}</span>
          </div>
          {st.detail && st.detail !== 'CONNECTED' && st.detail !== 'NOT CONNECTED' && <p className="small c-red">{st.detail}</p>}
          <div className="rio-meter" aria-label="Receive level"><span style={{ width: `${Math.min(100, Math.sqrt(st.level) * 220)}%` }} className={st.rx ? 'rx' : st.tx ? 'tx' : ''} /></div>
          <div className="small" data-testid="rio-state">{st.tx ? 'TRANSMITTING' : st.rx ? 'RECEIVING' : st.running ? 'LISTENING' : '—'}{st.transcribing ? ' · TRANSCRIBING…' : ''}</div>
          <label className="slider"><span>Squelch <b>{settings.radioSquelch}</b></span>
            <input type="range" min={1} max={100} value={settings.radioSquelch} onChange={(e) => void save({ radioSquelch: Number(e.target.value) })} data-testid="rio-squelch" /></label>
          <label className="row"><input type="checkbox" checked={settings.radioMonitor} onChange={(e) => void save({ radioMonitor: e.target.checked })} /> Play received audio</label>
          <label className="row"><input type="checkbox" checked={settings.radioTranscribe} onChange={(e) => void save({ radioTranscribe: e.target.checked })} /> Transcribe (on this terminal)</label>
          <p className="small" data-testid="rio-speech">{speech?.detail ?? ''}{dl !== null ? ` · DOWNLOADING ${dl} %` : ''}</p>
          {speech && !speech.model && dl === null && <button className="btn dark" disabled={killed} onClick={() => void download()} data-testid="rio-download">DOWNLOAD SPEECH MODEL</button>}
          <p className="small">Set the radio's channel on the radio itself. Transmitting needs the right licence for the band (see manual).</p>
        </>
      )}
    </div>
  );
}
