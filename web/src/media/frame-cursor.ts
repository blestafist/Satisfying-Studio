type DisposableSample = { timestamp: number; close(): void };

/**
 * Walks decoded samples in presentation order and returns the frame visible at a given time:
 * the last sample whose start timestamp is not after `time`, or the first sample before it starts.
 */
export class FrameCursor<T extends DisposableSample> {
  private readonly iterator: AsyncIterator<T>;
  private peeked: IteratorResult<T> | undefined;
  private current: T | null = null;

  constructor(source: AsyncIterable<T>) {
    this.iterator = source[Symbol.asyncIterator]();
  }

  async at(time: number): Promise<T | null> {
    for (;;) {
      const next = this.peeked ?? await this.iterator.next();
      if (next.done) {
        this.peeked = undefined;
        break;
      }
      if (next.value.timestamp > time + 1e-6) {
        this.peeked = next;
        if (!this.current) {
          this.current = next.value;
          this.peeked = undefined;
          continue;
        }
        break;
      }
      this.peeked = undefined;
      this.current?.close();
      this.current = next.value;
    }
    return this.current;
  }

  async close() {
    this.current?.close();
    this.current = null;
    if (this.peeked && !this.peeked.done) this.peeked.value.close();
    this.peeked = undefined;
    await this.iterator.return?.();
  }
}
