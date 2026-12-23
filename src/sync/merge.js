// Three-way merge of two copies of the learning data.
// `base` is what both copies looked like at the last successful sync, so we can tell
// "added on this device" apart from "deleted on the other one".

export const stable = (value) => JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
  ? Object.keys(item).sort().reduce((sorted, key) => { sorted[key] = item[key]; return sorted; }, {})
  : item);

export const clean = (value) => JSON.parse(JSON.stringify(value));
export const same = (a, b) => a === b || stable(a) === stable(b);

const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const isWords = (list) => list.every((entry) => typeof entry === 'string');
// Lists of records can be merged entry by entry when every entry has an identity.
const identity = (entry) => isObject(entry) ? (entry.id ?? entry.endedAt ?? entry.from ?? null) : null;
const isRecords = (list) => list.every((entry) => identity(entry) !== null);

function mergeValue(base, local, remote, preferLocal) {
  if (same(local, remote)) return local;
  if (base !== undefined && same(local, base)) return remote;
  if (base !== undefined && same(remote, base)) return local;
  // Deleted on one side but edited on the other (or only exists on one side): keep it.
  if (local === undefined) return remote;
  if (remote === undefined) return local;

  if (isObject(local) && isObject(remote)) {
    const result = {};
    for (const key of new Set([...Object.keys(remote), ...Object.keys(local)])) {
      const value = mergeValue(isObject(base) ? base[key] : undefined, local[key], remote[key], preferLocal);
      if (value !== undefined) result[key] = value;
    }
    return result;
  }

  if (Array.isArray(local) && Array.isArray(remote)) {
    const old = Array.isArray(base) ? base : [];
    if (isWords(local) && isWords(remote)) {
      const mine = new Set(local), theirs = new Set(remote), before = new Set(old);
      return [...new Set([...local, ...remote])].filter((word) => before.has(word) ? mine.has(word) && theirs.has(word) : true);
    }
    if (isRecords(local) && isRecords(remote)) {
      const byId = (list) => new Map(list.filter((entry) => identity(entry) !== null).map((entry) => [identity(entry), entry]));
      const mine = byId(local), theirs = byId(remote), before = byId(old);
      return [...new Set([...mine.keys(), ...theirs.keys()])]
        .map((id) => mergeValue(before.get(id), mine.get(id), theirs.get(id), preferLocal))
        // An entry deleted on one side and untouched on the other resolves to undefined.
        .filter((entry) => entry !== undefined);
    }
  }

  return preferLocal ? local : remote;
}

// With no `base` (first sync on a device) nothing is deleted, and the cloud copy wins true conflicts.
export const mergeStores = (base, local, remote) => mergeValue(base, local, remote, base !== undefined);
