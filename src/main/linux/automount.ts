/**
 * The kiosk has no desktop automounter: watch for USB drives / SD cards and mount them with udisks2
 * (polkit lets the grayguse user mount removable media; they appear under /media/grayguse/<LABEL>).
 */
import { parseLsblkRemovable, type BlockDev } from '../../core/linuxParse';
import { run } from '../../hal/linux/exec';

export class AutoMounter {
  private timer: NodeJS.Timeout | null = null;
  private failed = new Set<string>();
  private last: BlockDev[] = [];
  constructor(private log: (m: string) => void, private onChange: () => void = () => {}) {}

  start(everyMs = 3000) { if (!this.timer) { void this.tick(); this.timer = setInterval(() => void this.tick(), everyMs); } }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }
  devices() { return this.last; }

  async tick() {
    const r = await run('lsblk', ['-J', '-o', 'PATH,LABEL,FSTYPE,MOUNTPOINT,RM,TRAN,TYPE,SIZE,UUID']);
    if (r.code !== 0) return;
    const devs = parseLsblkRemovable(r.out);
    const present = new Set(devs.map((d) => d.path));
    for (const p of this.failed) if (!present.has(p)) this.failed.delete(p);
    let changed = devs.length !== this.last.length || devs.some((d, i) => d.path !== this.last[i]?.path || d.mountpoint !== this.last[i]?.mountpoint);
    for (const d of devs) {
      if (d.mountpoint || this.failed.has(d.path)) continue;
      const m = await run('udisksctl', ['mount', '--no-user-interaction', '-b', d.path], 20_000);
      if (m.code === 0) { this.log(`mounted ${d.path} (${d.fstype})`); changed = true; } else { this.failed.add(d.path); this.log(`mount ${d.path} failed: ${m.err.trim()}`); }
    }
    this.last = devs;
    if (changed) this.onChange();
  }

  /** Safely remove: unmount every partition of the drive and power it off. */
  async eject(mountPath: string): Promise<{ ok: boolean; detail: string }> {
    const d = this.last.find((x) => x.mountpoint === mountPath);
    if (!d) return { ok: false, detail: 'NOT A MOUNTED DRIVE' };
    const u = await run('udisksctl', ['unmount', '--no-user-interaction', '-b', d.path], 30_000);
    if (u.code !== 0) return { ok: false, detail: `BUSY – CLOSE FILES ON THE DRIVE (${u.err.trim().slice(0, 80)})` };
    await run('udisksctl', ['power-off', '--no-user-interaction', '-b', d.path.replace(/(\d+|p\d+)$/, '')], 15_000);
    this.failed.add(d.path); // do not remount until it is unplugged
    return { ok: true, detail: 'SAFE TO REMOVE' };
  }
}
