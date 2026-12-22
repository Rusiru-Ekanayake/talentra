// Entry point: creates tables if missing, seeds demo data if empty, then starts the API.
import { app } from "./app.js";
import { config } from "./config/env.js";
import { seedIfEmpty } from "./db/seed.js";
import { createTablesIfMissing } from "./db/migrate.js";

try {
  await createTablesIfMissing();
  await seedIfEmpty();
} catch (err) {
  // Turn the most common database errors into a plain-English message
  const hints = {
    "28P01": "PostgreSQL rejected the username/password. Check DATABASE_URL in backend/.env matches the user you created (README, Option B).",
    "3D000": "The database does not exist yet. Create it (README, Option B, Window 1).",
    "42P01": "A table is missing. Drop and re-create the talentra database, then start again (tables are created automatically).",
    "42501": "The talentra user is not allowed to create tables. Make it the database owner: ALTER DATABASE talentra OWNER TO talentra;",
    ECONNREFUSED: "PostgreSQL is not running on that address/port. Start the PostgreSQL service and check DATABASE_URL.",
  };
  console.error(`\nCannot start Talentra API: ${hints[err.code] || err.message}\n`);
  process.exit(1);
}

app.listen(config.port, () => console.log(`Talentra API listening on port ${config.port}`));
