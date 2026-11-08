// Fetches the bundled speech model for the Linux terminal build (kept out of git): whisper.cpp tiny English
// model, checked by SHA-256. The tiny model keeps transcription quick on the terminal's 2–4 core processor.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const MODEL = { name: 'ggml-tiny.en.bin', url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.en.bin', sha256: '921e4cf8686fdd993dcd081a5da5b6c365bfde1162e72b08d75ac75289920b1f' };
const dest = path.resolve('resources/whisper-linux', MODEL.name);
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

if (fs.existsSync(dest) && sha(dest) === MODEL.sha256) { console.log(`  • ${MODEL.name} present`); process.exit(0); }
console.log(`  • downloading ${MODEL.name}`);
const r = await fetch(MODEL.url);
if (!r.ok) throw new Error(`download failed: HTTP ${r.status}`);
fs.writeFileSync(`${dest}.part`, Buffer.from(await r.arrayBuffer()));
if (sha(`${dest}.part`) !== MODEL.sha256) { fs.unlinkSync(`${dest}.part`); throw new Error('model checksum mismatch'); }
fs.renameSync(`${dest}.part`, dest);
console.log(`  • ${MODEL.name} OK`);
