import { sql } from "drizzle-orm";
import { type PostgresJsDatabase, drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "../env";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const globalForDb = globalThis as unknown as { __aissDb?: Db; __aissClient?: postgres.Sql };

/**
 * Privileged connection (table owner, bypasses RLS). Use it only for auth flows
 * and system jobs. Anything acting for a user goes through withUser().
 */
export function systemDb(): Db {
  if (!globalForDb.__aissDb) {
    // prepare:false keeps it compatible with Supabase's transaction pooler.
    const client = postgres(env().DATABASE_URL, { max: 5, prepare: false, onnotice: () => {} });
    globalForDb.__aissClient = client;
    globalForDb.__aissDb = drizzle(client, { schema });
  }
  return globalForDb.__aissDb;
}

/** Runs fn in a transaction as app_user with app.user_id set, so RLS applies. */
export async function withUser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return systemDb().transaction(async (tx) => {
    await tx.execute(sql`set local role app_user`);
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    return fn(tx);
  });
}

/** Closes the pool (tests and scripts). */
export async function closeDb(): Promise<void> {
  await globalForDb.__aissClient?.end();
  globalForDb.__aissClient = undefined;
  globalForDb.__aissDb = undefined;
}
