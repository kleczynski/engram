import fs from "node:fs";
import path from "node:path";

import { requireEnv } from "@/lib/env";

const PROJECT_REF = "skjnmileqyxrnjvxipwm";

async function runSql(sql: string, description: string) {
  const token = requireEnv("SUPABASE_ACCESS_TOKEN");
  const response = await fetch(
    `https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query: sql }),
    },
  );

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(
      `Failed to apply ${description} (${response.status}): ${errorText}`,
    );
  }

  console.log(`✓ Successfully applied: ${description}`);
}

async function main() {
  const migrationsDir = path.join(process.cwd(), "supabase", "migrations");
  const migrationFiles = [
    "003_vision_phase_1.sql",
    "004_chunks_and_matryoshka.sql",
    "005_proposals_review_queue.sql",
  ];

  for (const file of migrationFiles) {
    const filePath = path.join(migrationsDir, file);
    if (!fs.existsSync(filePath)) {
      console.warn(`File not found: ${filePath}`);
      continue;
    }

    const sql = fs.readFileSync(filePath, "utf8");
    console.log(`Applying migration ${file}...`);
    await runSql(sql, file);
  }

  console.log("All migrations applied successfully!");
}

main().catch((err) => {
  console.error("Migration error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
