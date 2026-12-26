// LAN 시험에 열 주소를 고른다. 물리 어댑터의 사설 IPv4 하나만 허용하고, 애매하면 거부한다(fail closed).
import { execFileSync } from 'node:child_process';
import os from 'node:os';

const PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
const VIRTUAL = /virtual|hyper-v|vethernet|wsl|docker|vmware|vbox|vpn|\btap\b|\btun|wireguard|wintun|tailscale|zerotier|hamachi|bluetooth|loopback/i;

function physicalAdapterNames() {
  if (process.platform !== 'win32') {
    return Object.keys(os.networkInterfaces()).filter((name) => /^(en|eth|wl)/.test(name) && !VIRTUAL.test(name));
  }
  const script = '[Console]::OutputEncoding=[Text.Encoding]::UTF8; ConvertTo-Json -Compress @(Get-NetAdapter -Physical | Where-Object { $_.Status -eq "Up" -and -not $_.Virtual } | Select-Object Name, InterfaceDescription)';
  const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', timeout: 30_000 });
  return JSON.parse(out).filter((a) => !VIRTUAL.test(`${a.Name} ${a.InterfaceDescription}`)).map((a) => a.Name);
}

/** requested: '1'(후보가 정확히 하나일 때) 또는 열고 싶은 IPv4 주소. */
export function selectLanAddress(requested) {
  const interfaces = os.networkInterfaces();
  const candidates = physicalAdapterNames().flatMap((name) => (interfaces[name] || [])
    .filter((item) => item.family === 'IPv4' && !item.internal && PRIVATE.test(item.address))
    .map((item) => ({ name, address: item.address, cidr: item.cidr })));
  const list = candidates.map((c) => `${c.address}(${c.name})`).join(', ') || '없음';
  if (requested === '1') {
    if (candidates.length === 1) return candidates[0];
    throw new Error(`[LOCAL] LAN 후보가 ${candidates.length}개라 열지 않습니다. SANDBOX_LAN=<IP> 로 하나를 지정하세요. 후보: ${list}`);
  }
  const chosen = candidates.find((c) => c.address === requested);
  if (!chosen) throw new Error(`[LOCAL] ${requested} 는 물리 LAN 어댑터의 사설 주소가 아닙니다. 후보: ${list}`);
  return chosen;
}
