// Runs `worker` over `items` with at most `concurrency` calls in flight, in
// order of the items (the first ones are the cards on screen first).
// `isCancelled` is checked before each new call, so a wall rebuilt or torn
// down mid-load stops asking the host for posters nobody will see.

export async function runPool<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>,
  isCancelled: () => boolean = () => false,
): Promise<void> {
  let next = 0;
  const lanes = Math.max(1, Math.min(Math.floor(concurrency) || 1, items.length));
  const lane = async () => {
    while (next < items.length && !isCancelled()) {
      const i = next++;
      try {
        await worker(items[i], i);
      } catch {
        // One failed poster keeps its placeholder; the others go on.
      }
    }
  };
  const all: Promise<void>[] = [];
  for (let k = 0; k < lanes; k++) all.push(lane());
  await Promise.all(all);
}
