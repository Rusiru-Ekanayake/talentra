import React, { useState } from "react";
import { Lock, User, ArrowRight } from "lucide-react";
import BrandLogo from "../components/BrandLogo";
import { api, setToken } from "../services/api";

export default function SignInPage({ onLogin, onNavigate }) {
  // Start with empty fields so no credentials are pre-selected or pre-filled
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Send username + password to the backend. The SERVER checks the bcrypt hash and,
  // if correct, returns a signed token + the user's role. The browser never sees passwords stored anywhere.
  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const { token, user } = await api.login(username.trim().toLowerCase(), password);
      setToken(token);
      setError("");
      onLogin(user);
    } catch (err) {
      setError(err.status === 401 ? "Invalid username or password." : "Cannot reach the server. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="section-block">
      <div className="container" style={{ maxWidth: 480 }}>
        <div className="job-card" style={{ padding: 28 }}>
          <div style={{ marginBottom: 16 }}>
            <BrandLogo />
          </div>

          <h1 className="section-title" style={{ fontSize: 24, marginBottom: 6 }}>
            Staff sign in
          </h1>
          <p className="step-desc" style={{ marginBottom: 20 }}>
            For authorised recruitment staff only. Candidates can apply and track applications without an account.
          </p>

          <form
            onSubmit={handleSubmit}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div>
              <label
                className="step-title"
                style={{ display: "block", fontSize: 13, marginBottom: 6 }}
              >
                Username
              </label>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "9px 12px",
                  borderRadius: 8,
                  border: "1px solid var(--border-light)",
                  background: "#fff",
                }}
              >
                <User size={16} color="#64748b" />
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your username"
                  style={{
                    border: "none",
                    outline: "none",
                    width: "100%",
                    fontSize: 14,
                  }}
                />
              </div>
            </div>

            <div>
              <label
                className="step-title"
                style={{ display: "block", fontSize: 13, marginBottom: 6 }}
              >
                Password
              </label>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "9px 12px",
                  borderRadius: 8,
                  border: "1px solid var(--border-light)",
                  background: "#fff",
                }}
              >
                <Lock size={16} color="#64748b" />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  style={{
                    border: "none",
                    outline: "none",
                    width: "100%",
                    fontSize: 14,
                  }}
                />
              </div>
            </div>

            {error && (
              <div
                style={{
                  background: "#fdeef0",
                  color: "#b91c1c",
                  padding: "10px 12px",
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              className="btn-red"
              style={{ marginTop: 4, justifyContent: "center" }}
              disabled={isSubmitting}
            >
              <span>{isSubmitting ? "Signing in..." : "Sign in"}</span>
              <ArrowRight size={16} />
            </button>
          </form>

          <div style={{ marginTop: 18 }}>
            <button
              type="button"
              className="view-role-btn"
              onClick={() => onNavigate("home")}
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}