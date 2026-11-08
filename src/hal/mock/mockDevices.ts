/**
 * MOCK BACKENDS – clearly labelled simulations for the Windows beta.
 * They never report a 'connected' hardware link and never transmit anything.
 */
import type { AdapterInfo, GpsFix, GpsProvider, LedControl, LinkState, RadioLink, RxSegment, SatReceiver, SensorWeather, UavLink, UavTelemetry, WeatherSensorProvider } from '../interfaces';
import type { RadioSelection } from '../../core/radio/common';
import type { Reading } from '../../core/status';

export class MockUavLink implements UavLink {
  readonly info: AdapterInfo = { kind: 'simulated', label: 'UAV VIA GRAYGUSE LITE BRIDGE (UAV COCKPIT)' };
  state(): LinkState { return 'no-integration'; }
  telemetry(): Reading<UavTelemetry> { return { kind: 'no-integration', reason: 'No UAV integration in beta' }; }
  async holdPosition() { return { acknowledged: false, detail: 'NO UAV CONNECTED – NOTHING TO HOLD' }; }
  async resume() { return { acknowledged: false, detail: 'NO UAV CONNECTED' }; }
  async disconnect() { /* nothing connected */ }
}

export class SimulatedRadio implements RadioLink {
  readonly info: AdapterInfo = { kind: 'simulated', label: 'SIMULATED RADIO – DOES NOT TRANSMIT' };
  private selected: RadioSelection | null = null;
  private keyed = false;
  private listeners = new Set<(s: RxSegment) => void>();
  readonly log: string[] = [];
  state(): LinkState { return 'no-integration'; }
  async select(sel: RadioSelection) { this.selected = sel; this.log.push(`select ${sel.label}`); }
  async pttDown() { this.keyed = true; this.log.push(`ptt-down ${this.selected?.label ?? 'none'} (simulated, no TX)`); }
  async pttUp() { this.keyed = false; this.log.push('ptt-up'); }
  /** Simulated loopback: nothing is transmitted; the symbols are "received" back so the decoder can be exercised. */
  async transmitMorse(morse: string, _timeline: Array<[boolean, number]> = []) {
    this.log.push(`morse ${morse} (simulated loopback, no TX)`);
    const seg: RxSegment = { at: Date.now(), channel: this.selected?.label ?? 'NO CHANNEL', kind: 'morse', content: morse, simulated: true };
    for (const l of this.listeners) l(seg);
  }
  onReceive(cb: (s: RxSegment) => void) { this.listeners.add(cb); return () => { this.listeners.delete(cb); }; }
  async disconnect() { this.keyed = false; this.selected = null; this.log.push('disconnect'); }
  get isKeyed() { return this.keyed; }
}

export class MockSatReceiver implements SatReceiver {
  readonly info: AdapterInfo = { kind: 'simulated', label: 'NO SATELLITE COMMUNICATIONS TERMINAL' };
  state(): LinkState { return 'no-integration'; }
  async disconnect() { /* nothing connected */ }
}

export class UnsupportedLeds implements LedControl {
  readonly info: AdapterInfo = { kind: 'none', label: 'LED CONTROL NOT SUPPORTED ON WINDOWS TESTBENCH' };
  async setAllOff(_off: boolean) { return { supported: false, detail: 'Hardware LED control is not available on the Windows testbench' }; }
}

/** No GPS receiver in the beta. RETROFIT POINT: replace with an NMEA/gpsd adapter (Linux) or a USB GNSS adapter. */
export class NoGps implements GpsProvider {
  readonly info: AdapterInfo = { kind: 'none', label: 'NO GPS RECEIVER' };
  async current(): Promise<Reading<GpsFix>> { return { kind: 'no-integration', reason: 'No GPS receiver connected' }; }
}
/** No weather sensors in the beta. RETROFIT POINT: barometer / temperature / wind sensor adapter. */
export class NoWeatherSensor implements WeatherSensorProvider {
  readonly info: AdapterInfo = { kind: 'none', label: 'NO WEATHER SENSOR' };
  async current(): Promise<Reading<SensorWeather>> { return { kind: 'no-integration', reason: 'No weather sensor connected' }; }
}
