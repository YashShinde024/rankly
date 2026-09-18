/**
 * Minimal in-memory Firestore stand-in for repository unit tests.
 * Supports only the access patterns firestore-repo actually uses:
 * doc get/set/update/delete (with merge semantics), equality where()
 * queries, transactions, and batches.
 */
type DocRec = { exists: boolean; data?: Record<string, unknown> };
type DocRef = {
  get: () => Promise<{ exists: boolean; data: () => Record<string, unknown> | undefined }>;
  create: (d: Record<string, unknown>) => Promise<void>;
  set: (d: Record<string, unknown>, opts?: { merge?: boolean }) => Promise<void>;
  update: (d: Record<string, unknown>) => Promise<void>;
  delete: () => Promise<void>;
};

/** Emulate Firestore's storage encoding: Dates become Timestamp-like values. */
function fsEncode(v: unknown): unknown {
  if (v instanceof Date) return { toMillis: () => v.getTime() };
  if (Array.isArray(v)) return v.map(fsEncode);
  if (v && typeof v === "object" && v.constructor === Object) {
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, fsEncode(x)]));
  }
  return v;
}

export function makeFakeFirestore() {
  const store = new Map<string, DocRec>();
  let failNextSets = 0;
  let failAllSets = false;

  const snapOf = (rec: DocRec) => ({ exists: rec.exists, data: () => rec.data });
  const docRef = (key: string): DocRef => ({
    get: async () => snapOf(store.get(key)!),
    create: async (d) => {
      if (failAllSets || failNextSets > 0) {
        if (failNextSets > 0) failNextSets--;
        throw new Error("simulated firestore failure");
      }
      const rec = store.get(key)!;
      if (rec.exists) throw new Error("already exists");
      rec.data = fsEncode(d) as Record<string, unknown>;
      rec.exists = true;
    },
    set: async (d, opts) => {
      if (failAllSets || failNextSets > 0) {
        if (failNextSets > 0) failNextSets--;
        throw new Error("simulated firestore failure");
      }
      const rec = store.get(key)!;
      const encoded = fsEncode(d) as Record<string, unknown>;
      rec.data = opts?.merge === false ? { ...encoded } : { ...(rec.data ?? {}), ...encoded };
      rec.exists = true;
    },
    update: async (d) => {
      if (failAllSets) throw new Error("simulated firestore failure");
      const rec = store.get(key)!;
      rec.data = { ...(rec.data ?? {}), ...(fsEncode(d) as Record<string, unknown>) };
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
      orderBy: (field: string, dir: "asc" | "desc" = "asc") => {
        const sortDocs = (docs: Array<{ id: string; data: () => Record<string, unknown> | undefined; ref: DocRef }>) => {
          const key = (d: { data: () => Record<string, unknown> | undefined }) => {
            const v = d.data()?.[field] as { toMillis?: () => number } | number | undefined;
            if (typeof v === "number") return v;
            const ms = v?.toMillis?.();
            return typeof ms === "number" ? ms : 0;
          };
          docs.sort((a, b) => (dir === "desc" ? key(b) - key(a) : key(a) - key(b)));
          return docs;
        };
        const collect = () =>
          sortDocs(
            [...store.entries()]
              .filter(([k, v]) => k.startsWith(`${name}/`) && v.exists)
              .map(([k, v]) => ({ id: k.slice(name.length + 1), data: () => v.data, ref: docRef(k) }))
          );
        const toSnap = (docs: ReturnType<typeof collect>) => ({
          empty: docs.length === 0,
          docs,
          forEach: (cb: (d: (typeof docs)[number]) => void) => docs.forEach(cb),
        });
        return {
          limit: (n: number) => ({
            get: async () => toSnap(collect().slice(0, n)),
          }),
          // Cursor pagination for verified-sites starvation tests: skip everything
          // through the given snapshot (matched by document ID), then limit.
          startAfter: (doc: { id?: string }) => ({
            limit: (n: number) => ({
              get: async () => {
                const docs = collect();
                const idx = docs.findIndex((d) => d.id === doc?.id);
                return toSnap(docs.slice(idx >= 0 ? idx + 1 : 0, (idx >= 0 ? idx + 1 : 0) + n));
              },
            }),
          }),
        };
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
            .map(([k, v]) => ({ id: k.slice(name.length + 1), data: () => v.data, ref: docRef(k) }));
          return {
            empty: docs.length === 0,
            docs,
            forEach: (cb: (d: (typeof docs)[number]) => void) => docs.forEach(cb),
          };
        };
        const chain = {
          get: () => runQuery(),
          limit: (n: number) => ({ get: () => runQuery(n) }),
          orderBy: (field: string, dir: "asc" | "desc" = "asc") => ({
            limit: (n: number) => ({
              get: async () => {
                const res = await runQuery();
                const key = (d: { data: () => Record<string, unknown> | undefined }) => {
                  const v = d.data()?.[field] as { toMillis?: () => number; getTime?: () => number } | number | undefined;
                  if (typeof v === "number") return v;
                  const ms = v?.toMillis?.() ?? v?.getTime?.();
                  return typeof ms === "number" ? ms : 0;
                };
                res.docs.sort((a, b) => (dir === "desc" ? key(b) - key(a) : key(a) - key(b)));
                res.docs = res.docs.slice(0, n);
                return res;
              },
            }),
          }),
        };
        return chain;
      },
    }),
    async runTransaction(fn: (tx: unknown) => Promise<unknown>) {
      // Firestore semantics: writes are BUFFERED inside the transaction and
      // applied atomically at COMMIT time. A failing write surfaces as a
      // rejected transaction — even though tx.set() itself never awaited.
      const ops: Array<["create" | "set" | "update" | "delete", DocRef, Record<string, unknown>?, { merge?: boolean }?]> = [];
      const result = await fn({
        get: async (ref: DocRef) => ref.get(),
        create: (ref: DocRef, d: Record<string, unknown>) => {
          ops.push(["create", ref, d]);
        },
        set: (ref: DocRef, d: Record<string, unknown>, o?: { merge?: boolean }) => {
          ops.push(["set", ref, d, o]);
        },
        update: (ref: DocRef, d: Record<string, unknown>) => {
          ops.push(["update", ref, d]);
        },
        delete: (ref: DocRef) => {
          ops.push(["delete", ref]);
        },
      });
      for (const [op, ref, d, o] of ops) {
        if (failAllSets || failNextSets > 0) {
          if (failNextSets > 0) failNextSets--;
          throw new Error("simulated firestore failure");
        }
        if (op === "create") await ref.create(d!);
        else if (op === "set") await ref.set(d!, o);
        else if (op === "update") await ref.update(d!);
        else await ref.delete();
      }
      return result;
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
