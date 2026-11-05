// GrayGuse UAV link – SIMULATED bridge (no aircraft). Pairs with the terminal exactly like GrayGuse Lite,
// pins the terminal certificate from the pairing code, flies a simple simulated aircraft from the stick
// stream and reports itself as SIMULATED. Use it to practise with the cockpit or to test the link.
//   node tools/uav-sim/bridge-sim.cjs '<pairing JSON shown under the QR code>'
const crypto = require('node:crypto');
const WebSocket = require('ws');

function startSimBridge(pairing, { onMessage = () => {}, frame = null, log = () => {} } = {}) {
  const p = typeof pairing === 'string' ? JSON.parse(pairing) : pairing;
  const ws = new WebSocket(`wss://${p.host}:${p.port}/`, { rejectUnauthorized: false });
  const st = { lat: -28.8662, lon: 153.0486, altM: 0, headingDeg: 0, hSpeedMs: 0, vSpeedMs: 0, batteryPct: 87, flying: false, lastStick: 0,
    stick: { pitch: 0, roll: 0, yaw: 0, throttle: 0 }, camera: 'visible', received: [] };
  let timer = null;
  ws.on('upgrade', (res) => {
    const cert = res.socket.getPeerCertificate(false);
    const fp = crypto.createHash('sha256').update(cert.raw).digest('hex');
    if (fp !== p.fp) { log('certificate mismatch – closing'); ws.terminate(); }
  });
  ws.on('open', () => {
    ws.send(JSON.stringify({ t: 'auth', token: p.token, v: 1, bridge: 'SIMULATED BRIDGE' }));
    ws.send(JSON.stringify({ t: 'aircraft', model: 'SIMULATED DJI Mini 4 Pro', irCamera: true, payloadDrop: true, simulated: true }));
    let last = Date.now();
    timer = setInterval(() => {
      const now = Date.now(), dt = (now - last) / 1000; last = now;
      // Safety rule of the protocol: no stick for 500 ms → hover.
      const s = now - st.lastStick > 500 ? { pitch: 0, roll: 0, yaw: 0, throttle: 0 } : st.stick;
      st.headingDeg = (st.headingDeg + s.yaw * 60 * dt + 360) % 360;
      st.vSpeedMs = st.flying ? s.throttle * 4 : 0;
      st.altM = Math.max(0, st.altM + st.vSpeedMs * dt);
      const h = (st.headingDeg * Math.PI) / 180, vf = s.pitch * 12, vr = s.roll * 12;
      const vn = vf * Math.cos(h) - vr * Math.sin(h), ve = vf * Math.sin(h) + vr * Math.cos(h);
      st.hSpeedMs = st.flying ? Math.hypot(vn, ve) : 0;
      if (st.flying) { st.lat += (vn * dt) / 111320; st.lon += (ve * dt) / (111320 * Math.cos((st.lat * Math.PI) / 180)); }
      st.batteryPct = Math.max(0, st.batteryPct - dt * 0.02);
      ws.send(JSON.stringify({ t: 'telemetry', d: { lat: st.lat, lon: st.lon, altM: st.altM, hSpeedMs: st.hSpeedMs, vSpeedMs: st.vSpeedMs, headingDeg: Math.round(st.headingDeg),
        pitchDeg: -s.pitch * 15, rollDeg: s.roll * 15, batteryPct: Math.round(st.batteryPct), gpsSats: 14, mode: st.flying ? 'P-GPS (SIM)' : 'LANDED (SIM)', armed: st.flying,
        homeDistM: 0, homeBearingDeg: 0, linkQuality: 100, qnhHpa: 1013, flightTimeLeftS: 1500 } }));
      if (frame) ws.send(Buffer.concat([Buffer.from([st.camera === 'ir' ? 1 : 0]), frame]));
    }, 200);
  });
  ws.on('message', (data) => {
    const m = JSON.parse(String(data));
    st.received.push(m);
    if (m.t === 'stick') { st.stick = m; st.lastStick = Date.now(); }
    if (m.t === 'camera') st.camera = m.source;
    if (m.t === 'cmd' && m.cmd === 'takeoff') { st.flying = true; st.altM = 1.2; }
    if (m.t === 'cmd' && m.cmd === 'land') { st.flying = false; st.altM = 0; }
    if (m.t === 'drop') ws.send(JSON.stringify({ t: 'event', level: 'info', text: 'PAYLOAD RELEASED (SIMULATED)' }));
    onMessage(m);
  });
  ws.on('close', (code) => { clearInterval(timer); log(`closed ${code}`); });
  return { ws, state: st, close: () => { clearInterval(timer); ws.close(); } };
}

module.exports = { startSimBridge };

if (require.main === module) {
  const arg = process.argv[2];
  if (!arg) { console.error("usage: node bridge-sim.cjs '<pairing JSON>'"); process.exit(1); }
  startSimBridge(arg, { log: (m) => console.log(m), onMessage: (m) => { if (m.t !== 'stick') console.log('<-', JSON.stringify(m)); } });
  console.log('SIMULATED bridge connecting...');
}
