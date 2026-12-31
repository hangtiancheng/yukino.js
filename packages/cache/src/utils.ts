import { isIP } from "node:net";
import { networkInterfaces } from "os";

const HOSTNAME_RE =
  /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

function validPort(port: string): boolean {
  if (!/^\d{1,5}$/.test(port)) return false;
  const n = Number(port);
  return n >= 1 && n <= 65535;
}

export function validPeerAddr(addr: string): boolean {
  const v6 = addr.match(/^\[([0-9a-fA-F:.]+)\]:(\d+)$/);
  if (v6) {
    return isIP(v6[1]) === 6 && validPort(v6[2]);
  }

  const idx = addr.lastIndexOf(":");
  if (idx <= 0 || idx === addr.length - 1) return false;
  const host = addr.slice(0, idx);
  const port = addr.slice(idx + 1);
  if (!validPort(port)) return false;

  if (host === "localhost") return true;
  if (host.includes(".")) {
    return /^[.0-9]+$/.test(host)
      ? isIP(host) === 4
      : host.length <= 253 && HOSTNAME_RE.test(host);
  }
  return false;
}

export function getLocalIP(): string {
  const interfaces = networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (!iface.internal && iface.family === "IPv4") {
        return iface.address;
      }
    }
  }
  throw new Error("no valid local IP found");
}
