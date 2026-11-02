/**
 * MOCK BACKENDS – clearly labelled simulations for the Windows beta.
 * They never report a 'connected' hardware link and never transmit anything.
 */
import type { AdapterInfo, LedControl, LinkState, RadioChannel, RadioLink, SatReceiver, UavLink, UavTelemetry } from '../interfaces';
import type { Reading } from '../../core/status';

export class MockUavLink implements UavLink {
  readonly info: AdapterInfo = { kind: 'simulated', label: 'NO UAV HARDWARE (BETA)' };
  state(): LinkState { return 'no-integration'; }
  telemetry(): Reading<UavTelemetry> { return { kind: 'no-integration', reason: 'No UAV integration in beta' }; }
  async holdPosition() { return { acknowledged: false, detail: 'NO UAV CONNECTED – NOTHING TO HOLD' }; }
  async resume() { return { acknowledged: false, detail: 'NO UAV CONNECTED' }; }
  async disconnect() { /* nothing connected */ }
}

export class SimulatedRadio implements RadioLink {
  readonly info: AdapterInfo = { kind: 'simulated', label: 'SIMULATED RADIO – DOES NOT TRANSMIT' };
  private selected: RadioChannel | null = null;
  private keyed = false;
  readonly log: string[] = [];
  state(): LinkState { return 'no-integration'; }
  async select(ch: RadioChannel) { this.selected = ch; this.log.push(`select ${ch.label}`); }
  async pttDown() { this.keyed = true; this.log.push(`ptt-down ${this.selected?.label ?? 'none'} (simulated, no TX)`); }
  async pttUp() { this.keyed = false; this.log.push('ptt-up'); }
  async disconnect() { this.keyed = false; this.selected = null; this.log.push('disconnect'); }
  get isKeyed() { return this.keyed; }
}

export class MockSatReceiver implements SatReceiver {
  readonly info: AdapterInfo = { kind: 'simulated', label: 'NO SATELLITE RECEIVER (BETA)' };
  state(): LinkState { return 'no-integration'; }
  async disconnect() { /* nothing connected */ }
}

export class UnsupportedLeds implements LedControl {
  readonly info: AdapterInfo = { kind: 'none', label: 'LED CONTROL NOT SUPPORTED ON WINDOWS TESTBENCH' };
  async setAllOff(_off: boolean) { return { supported: false, detail: 'Hardware LED control is not available on the Windows testbench' }; }
}
