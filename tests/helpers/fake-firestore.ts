/**
 * Minimal in-memory Firestore stand-in for repository unit tests.
 * Supports only the access patterns firestore-repo actually uses:
 * doc get/set/update/delete (with merge semantics), equality where()
 * queries, transactions, and batches.
 */
type DocRec = { exists: boolean; data?: Record<string, unknown> };
type DocRef = {
  get: () => Promise<{ exists: boolean; data: () => Record<string, unknown> | undefined }>;
  set: (d: Record<string, unknown>, opts?: { merge?: boolean }) => Promise<void>;
  update: (d: Record<string, unknown>) => Promise<void>;
  delete: () => Promise<void>;
};

export function makeFakeFirestore() {
  const store = new Map<string, DocRec>();
  let failNextSets = 0;
  let failAllSets = false;

  const snapOf = (rec: DocRec) => ({ exists: rec.exists, data: () => rec.data });
  const docRef = (key: string): DocRef => ({
    get: async () => snapOf(store.get(key)!),
    set: async (d, opts) => {
      if (failAllSets || failNextSets > 0) {
        if (failNextSets > 0) failNextSets--;
        throw new Error("simulated firestore failure");
      }
      const rec = store.get(key)!;
      rec.data = opts?.merge === false ? { ...d } : { ...(rec.data ?? {}), ...d };
      rec.exists = true;
    },
    update: async (d) => {
      if (failAllSets) throw new Error("simulated firestore failure");
      const rec = store.get(key)!;
      rec.data = { ...(rec.data ?? {}), ...d };
      rec.exists = true;
    },
    delete: async () => {
      if (failAllSets) throw new Error("simulated firestore failure");
      const rec = store.get(key)!;
      rec.exists = false;
      rec.data = undefined;
    },
  });

  return {
    collection: (name: string) => ({
      doc: (id: string): DocRef => {
        const key = `${name}/${id}`;
        if (!store.has(key)) store.set(key, { exists: false });
        return docRef(key);
      },
      where: (field: string, op?: string, value?: unknown) => {
        const matches = (v: DocRec): boolean => {
          const actual = (v.data as Record<string, unknown>)?.[field];
          if (op === undefined || op === "==") return actual === value;
          throw new Error(`unsupported query operator: ${op}`);
        };
        const runQuery = async (max?: number) => {
          const docs = [...store.entries()]
            .filter(([k, v]) => k.startsWith(`${name}/`) && v.exists && matches(v))
            .slice(0, max ?? Number.POSITIVE_INFINITY)
            .map(([k, v]) => ({ id: k, data: () => v.data, ref: docRef(k) }));
          return {
            empty: docs.length === 0,
            docs,
            forEach: (cb: (d: (typeof docs)[number]) => void) => docs.forEach(cb),
          };
        };
        return {
          get: () => runQuery(),
          limit: (n: number) => ({ get: () => runQuery(n) }),
        };
      },
    }),
    async runTransaction(fn: (tx: unknown) => Promise<unknown>) {
      return fn({
        get: async (ref: DocRef) => ref.get(),
        set: (ref: DocRef, d: Record<string, unknown>, o?: { merge?: boolean }) => ref.set(d, o),
        update: (ref: DocRef, d: Record<string, unknown>) => ref.update(d),
        delete: (ref: DocRef) => ref.delete(),
      });
    },
    batch: () => ({
      update: (ref: DocRef, d: Record<string, unknown>) => void ref.update(d),
      delete: (ref: DocRef) => void ref.delete(),
      commit: async () => {},
    }),
    _store: store,
    _failNextSets(n: number) {
      failNextSets = n;
    },
    _failAllSets(v: boolean) {
      failAllSets = v;
    },
  };
}

/** Shared singleton referenced lazily by each test file's getAdminDb mock. */
export const fakeDb = makeFakeFirestore();
