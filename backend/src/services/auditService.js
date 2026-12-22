// Writes one row to the append-only audit log: who did what, to which record, and when.
import { query } from "../db/pool.js";

export function recordAudit({ actorId, action, entityType, entityId, details = {} }) {
  return query(
    "INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details) VALUES ($1,$2,$3,$4,$5)",
    [actorId ?? null, action, entityType, String(entityId), details]
  );
}
