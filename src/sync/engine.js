import { clean, mergeStores, same } from './merge.js';

// One round of syncing. `cloud` and `memory` are passed in so this can be tested without a server.
// cloud: stamp() -> string|null, read() -> {payload, stamp}|null, write(payload, expectedStamp) -> stamp|null (null = someone else wrote first)
// memory: load() -> {base, stamp}, save(base, stamp), backup(data)
export async function syncOnce({ cloud, memory, getLocal, applyLocal }) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const local = clean(getLocal());
    const { base, stamp } = memory.load();
    if (base && stamp && same(local, base) && (await cloud.stamp()) === stamp) return stamp;

    const remote = await cloud.read();
    // Upgrading: if the cloud hasn't changed since this device last synced, this device's deletions still count.
    const before = memory.lastSynced?.();
    const known = base ?? (remote && before && Date.parse(remote.stamp) <= Date.parse(before) ? remote.payload : undefined);
    const merged = remote ? mergeStores(known, local, remote.payload) : local;
    let written = remote?.stamp;
    if (!remote || !same(merged, remote.payload)) {
      written = await cloud.write(merged, remote?.stamp ?? null);
      if (!written) continue;
    }
    if (!base && !same(merged, local)) memory.backup(local);
    memory.save(merged, written);
    // Anything changed while we were talking to the server is merged on top, not overwritten.
    if (!same(merged, local)) applyLocal((current) => {
      const next = mergeStores(local, clean(current), merged);
      return same(next, current) ? current : next;
    });
    return written;
  }
  throw new Error('The cloud copy kept changing. Will try again shortly.');
}
