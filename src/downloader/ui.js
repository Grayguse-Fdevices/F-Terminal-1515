/* global dl */
const $ = (id) => document.getElementById(id);
const fmtN = (n) => Number(n).toLocaleString('en-AU');
const fmtB = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(2)} GB` : `${(b / 1e6).toFixed(1)} MB`);
const fmtT = (s) => { if (s == null) return '—'; const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`; };
let running = false;
let info = null;

async function refreshFree() {
  const f = await dl.free($('folder').value);
  const need = (info?.areas || []).filter((a) => $(`a-${a.name}`)?.checked).reduce((s, a) => s + a.tiles * 30000, 0);
  $('free').innerHTML = f == null ? '<span style="color:#ff4d4d">Drive not found</span>'
    : `Free space: <b>${fmtB(f)}</b> · selected areas need up to <b>${fmtB(need)}</b>${f < need ? ' <b style="color:#ff4d4d">– NOT ENOUGH SPACE</b>' : ''}`;
}

function setRunning(r) {
  running = r;
  for (const id of ['test', 'start', 'choose', 'update']) $(id).disabled = r;
  $('stop').disabled = !r;
  document.querySelectorAll('#areas input').forEach((i) => { i.disabled = r; });
}

function start(test) {
  const areas = info.areas.filter((a) => $(`a-${a.name}`).checked).map((a) => a.name);
  if (!test && !areas.length) { $('msg').textContent = 'Select at least one area.'; return; }
  setRunning(true);
  $('log').textContent = '';
  dl.start({ folder: $('folder').value.trim(), areas, test, update: $('update').checked }).finally(() => { setRunning(false); refreshFree(); });
}

dl.onProgress((p) => {
  $('msg').textContent = p.message;
  $('msg').className = p.phase === 'error' ? 'msg err' : 'msg';
  const pct = p.total ? (p.processed / p.total) * 100 : 0;
  $('bar').style.width = `${pct.toFixed(2)}%`;
  $('s-prog').textContent = p.total ? `${pct.toFixed(1)}% · ${fmtN(p.processed)} / ${fmtN(p.total)}` : '—';
  $('s-dl').textContent = `${fmtN(p.downloaded)} · ${fmtB(p.bytes)}`;
  $('s-rate').textContent = `${p.rate.toFixed(1)} tiles/s`;
  $('s-eta').textContent = fmtT(p.etaSec);
  $('s-skip').textContent = fmtN(p.skipped);
  $('s-miss').textContent = `${fmtN(p.missing)} / ${fmtN(p.failed)}`;
  $('s-mode').innerHTML = `<span class="mode-${p.mode}">${p.mode}</span> ${p.parallel}×${p.delayMs ? ` +${p.delayMs}ms` : ''}`;
  $('s-z').textContent = p.z == null ? '—' : `z${p.z}`;
  if (p.phase === 'done' && p.total === 125 && p.downloaded + p.skipped > 0) {
    const avg = p.downloaded ? p.bytes / p.downloaded : 25000;
    const all = info.areas.reduce((s, a) => s + a.tiles, 0);
    $('msg').textContent = `TEST OK – ${fmtN(p.downloaded)} tiles, average ${(avg / 1000).toFixed(0)} KB. Full pack ≈ ${fmtB(avg * all)}. Press START.`;
  }
});
dl.onLog((m) => { $('log').textContent += `${new Date().toLocaleTimeString()} ${m}\n`; $('log').scrollTop = 1e9; });

(async () => {
  info = await dl.info();
  $('folder').value = info.folder;
  $('areas').innerHTML = info.areas.map((a) => `<label><input type="checkbox" id="a-${a.name}" checked> ${a.name === 'REGION' ? 'High detail – Grafton to border' : 'Base – NSW, 250 km inland'} (${a.detail}) · ${fmtN(a.tiles)} tiles · ≈ ${fmtB(a.tiles * 15000)}–${fmtB(a.tiles * 30000)}</label>`).join('');
  document.querySelectorAll('#areas input').forEach((i) => i.addEventListener('change', refreshFree));
  $('attr').textContent = `Imagery: ${info.attribution} · ${info.licence}. Non-commercial offline use.`;
  $('folder').addEventListener('change', refreshFree);
  $('choose').onclick = async () => { const f = await dl.choose(); if (f) { $('folder').value = f; refreshFree(); } };
  $('open').onclick = () => dl.open($('folder').value);
  $('test').onclick = () => start(true);
  $('start').onclick = () => start(false);
  $('stop').onclick = () => dl.stop();
  refreshFree();
})();
