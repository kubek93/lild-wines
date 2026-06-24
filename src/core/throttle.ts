const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

interface ThrottleOpts {
  perBatch?: number;
  batchPauseMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

export class Throttle {
  private count = 0;
  private readonly perBatch: number;
  private readonly batchPauseMs: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly backoffs = [15_000, 30_000, 60_000, 120_000];

  constructor(opts: ThrottleOpts = {}) {
    this.perBatch = opts.perBatch ?? 25;
    this.batchPauseMs = opts.batchPauseMs ?? 120_000;
    this.sleep = opts.sleep ?? realSleep;
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.count > 0 && this.count % this.perBatch === 0) {
      await this.sleep(this.batchPauseMs);
    }
    this.count++;

    for (let attempt = 0; attempt < this.backoffs.length; attempt++) {
      try {
        return await fn();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const rateLimited = msg.includes("429") || msg.includes("503");
        if (!rateLimited || attempt === this.backoffs.length - 1) throw err;
        await this.sleep(this.backoffs[attempt]);
      }
    }
    throw new Error("unreachable");
  }
}
