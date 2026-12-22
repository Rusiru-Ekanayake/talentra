// Candidate notifications use APPROVED templates only, so no free-text (or AI-written)
// message can ever reach a candidate. For the prototype they are stored in the
// notifications table and shown in the app; an email provider can be plugged in here later.
import { query } from "../db/pool.js";

const TEMPLATES = {
  applied:     "Your application is awaiting review. Please check back for updates.",
  screened:    "The screening stage is complete. The recruitment team will review the findings.",
  shortlisted: "Good news! Your application has been shortlisted. We will contact you about next steps.",
  interview:   "Good news! You have been shortlisted for an interview. The recruitment team will contact you about the next steps.",
  decision_pending: "Your interview has been completed and the hiring team is reviewing the final decision.",
  offer:       "Congratulations! We would like to make you an offer. HR will be in touch shortly.",
  hired:       "Welcome aboard! Your hiring decision has been recorded by the hiring team.",
  rejected:    "Thank you for your interest. After careful review we will not be progressing your application at this time.",
};

export async function sendStageNotification(application, newStatus, db = { query }) {
  const message = TEMPLATES[newStatus];
  if (!message) return;
  await db.query(
    "INSERT INTO notifications (application_id, template, message) VALUES ($1,$2,$3)",
    [application.id, `stage_${newStatus}`, message]
  );
}
