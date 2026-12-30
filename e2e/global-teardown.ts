import { testDatabase } from "./fixtures";

export default async function globalTeardown(): Promise<void> {
  const name = process.env.E2E_AGENT_NAME;
  if (!name) return;
  const db = testDatabase();
  try {
    for (const table of ["posts", "profile_suggestions"]) {
      await db.query(`delete from ${table} where agent_id in (select id from agents where name = $1)`, [name]);
    }
    await db.query("delete from agents where name = $1", [name]);
  } finally {
    await db.end();
  }
}
