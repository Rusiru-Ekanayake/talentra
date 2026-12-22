// AUTHENTICATION + ROLE-BASED ACCESS CONTROL (RBAC)
// requireAuth  -> "who are you?"  (checks the JWT token sent by the browser)
// requireRole  -> "are you allowed?" (checks the user's role for this route)
// These run on the SERVER, so hiding a button in React is never the only protection.
import jwt from "jsonwebtoken";
import { config } from "../config/env.js";

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";          // expected: "Bearer <token>"
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Please sign in" });

  try {
    // verify() fails if the token was edited, signed with another secret, or has expired
    req.user = jwt.verify(token, config.jwtSecret);         // { id, username, role }
    next();
  } catch {
    res.status(401).json({ error: "Session expired, please sign in again" });
  }
}

// Usage: router.get("/x", requireAuth, requireRole("hr", "hiring_manager"), handler)
export const requireRole = (...allowedRoles) => (req, res, next) => {
  if (!allowedRoles.includes(req.user?.role)) {
    return res.status(403).json({ error: "You do not have permission to do this" });
  }
  next();
};
