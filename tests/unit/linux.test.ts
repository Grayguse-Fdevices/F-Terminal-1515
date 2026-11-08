import { describe, it, expect } from 'vitest';
import { nmFields, parseBrightnessctl, parseBtctlDevices, parseLsblkRemovable, parseNmDevices, parseNmShow, nmIpInfo, parseNmWifiList, parseNmWifiProfiles, parseRfkill, parseWpctlVolume } from '../../src/core/linuxParse';

describe('Linux tool parsers', () => {
  it('nmcli terse output with escapes', () => {
    expect(nmFields('*:Cafe\\: Free:WPA2:78:6:AA\\:BB')).toEqual(['*', 'Cafe: Free', 'WPA2', '78', '6', 'AA:BB']);
    expect(parseNmDevices('wlan0:wifi:connected:Home\neth0:ethernet:unavailable:\n')).toEqual([
      { device: 'wlan0', type: 'wifi', state: 'connected', connection: 'Home' }, { device: 'eth0', type: 'ethernet', state: 'unavailable', connection: '' }]);
    const w = parseNmWifiList('*:Home:WPA2:70:6:AA\\:01\n :Home:WPA2:40:11:AA\\:02\n :Open Net::30:1:BB\\:01\n : ::55:3:CC\\:01\n');
    expect(w.map((x) => [x.ssid, x.signal, x.bssids, x.inUse, x.authentication])).toEqual([['Home', 70, 2, true, 'WPA2-Personal'], ['Open Net', 30, 1, false, 'Open']]);
    expect(parseNmWifiProfiles('Home:802-11-wireless\nWired connection 1:802-3-ethernet\n')).toEqual(['Home']);
    const show = parseNmShow('GENERAL.HWADDR:AA:BB:CC:DD:EE:FF\nIP4.ADDRESS[1]:192.168.8.20/24\nIP4.GATEWAY:192.168.8.1\nIP4.DNS[1]:192.168.8.1\nIP6.GATEWAY:--\n');
    expect(show.get('GENERAL.HWADDR')).toEqual(['AA:BB:CC:DD:EE:FF']);
    expect(nmIpInfo(show)).toEqual({ ipv4: ['192.168.8.20/24'], ipv6: [], gateway: ['192.168.8.1'], dns: ['192.168.8.1'] });
  });
  it('audio, brightness, bluetooth, rfkill, removable drives', () => {
    expect(parseWpctlVolume('Volume: 0.45 [MUTED]')).toEqual({ level: 45, muted: true });
    expect(parseWpctlVolume('Volume: 0.30')).toEqual({ level: 30, muted: false });
    expect(parseBrightnessctl('intel_backlight,backlight,600,50%,1200\n')).toEqual({ level: 50 });
    expect(parseBtctlDevices('Device 11:22:33:44:55:66 Headset X\nnoise\n', true)).toEqual([{ id: '11:22:33:44:55:66', name: 'Headset X', kind: 'classic', paired: true, canPair: false }]);
    expect(parseRfkill('{"rfkilldevices":[{"type":"wlan","soft":"blocked","hard":"unblocked"},{"type":"bluetooth","soft":"unblocked","hard":"unblocked"}]}'))
      .toEqual([{ type: 'wlan', soft: true, hard: false }, { type: 'bluetooth', soft: false, hard: false }]);
    const blk = JSON.stringify({ blockdevices: [
      { path: '/dev/mmcblk0', rm: false, type: 'disk', children: [{ path: '/dev/mmcblk0p3', fstype: 'crypto_LUKS', type: 'part' }] },
      { path: '/dev/mmcblk1', rm: false, type: 'disk', children: [{ path: '/dev/mmcblk1p1', fstype: 'exfat', label: 'IMAGERY', type: 'part', mountpoint: null, size: '238G' }] },
      { path: '/dev/sda', rm: true, tran: 'usb', type: 'disk', children: [{ path: '/dev/sda1', fstype: 'vfat', label: 'SDCARD', type: 'part', mountpoint: '/media/grayguse/SDCARD' }] },
    ] });
    expect(parseLsblkRemovable(blk).map((d) => [d.path, d.label, d.mountpoint])).toEqual([['/dev/mmcblk1p1', 'IMAGERY', null], ['/dev/sda1', 'SDCARD', '/media/grayguse/SDCARD']]);
  });
});
