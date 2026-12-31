import { Etcd3, Lease, Watcher } from "etcd3";
import { getLocalIP } from "./utils.js";
import { log } from "./logger.js";

export interface RegisterConfig {
  endpoints: string[];
  dialTimeout: number;
  leaseTTL: number;
}

export const defaultRegisterConfig: RegisterConfig = {
  endpoints: ["localhost:2379"],
  dialTimeout: 5000,
  leaseTTL: 10,
};

function resolveAdvertiseAddr(addr: string): string {
  let host = "";
  let rest = addr;
  if (addr.startsWith(":")) {
    rest = addr;
  } else if (addr.startsWith("0.0.0.0:")) {
    rest = addr.slice("0.0.0.0".length);
  } else {
    return addr;
  }
  try {
    host = getLocalIP();
  } catch {
    host = "127.0.0.1";
  }
  return `${host}${rest}`;
}

export async function register(
  svcName: string,
  addr: string,
  stopSignal: AbortSignal,
  config?: Partial<RegisterConfig>,
): Promise<void> {
  const cfg: RegisterConfig = { ...defaultRegisterConfig, ...config };
  stopSignal.throwIfAborted();
  const client = new Etcd3({
    hosts: cfg.endpoints,
    dialTimeout: cfg.dialTimeout,
  });

  addr = resolveAdvertiseAddr(addr);
  const key = `/services/${svcName}/${addr}`;

  let lease: Lease | null = null;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const stop = () => {
    stopped = true;
    clearTimeout(retry);
    stopSignal.removeEventListener("abort", stop);
    // Revocation only removes keys still assigned to our lease.
    void (lease?.revoke() ?? Promise.resolve())
      .catch((err) => log.warn(`lease revocation failed: ${err}`))
      .finally(() => client.close());
  };
  const schedule = () => {
    if (stopped || stopSignal.aborted || retry) return;
    retry = setTimeout(() => {
      retry = undefined;
      acquire().catch((err) => {
        log.error(`failed to re-register service: ${err}`);
        schedule();
      });
    }, 1000);
  };
  const acquire = async () => {
    stopSignal.throwIfAborted();
    const current = client.lease(cfg.leaseTTL);
    lease = current;
    current.on("lost", () => {
      if (current === lease) schedule();
    });
    try {
      await current.put(key).value(addr);
    } catch (error) {
      current.release();
      throw error;
    }
  };
  stopSignal.addEventListener("abort", stop, { once: true });
  try {
    await acquire();
    stopSignal.throwIfAborted();
    log.info(`Service registered: ${svcName} at ${addr}`);
  } catch (error) {
    if (!stopSignal.aborted) stop();
    throw error;
  }
}

export class ServiceDiscovery {
  private client: Etcd3;
  private known = new Set<string>();
  private revision = 0;
  private closed = false;
  private changes = 0;
  private svcName: string;
  private watcher: Watcher | null = null;
  private onPut: (addr: string) => void;
  private onDelete: (addr: string) => void;

  constructor(
    svcName: string,
    onPut: (addr: string) => void,
    onDelete: (addr: string) => void,
    config?: Partial<RegisterConfig>,
  ) {
    const cfg: RegisterConfig = { ...defaultRegisterConfig, ...config };
    this.client = new Etcd3({
      hosts: cfg.endpoints,
      dialTimeout: cfg.dialTimeout,
    });
    this.svcName = svcName;
    this.onPut = onPut;
    this.onDelete = onDelete;
  }

  private get keyPrefix(): string {
    return `/services/${this.svcName}/`;
  }

  private addrFromKey(key: string): string {
    return key.startsWith(this.keyPrefix)
      ? key.slice(this.keyPrefix.length)
      : "";
  }

  async fetchAll(): Promise<string[]> {
    const result = await this.client.getAll().prefix(this.keyPrefix);
    const addrs: string[] = [];
    for (const [, value] of Object.entries(result)) {
      const addr = value.toString();
      if (addr) addrs.push(addr);
    }
    return addrs;
  }

  private async resync(): Promise<void> {
    const revision = ++this.revision;
    let snapshot: Set<string>;
    let previous: number;
    do {
      previous = this.changes;
      snapshot = new Set(await this.fetchAll());
    } while (
      !this.closed &&
      previous !== this.changes &&
      revision === this.revision
    );
    if (revision !== this.revision || this.closed) return;
    for (const addr of this.known) if (!snapshot.has(addr)) this.onDelete(addr);
    for (const addr of snapshot) if (!this.known.has(addr)) this.onPut(addr);
    this.known = snapshot;
  }

  async watch(): Promise<void> {
    if (this.closed) throw new Error("discovery closed");
    this.watcher = await this.client.watch().prefix(this.keyPrefix).create();

    this.watcher.on("put", (kv) => {
      const addr = kv.value.toString() || this.addrFromKey(kv.key.toString());
      if (addr && !this.closed) {
        this.changes++;
        this.known.add(addr);
        this.onPut(addr);
      }
    });

    this.watcher.on("delete", (kv) => {
      const addr = this.addrFromKey(kv.key.toString());
      if (addr && !this.closed) {
        this.changes++;
        this.known.delete(addr);
        this.onDelete(addr);
      }
    });

    this.watcher.on("disconnected", () => {
      log.warn(`etcd watcher disconnected for ${this.svcName}`);
    });

    this.watcher.on("connected", () => {
      log.info(`etcd watcher reconnected for ${this.svcName}, resyncing`);
      this.resync().catch((err) => {
        log.error(`failed to resync services: ${err}`);
      });
    });

    this.watcher.on("error", (err) => {
      log.error(`etcd watcher error for ${this.svcName}: ${err}`);
    });
    // Attach the watch first so changes during the initial fetch cannot be missed.
    await this.resync();
  }

  async close(): Promise<void> {
    this.closed = true;
    try {
      await this.watcher?.cancel();
    } finally {
      this.watcher = null;
      this.client.close();
    }
  }
}
