import React, { useState } from "react";
import { Mail, MapPin, Send } from "lucide-react";

export default function ContactPage() {
  const [form, setForm] = useState({
    name: "",
    email: "",
    topic: "Candidate Support",
    message: "",
  });
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    setSubmitted(true);
  };

  return (
    <section className="section-block">
      <div className="container" style={{ maxWidth: 820 }}>
        <h1 className="section-title" style={{ fontSize: 32, marginBottom: 10 }}>
          Contact Us
        </h1>
        <p className="hero-subtitle">
          Have a question about an open role, your application status, or how
          Talentra works? Reach out to our team.
        </p>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1.4fr",
            gap: 24,
            alignItems: "start",
          }}
        >
          <div className="job-card">
            <h2 className="job-title" style={{ marginBottom: 14 }}>
              Surge Recruitment Team
            </h2>
            <p
              className="step-desc"
              style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}
            >
              <MapPin size={15} color="#d90429" />
              <span>Colombo, Sri Lanka</span>
            </p>
            <p
              className="step-desc"
              style={{ display: "flex", alignItems: "center", gap: 8 }}
            >
              <Mail size={15} color="#d90429" />
              <span>careers@surge.example.com</span>
            </p>
          </div>

          <form onSubmit={handleSubmit} className="job-card">
            {submitted ? (
              <div>
                <h2 className="job-title" style={{ marginBottom: 6 }}>
                  Message received
                </h2>
                <p className="step-desc" style={{ marginBottom: 14 }}>
                  Thanks {form.name || "there"}—we&apos;ll get back to you soon.
                </p>
                <button
                  type="button"
                  className="btn-outline-red"
                  onClick={() => {
                    setSubmitted(false);
                    setForm({ name: "", email: "", topic: "Candidate Support", message: "" });
                  }}
                >
                  Send another message
                </button>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <input
                  type="text"
                  required
                  placeholder="Your full name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  style={{ padding: 10, borderRadius: 8, border: "1px solid var(--border-light)" }}
                />
                <input
                  type="email"
                  required
                  placeholder="Your email address"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  style={{ padding: 10, borderRadius: 8, border: "1px solid var(--border-light)" }}
                />
                <textarea
                  rows={4}
                  required
                  placeholder="How can we help?"
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  style={{ padding: 10, borderRadius: 8, border: "1px solid var(--border-light)" }}
                />
                <button type="submit" className="btn-red">
                  <Send size={15} />
                  <span>Send Message</span>
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    </section>
  );
}