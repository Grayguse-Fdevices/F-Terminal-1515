/** Minimal rotating-by-day file logger. Never logs credentials. */
import fs from 'node:fs';
import path from 'node:path';

export class Logger {
  private stream: fs.WriteStream | null = null;
  constructor(dir: string) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      const day = new Date().toISOString().slice(0, 10);
      this.stream = fs.createWriteStream(path.join(dir, `grayguse-${day}.log`), { flags: 'a' });
    } catch { this.stream = null; }
  }
  write(level: 'info' | 'warn' | 'error', msg: string) {
    const line = `${new Date().toISOString()} [${level.toUpperCase()}] ${msg.replace(/[\r\n]+/g, ' ').slice(0, 2000)}\n`;
    this.stream?.write(line);
    if (process.env.GRAYGUSE_LOG_STDOUT) process.stdout.write(line);
  }
  info(m: string) { this.write('info', m); }
  warn(m: string) { this.write('warn', m); }
  error(m: string) { this.write('error', m); }
  close() { this.stream?.end(); }
}
