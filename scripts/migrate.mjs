import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { neon } from "@neondatabase/serverless";

const databaseUrl =
  process.env.DATABASE_URL_UNPOOLED?.trim() ||
  process.env.DATABASE_URL?.trim();

if (!databaseUrl) {
  console.error(
    "DATABASE_URL_UNPOOLED or DATABASE_URL must be set before running migrations.",
  );
  process.exit(1);
}

const migrationsDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../db/migrations",
);

const sql = neon(databaseUrl);
const entries = await readdir(migrationsDir, { withFileTypes: true });
const migrations = entries
  .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
  .map((entry) => entry.name)
  .sort();

try {
  for (const file of migrations) {
    const contents = await readFile(path.join(migrationsDir, file), "utf8");
    const statements = contents
      .split(/;\s*(?:\r?\n|$)/)
      .map((statement) => statement.trim())
      .filter(Boolean);

    if (statements.length === 0) continue;

    await sql.transaction(
      statements.map((statement) => sql.query(statement)),
    );
    console.log(`Applied ${file} (${statements.length} statements).`);
  }
} catch (error) {
  const message =
    error instanceof Error ? error.message : "Unknown migration error";
  console.error(`Migration failed: ${message}`);
  process.exit(1);
}
