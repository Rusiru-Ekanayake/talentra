// Reads settings from environment variables in ONE place, so no other file touches process.env.
import fs from "node:fs";

// In development (npm run dev) we read backend/.env if it exists.
// In Docker the values come from docker-compose.yml instead, so there is no file.
if (fs.existsSync(".env")) process.loadEnvFile(".env");

export const config = {
  port: Number(process.env.PORT || 4000),
  databaseUrl: process.env.DATABASE_URL || "postgres://talentra:change-me@localhost:5432/talentra",
  jwtSecret: process.env.JWT_SECRET || "dev-only-secret-change-me",
  ollamaUrl: process.env.OLLAMA_URL || "http://localhost:11434",
  ollamaModel: process.env.OLLAMA_MODEL || "qwen3:4b",
};
