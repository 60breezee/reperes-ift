/**
 * File d'attente des appels Notion : 3 requêtes par seconde au plus (180 par minute),
 * avec une concurrence limitée. Les erreurs 429/529 sont réessayées par le client officiel
 * en respectant l'en-tête Retry-After.
 */
export class RateLimiter {
  private active = 0;
  private lastStart = Number.NEGATIVE_INFINITY;
  private readonly queue: (() => void)[] = [];

  constructor(
    private readonly minIntervalMs = 340,
    private readonly maxConcurrent = 3,
    private readonly clock: () => number = () => Date.now(),
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  ) {}

  async schedule<T>(task: () => Promise<T>): Promise<T> {
    if (this.active >= this.maxConcurrent) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    this.active++;
    try {
      const now = this.clock();
      const slot = Math.max(now, this.lastStart + this.minIntervalMs);
      this.lastStart = slot;
      if (slot > now) await this.sleep(slot - now);
      return await task();
    } finally {
      this.active--;
      this.queue.shift()?.();
    }
  }
}
