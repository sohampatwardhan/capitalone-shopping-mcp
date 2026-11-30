/**
 * Spacing between catalog requests.
 */

/**
 * Serializes catalog calls and keeps a minimum gap between them.
 *
 * @remarks
 * Acquires run one at a time, so concurrency stays at one even when several
 * tools ask for pages together. The next slot opens `minIntervalMs` after the
 * previous acquire finished waiting, measured on the injected clock.
 */
export class RequestGate {
  /**
   * Earliest timestamp at which the next request may start.
   */
  private nextAt = 0;

  /**
   * Tail of the acquire queue. A failed wait does not block later callers.
   */
  private chain: Promise<void> = Promise.resolve();

  /**
   * @param minIntervalMs - Minimum time between the start of consecutive requests.
   * Zero allows the next acquire to proceed immediately while still running one at a time.
   * @param sleep - Delay used while waiting for the next slot. Defaults to `setTimeout`.
   * @param now - Clock in milliseconds. Defaults to `Date.now`.
   */
  constructor(
    private readonly minIntervalMs: number,
    private readonly sleep: (ms: number) => Promise<void> = (ms) =>
      new Promise((resolve) => {
        setTimeout(resolve, ms);
      }),
    private readonly now: () => number = Date.now,
  ) {}

  /**
   * Waits until this caller's slot is open, then reserves the following slot.
   *
   * @returns A promise that resolves when the caller may send a request.
   */
  async acquire(): Promise<void> {
    const ticket = this.chain.then(async () => {
      const wait = Math.max(0, this.nextAt - this.now());
      if (wait > 0) await this.sleep(wait);
      this.nextAt = this.now() + this.minIntervalMs;
    });
    this.chain = ticket.then(
      () => undefined,
      () => undefined,
    );
    await ticket;
  }
}
