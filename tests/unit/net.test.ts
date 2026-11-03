import { describe, expect, it } from 'vitest';
import { buildProfileXml, fmtRate, locationBlocked, parseInterfaces, parseNetworks, parseProfiles, rateBps } from '../../src/core/net';

// Representative English Windows 10/11 netsh output (format reproduced for parser tests).
const IFACE = `
There is 1 interface on the system:

    Name                   : Wi-Fi
    Description            : Intel(R) Wi-Fi 6 AX201 160MHz
    GUID                   : 1b2c3d4e-0000-1111-2222-333344445555
    Physical address       : a4:c3:f0:11:22:33
    Interface type         : Primary
    State                  : connected
    SSID                   : FIELD-NET
    AP BSSID               : 70:4f:57:aa:bb:cc
    Band                   : 5 GHz
    Channel                : 44
    Network type           : Infrastructure
    Radio type             : 802.11ax
    Authentication         : WPA2-Personal
    Cipher                 : CCMP
    Connection mode        : Auto Connect
    Receive rate (Mbps)    : 1201
    Transmit rate (Mbps)   : 866
    Signal                 : 91%
    Profile                : FIELD-NET

    Hosted network status  : Not available
`;
const NETS = `
Interface name : Wi-Fi
There are 3 networks currently visible.

SSID 1 : FIELD-NET
    Network type            : Infrastructure
    Authentication          : WPA2-Personal
    Encryption              : CCMP
    BSSID 1                 : 70:4f:57:aa:bb:cc
         Signal             : 91%
         Radio type         : 802.11ax
         Channel            : 44
    BSSID 2                 : 70:4f:57:aa:bb:cd
         Signal             : 60%
         Radio type         : 802.11n
         Channel            : 6

SSID 2 : Cafe Guest
    Network type            : Infrastructure
    Authentication          : Open
    Encryption              : None
    BSSID 1                 : 10:00:00:00:00:01
         Signal             : 30%
         Radio type         : 802.11n
         Channel            : 11

SSID 3 : 
    Network type            : Infrastructure
    Authentication          : WPA2-Personal
    Encryption              : CCMP
    BSSID 1                 : 10:00:00:00:00:02
         Signal             : 20%
`;
const PROFILES = `
Profiles on interface Wi-Fi:

Group policy profiles (read only)
---------------------------------
    <None>

User profiles
-------------
    All User Profile     : FIELD-NET
    All User Profile     : Home & Co
`;

describe('netsh parsers', () => {
  it('parses the connected interface', () => {
    const [i] = parseInterfaces(IFACE);
    expect(i).toMatchObject({ name: 'Wi-Fi', mac: 'a4:c3:f0:11:22:33', state: 'connected', ssid: 'FIELD-NET', bssid: '70:4f:57:aa:bb:cc', radioType: '802.11ax', authentication: 'WPA2-Personal', cipher: 'CCMP', channel: '44', rxMbps: '1201', txMbps: '866', signal: 91, profile: 'FIELD-NET' });
  });
  it('parses visible networks (strongest BSSID, hidden SSIDs dropped, sorted by signal)', () => {
    const n = parseNetworks(NETS);
    expect(n.map((x) => x.ssid)).toEqual(['FIELD-NET', 'Cafe Guest']);
    expect(n[0]).toMatchObject({ signal: 91, bssids: 2, authentication: 'WPA2-Personal' });
    expect(n[1]).toMatchObject({ authentication: 'Open', signal: 30 });
  });
  it('parses saved profiles and detects the Windows 11 location block', () => {
    expect(parseProfiles(PROFILES)).toEqual(['FIELD-NET', 'Home & Co']);
    expect(locationBlocked('Network shell commands need location permission to access WLAN information. Turn on Location services')).toBe(true);
    expect(locationBlocked(IFACE)).toBe(false);
  });
  it('builds escaped profile XML for WPA2/WPA3/open and validates passwords', () => {
    const x = buildProfileXml('Home & <Co>', 'pa"ss&word1', 'WPA2-Personal');
    expect(x).toContain('<name>Home &amp; &lt;Co&gt;</name>');
    expect(x).toContain('<authentication>WPA2PSK</authentication><encryption>AES</encryption>');
    expect(x).toContain('<keyMaterial>pa&quot;ss&amp;word1</keyMaterial>');
    expect(buildProfileXml('X', 'longenough', 'WPA3-Personal')).toContain('WPA3SAE');
    expect(buildProfileXml('Cafe', '', 'Open')).not.toContain('sharedKey');
    expect(() => buildProfileXml('X', 'short', 'WPA2-Personal')).toThrow('8–63');
  });
  it('computes link rates', () => {
    expect(rateBps(0, 1_250_000, 1000)).toBe(10_000_000);
    expect(fmtRate(10_000_000)).toBe('10.00 Mbit/s');
    expect(rateBps(100, 50, 1000)).toBe(0);
  });
});
