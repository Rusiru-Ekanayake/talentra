# Talentra

AI-assisted hiring system built for our COMP50074 group project (Surge Global, Scenario 02).

The idea is to make CV screening and interviews easier for the hiring team. Talentra checks CVs against the job's scoring criteria and shows the evidence behind each score. The hiring team, not the AI, makes the decisions.

## What it does

- Candidates apply with their email and PDF CV. They can check their status later using their candidate ID and a short private tracking code (like 7K2M-4X9P-W6RT), without signing in.
- HR creates vacancies and CV screening criteria, screens CVs and shortlists candidates for interview. Shortlisting sends the candidate to the interviewer.
- Interviewers prepare CV-based questions, create their own interview rubric for each job role, and submit interview marks and final remarks to the hiring manager.
- Hiring managers review completed interviews and make the final decision.

## Stack

React, Vite, Node.js, Express, PostgreSQL 16 and Ollama (Qwen 3 4B). We use Docker Compose to run the app locally.

## Running locally

Install Git, Docker Desktop and Ollama. Start Docker Desktop and make sure Ollama is running.

In PowerShell:

```powershell
git clone https://github.com/Rusiru-Ekanayake/talentra.git
cd talentra
ollama pull qwen3:4b
Copy-Item .env.example .env
```

Open `.env` and change the database password and JWT secret. Then run:

```powershell
docker compose up --build
```

Open http://localhost:8080. The backend creates the database tables and loads demo data on startup.

To stop the containers, run `docker compose down`. This keeps the database and uploaded files.

### Without Docker

For development, install Node.js 22 and PostgreSQL 16 as well. Create a local PostgreSQL database and user:

```powershell
psql -U postgres -c "CREATE USER talentra WITH PASSWORD 'change-me';"
psql -U postgres -c "CREATE DATABASE talentra OWNER talentra;"
Copy-Item backend/.env.example backend/.env
```

Update `DATABASE_URL` and `JWT_SECRET` in `backend/.env`. The database credentials must match the ones you created. Ollama should be running on port 11434.

Run the backend and frontend in two separate terminals:

```powershell
cd backend
npm install
npm run dev
```

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The backend runs on port 4000.

### Demo accounts

| Username | Role |
| --- | --- |
| pavani.j | HR |
| dasun.p | Interviewer |
| ricky.b | Hiring Manager |
| kavindi.r | Management |

Demo password: `SurgeDemo@2026`. These accounts are for local testing with sample data only. Candidates apply directly from the vacancies page.

### Tests

```powershell
cd backend
npm install
npm test
```

The tests cover scoring, CV anonymisation, evidence checks, role permissions, private application tracking, interview handoff, interview rubrics and scorecards. Some tests use simulated database and AI responses; they do not replace testing the running app.

## Project folders

```
frontend/           React pages, components and API client
backend/src/        API routes, controllers and services
backend/src/services/ai/
                    CV anonymisation, prompts and evidence checks
backend/database/   PostgreSQL schema
backend/test/       Backend tests
docker-compose.yml   Local container setup
```

## Current limitations

- CV anonymisation uses rules and can miss unusual formats.
- Scanned PDFs are not supported yet.
- If Ollama is unavailable or returns an invalid result, screening uses a labelled fallback.
- Candidates need to keep their private tracking code. Code recovery is not implemented yet.
- Application updates are available in the app. Email delivery and expanded reporting are planned for the next sprint.

The app is currently a development prototype. Live end-to-end testing is still needed.
