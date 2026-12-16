// A stand-in for the Supabase client. Each query records its table and calls,
// and a handler decides what it returns, so route logic can be checked without
// a database.

export type Call = [method: string, ...args: unknown[]];
export type Query = { table: string; calls: Call[] };
export type Result = { data?: unknown; error?: { message: string } | null; count?: number | null };
type Handler = (query: Query) => Result | undefined;

const METHODS = [
  "select", "insert", "update", "upsert", "delete", "eq", "neq", "gt", "gte", "lt", "lte",
  "in", "or", "order", "limit", "maybeSingle", "single",
];

export function fakeSupabase(handler: Handler = () => undefined) {
  const queries: Query[] = [];
  const storage = {
    uploads: [] as string[],
    removed: [] as string[][],
    failRemove: false,
  };

  function from(table: string) {
    const query: Query = { table, calls: [] };
    queries.push(query);
    const builder: Record<string, unknown> = {};
    for (const method of METHODS) {
      builder[method] = (...args: unknown[]) => {
        query.calls.push([method, ...args]);
        return builder;
      };
    }
    builder.then = (resolve: (value: Result) => unknown, reject: (error: unknown) => unknown) => {
      try {
        const result = handler(query) ?? {};
        return Promise.resolve(resolve({ data: result.data ?? null, error: result.error ?? null, count: result.count ?? null }));
      } catch (error) {
        return Promise.resolve(reject(error));
      }
    };
    return builder;
  }

  const client = {
    from,
    storage: {
      from: (bucket: string) => ({
        createSignedUploadUrl: async (path: string) => {
          storage.uploads.push(`${bucket}/${path}`);
          return { data: { signedUrl: `https://storage.test/upload/${bucket}/${path}?token=t`, token: "t", path }, error: null };
        },
        remove: async (paths: string[]) => {
          if (storage.failRemove) return { data: null, error: { message: "storage is down" } };
          storage.removed.push(paths);
          return { data: [], error: null };
        },
      }),
    },
  };

  return { client, queries, storage };
}

export function has(query: Query, method: string, ...args: unknown[]) {
  return query.calls.some(
    ([name, ...rest]) => name === method && args.every((arg, index) => JSON.stringify(rest[index]) === JSON.stringify(arg)),
  );
}

export function jsonRequest(url: string, body: unknown, init: RequestInit = {}) {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    ...init,
  });
}
