// Builds the Express app (kept separate from server.js so tests can import it without opening a port).
import express from "express";
import helmet from "helmet";
import { query } from "./db/pool.js";
import { authRoutes } from "./routes/authRoutes.js";
import { jobRoutes } from "./routes/jobRoutes.js";
import { rubricRoutes } from "./routes/rubricRoutes.js";
import { applicationRoutes } from "./routes/applicationRoutes.js";
import { guestApplicationRoutes } from "./routes/guestApplicationRoutes.js";
import {securityReviewRoutes} from "./routes/securityReviewRoutes.js";
import { interviewRoutes } from "./routes/interviewRoutes.js";
import { aiStatus } from "./controllers/screeningController.js";
import { requireAuth } from "./middleware/auth.js";

export const app = express();

app.use(helmet());                      // sets safe HTTP headers
app.use(express.json({ limit: "1mb" })); // parses JSON request bodies

// Health check: proves the API is up and can reach PostgreSQL. Used by Docker and during the demo.
app.get("/api/health", async (req, res) => {
  try {
    await query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch {
    res.status(503).json({ status: "degraded", database: "unreachable" });
  }
});

// Feature routes (each file in src/routes is one area of the product)
app.use("/api/auth", authRoutes);
app.use("/api/jobs", jobRoutes);
app.use("/api/rubrics", rubricRoutes);
app.use("/api/applications", applicationRoutes);
app.use("/api/interviews", interviewRoutes);
app.use("/api/security-flags",securityReviewRoutes);
app.use("/api/guest-applications", guestApplicationRoutes);
app.get("/api/ai/status", requireAuth, aiStatus);

// Any error thrown in a route ends up here, so the user gets a clean message and no stack trace.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.expose ? err.message : "Something went wrong" });
});
