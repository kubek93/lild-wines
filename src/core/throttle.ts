const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

interface ThrottleOpts {
  sleep?: (ms: number) => Promise<void>;
  onRateLimit?: (waitMs: number, attempt: number) => void;
}

// No proactive throttling: fire requests back-to-back and only slow down if the
// server actually rate-limits us. On 429/503 we escalate the wait 15→30→60→120s,
// holding at 120s, and keep retrying until the request goes through.
export class Throttle {
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly onRateLimit?: (waitMs: number, attempt: number) => void;
  private readonly backoffs = [15_000, 30_000, 60_000, 120_000];

  constructor(opts: ThrottleOpts = {}) {
    this.sleep = opts.sleep ?? realSleep;
    this.onRateLimit = opts.onRateLimit;
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await fn();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const rateLimited = msg.includes("429") || msg.includes("503");
        if (!rateLimited) throw err;
        const waitMs = this.backoffs[Math.min(attempt, this.backoffs.length - 1)];
        this.onRateLimit?.(waitMs, attempt + 1);
        await this.sleep(waitMs);
      }
    }
  }
}
