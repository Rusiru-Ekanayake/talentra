// One shared PostgreSQL connection pool for the whole backend.
// Every query uses $1, $2 placeholders so user input can never become SQL (prevents SQL injection).
import pg from "pg";
import { config } from "../config/env.js";

export const pool = new pg.Pool({ connectionString: config.databaseUrl });

// Small helper so controllers can write: const { rows } = await query("SELECT ...", [value])
export const query = (text, params) => pool.query(text, params);
