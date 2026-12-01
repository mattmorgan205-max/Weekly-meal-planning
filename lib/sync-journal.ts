import { same, type Checkpoint } from "./household-sync";

const prefix = "weekwise-sync-v2:";
const table = "checkpoints";
let connection: Promise<IDBDatabase> | undefined;
function database() {
  return connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("weekwise-household-sync", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(table);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch(error => { connection = undefined; throw error; });
}

type Entry = { key: string; value: Checkpoint };
function valid(value: Checkpoint | undefined) {
  return value && Number.isSafeInteger(value.version) && value.version >= 0 &&
    value.local && typeof value.local === "object" && "recipes" in value.local &&
    (value.base === null || typeof value.base === "object" && "recipes" in value.base);
}
export async function readJournal(owner: string, tab: string) {
  const scope = prefix + owner + ":";
  const key = scope + tab;
  const entries = new Map<string, Entry>();
  const add = (k: string, v: Checkpoint) => {
    if (valid(v) && (!entries.has(k) || (entries.get(k)!.value.savedAt ?? 0) <= (v.savedAt ?? 0))) entries.set(k, { key: k, value: v });
  };
  try {
    for (const name of Object.keys(localStorage).filter(n => n.startsWith(scope))) {
      try { add(name, JSON.parse(localStorage.getItem(name)!)); } catch { /* Try the next journal. */ }
    }
  } catch { /* Browser storage may be disabled. */ }
  try {
    const db = await database();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(table);
      const cursor = tx.objectStore(table).openCursor(IDBKeyRange.bound(scope, scope + "\uffff"));
      cursor.onsuccess = () => {
        const row = cursor.result;
        if (row) { add(String(row.key), row.value); row.continue(); }
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
  } catch { /* Fall back to the original account-scoped journals. */ }
  const recovered = entries.get(key) ?? [...entries.values()].filter(e => !same(e.value.base, e.value.local))
    .sort((a, b) => (b.value.savedAt ?? 0) - (a.value.savedAt ?? 0))[0];
  return { key, recovered };
}

export async function writeJournal(key: string, value: Checkpoint, recovered?: Entry) {
  const checkpoint = { ...value, savedAt: Date.now() };
  try {
    const db = await database();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(table, "readwrite");
      const store = tx.objectStore(table);
      store.put(checkpoint, key);
      if (recovered && recovered.key !== key && same(value.local, value.base)) {
        const read = store.get(recovered.key);
        read.onsuccess = () => {
          if (read.result && read.result.savedAt === recovered.value.savedAt && same(read.result.local, recovered.value.local)) store.delete(recovered.key);
        };
      }
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
  } catch {
    localStorage.setItem(key, JSON.stringify(checkpoint));
    return;
  }
  // Only retire the old copy after the replacement transaction commits.
  try {
    const old = localStorage.getItem(key);
    if (old && (JSON.parse(old).savedAt ?? 0) <= checkpoint.savedAt) localStorage.removeItem(key);
    if (recovered && recovered.key !== key && same(value.local, value.base)) {
      const raw = localStorage.getItem(recovered.key);
      if (raw && JSON.stringify(JSON.parse(raw)) === JSON.stringify(recovered.value)) localStorage.removeItem(recovered.key);
    }
  } catch { /* The IndexedDB copy is durable. */ }
}
