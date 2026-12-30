# Talentra

Talentra is an AI-assisted recruitment system developed for our COMP50074 group project based on the Surge Global client scenario.

The main purpose of the application is to simplify CV screening and help recruitment teams assess candidates more consistently. The system provides scores and supporting evidence based on job requirements, while the final hiring decision remains with the hiring team.

## Main features

- Candidates can apply for vacancies by submitting their email address and PDF CV. They can track their application using their candidate ID and private tracking code.
- HR can create vacancies, define screening criteria, review CV scores and shortlist candidates.
- Interviewers prepare candidate-specific questions using the HR-approved rubric and submit independent interview marks and feedback.
- Hiring managers can review interview results and make the final recruitment decision.

## Technologies used

- Frontend: React and Vite
- Backend: Node.js and Express
- Database: PostgreSQL 16
- AI model: Qwen3 4B through Ollama
- Containerisation: Docker Compose
- Version control: Git and GitHub

## Running the application

### Using Docker

Make sure Git, Docker Desktop and Ollama are installed before running the application.

Open PowerShell and run:

```powershell
git clone https://github.com/Rusiru-Ekanayake/talentra.git
cd talentra
ollama pull qwen3:4b
Copy-Item .env.example .env
```

Update the database password and JWT secret in the `.env` file.

Start the application using:

```powershell
docker compose up --build
```

Once the containers are running, open:

http://localhost:8080

The database tables and sample data are created automatically on startup.

To stop the application:

```powershell
docker compose down
```

The database records and uploaded files will be retained.

### Running without Docker

For local development, install Node.js 22, PostgreSQL 16 and Ollama.

Create the PostgreSQL user and database:

```powershell
psql -U postgres -c "CREATE USER talentra WITH PASSWORD 'change-me';"
psql -U postgres -c "CREATE DATABASE talentra OWNER talentra;"
Copy-Item backend/.env.example backend/.env
```

Replace `change-me` with your own local database password.

Update `DATABASE_URL` and `JWT_SECRET` in `backend/.env` and make sure Ollama is running on port 11434.

Start the backend:

```powershell
cd backend
npm install
npm run dev
```

Open another terminal and start the frontend:

```powershell
cd frontend
npm install
npm run dev
```

Frontend: http://localhost:5173

Backend: http://localhost:4000

## Demo accounts

| Username | Role |
| --- | --- |
| pavani.j | HR |
| dasun.p | Interviewer |
| ricky.b | Hiring Manager |
| kavindi.r | Management |

Demo password: `SurgeDemo@2026`

These accounts are intended for local testing with sample data only. Do not expose the demo application publicly using these credentials.

Candidates do not require an account to apply for vacancies.

## Testing

To run the backend tests:

```powershell
cd backend
npm install
npm test
```

The tests cover CV screening, score calculation, anonymisation, evidence verification, user permissions, application tracking and interview workflows.

Some tests use simulated database and AI responses. Further testing is required with the complete application running.

Frontend logic tests:

```powershell
cd frontend
node --test test/*.test.js
npm run build
```

### Recruitment pipeline and security review

The HR Pipeline shows the seven recruitment stages, live screening marks, assigned interviewers and security review cases. A completed CV screening appears in Screened even if the stored application decision is still Applied.

Security review tables are created automatically on backend startup, including existing PostgreSQL databases. Existing flagged screenings are backfilled without duplicating detection records. A pending security flag prevents a recruitment decision. A confirmed concern prevents further progression until cleared; an authorised human can reject with a recorded reason. Neither detection nor a security review automatically rejects a candidate. Detection is heuristic and cannot guarantee detection of every prompt injection.

Existing HR, interviewer and hiring-manager responsibilities are preserved. The database retains flag detections, review history and recruitment audit entries.

### Interviewer workspace

The interviewer workspace has four main pages: Interviews, AI Questions, Assessment and Interview Review. The HR-approved rubric version used for CV screening automatically defines the interview skills and maximum marks; no separate rubric publication is required. Personalised questions use each skill's screening marks and verified CV evidence to assess gaps, probe depth or verify claims. Each question is automatically associated with its original skill, with integer marks distributed within the criterion's fixed maximum. Interview marks are independently awarded by the interviewer.

Scorecards support question-level marks and observations, structured feedback, saved drafts and an optional AI summary grounded in the recorded observations. Only interviewers enter marks. Submitting a completed scorecard moves the candidate to Awaiting Final Decision. The Hiring Manager receives separate CV and interview scores, the rubric version, and the submitted notes and recommendation.

Interview Review combines explicit phrase rules with a contextual relevance check in the existing Qwen summary request. Independent lines, sentences and list items are checked separately. The backend validates source IDs, concern categories and exact quoted personal evidence, excludes only validated flags from the summary and preserves the original notes. Saved AI flags are revalidated under updated evidence rules, and a previously unsupported flag on a technical observation is retired with its original record retained in the audit log. The summary follows the same four headings as the Assessment form: Candidate strengths, Areas for improvement, Technical observations and Overall interview feedback. Identical observations are included once; structured feedback takes priority and relevant question and criterion notes may support those four sections. Mixed statements that cannot be safely separated are reviewed together. Standalone topic labels are not treated as personal judgments by the AI-only check. Interviewers may correct an AI-only false positive with a recorded job-relevance rationale; the original flag is audited, the exact reviewed note is eligible for a regenerated summary, and any explicit rule match still applies. Interviewers can revise the notes or record a rationale before submitting; retained flags and the human review are visible to the Hiring Manager. If Qwen is unavailable, the rule-based check and manual review remain available. These advisory checks can miss or incorrectly flag observations; they do not assign marks, establish discrimination or make hiring decisions.

The additive shared-rubric migration runs on backend startup. Existing submitted scorecards and current legacy drafts retain their original rubric. Previously approved questions without a current assessment may require reapproval after automatic association with the HR rubric. AI feedback summaries can be omitted when unavailable or outdated.

## Project structure

```text
talentra/
├── frontend/           # React application
├── backend/
│   ├── src/            # API routes, controllers and services
│   ├── database/       # PostgreSQL database schema
│   └── test/           # Backend tests
├── docker-compose.yml
├── .env.example
└── README.md
```

## Current limitations

- CV anonymisation may not identify personal information in every CV format.
- Scanned PDF documents are not currently supported.
- A keyword-based fallback is used when Ollama cannot return a valid response.
- Candidates must retain their private tracking code, as code recovery has not been implemented.
- Email notifications and extended management reporting are planned for the next sprint.

Talentra is currently a development prototype. Further end-to-end testing and improvements are planned for Sprint 2.
