// Public application receipt: a readable Candidate ID plus a separate unguessable tracking secret.
// Never send the email, name, CV, internal scores, or tracking hash in a status lookup.
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { pool, query } from "../db/pool.js";

export const guestApplySchema = z.object({
  jobId: z.string().trim().min(1).max(60),
  email: z.string().trim().email().max(160).transform(s=>s.toLowerCase()),
  fullName: z.string().trim().max(120).optional().default(""),
  cvText: z.string().max(30000).optional().default(""),
});
// 12 random Crockford Base32 characters = 60 bits, with no I, L, O or U.
const CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export function makeTrackingCode() {
  const raw = Array.from(randomBytes(12), b => CODE_ALPHABET[b & 31]).join("");
  return raw.match(/.{4}/g).join("-");
}
const compactCode = code => code.replace(/[\s-]/g, "").toUpperCase();
const isNewCode = code => /^[0-9A-HJKMNP-TV-Z]{12}$/.test(compactCode(code));
export const trackingSchema = z.object({
  candidateCode: z.string().trim().toUpperCase().regex(/^CAND-\d{4}-\d{3,}$/).max(20),
  trackingCode: z.string().trim().max(40).refine(code => isNewCode(code) || /^[A-Za-z0-9_-]{24}$/.test(code), "Enter the private tracking code from your receipt."),
});
export const trackingHash = code => createHash("sha256").update(/^[A-Za-z0-9_-]{24}$/.test(code) ? code : isNewCode(code) ? compactCode(code) : code).digest("hex");
const hashMatches = (code, stored) => {
  const actual = Buffer.from(trackingHash(code), "hex");
  const expected = typeof stored === "string" && /^[a-f0-9]{64}$/.test(stored) ? Buffer.from(stored,"hex") : Buffer.alloc(32);
  return timingSafeEqual(actual,expected) && Boolean(stored);
};

export async function submitGuestApplication(req,res) {
  res.set?.("Cache-Control","no-store");
  const {jobId,email,fullName,cvText:highlights}=req.body;
  if(!req.cvUpload || req.cvUpload.text.trim().length<30)
    return res.status(400).json({error:"Please attach a readable text-based PDF."});
  const cvText=[req.cvUpload.text,highlights].filter(Boolean).join("\n\n").slice(0,30000);
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    const {rows:[job]}=await client.query("SELECT id FROM jobs WHERE id=$1 AND status='open' FOR SHARE",[jobId]);
    if(!job){await client.query("ROLLBACK");return res.status(404).json({error:"This vacancy is not open."})}
    // Both the check and the unique partial index prevent duplicate guest applications.
    const {rows:[duplicate]}=await client.query("SELECT 1 FROM applications WHERE job_id=$1 AND lower(candidate_email)=$2",[jobId,email]);
    if(duplicate){await client.query("ROLLBACK");return res.status(409).json({error:"An application has already been submitted for this email and vacancy."})}
    const {rows:[{id}]}=await client.query("SELECT nextval('applications_id_seq')::int AS id");
    const num=String(id).padStart(3,"0"), candidateCode="CAND-"+new Date().getUTCFullYear()+"-"+num;
    const trackingCode=makeTrackingCode();
    await client.query(`INSERT INTO applications
      (id,app_code,candidate_code,job_id,cv_file_name,cv_file_path,cv_text,candidate_email,candidate_name,tracking_code_hash)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [id,"APP-"+num,candidateCode,jobId,req.cvUpload.originalName,req.cvUpload.path,cvText,email,fullName||null,trackingHash(trackingCode)]);
    await client.query("INSERT INTO notifications (application_id,template,message) VALUES ($1,$2,$3)",
      [id,"stage_applied","Your application has been received. Keep your private tracking code to check future updates."]);
    await client.query("INSERT INTO audit_logs (actor_id,action,entity_type,entity_id) VALUES (NULL,$1,$2,$3)",
      ["application.created","application","APP-"+num]);
    await client.query("COMMIT");
    req.cvPersisted=true;
    res.status(201).json({candidateCode,trackingCode,status:"applied"});
  }catch(err){
    await client.query("ROLLBACK");
    if(err.code==="23505")return res.status(409).json({error:"An application has already been submitted for this vacancy."});
    throw err;
  }finally{client.release()}
}

export async function trackGuestApplication(req,res){
  res.set?.("Cache-Control","no-store");
  const {candidateCode,trackingCode}=req.body;
  const {rows:[row]}=await query(`SELECT a.id,a.candidate_code,a.tracking_code_hash,a.status,a.applied_at,a.status_updated_at,j.title
    FROM applications a JOIN jobs j ON j.id=a.job_id WHERE a.candidate_code=$1`,[candidateCode]);
  const ok=hashMatches(trackingCode,row?.tracking_code_hash);
  if(!row||!ok)return res.status(404).json({error:"Candidate ID or private tracking code is incorrect."});
  const {rows}=await query("SELECT message,sent_at FROM notifications WHERE application_id=$1 ORDER BY sent_at DESC",[row.id]);
  res.json({candidateCode:row.candidate_code,jobTitle:row.title,status:row.status,
    appliedDate:row.applied_at,statusUpdatedAt:row.status_updated_at,updates:rows.map(n=>({message:n.message,date:n.sent_at}))});
}
