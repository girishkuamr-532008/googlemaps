# External FastAPI + Google ADK + PostgreSQL Deployment Guide

## Why there are two layers in this repository

Google AI Studio executes **Node.js (Vite + Express)** on port 3000 with managed **Cloud SQL for PostgreSQL** and **Google Sign-In (Firebase Auth)**. Because this sandbox does not run a Python/FastAPI daemon or Next.js runtime alongside the live preview:

1. **Live Working Application (root directory)**: Runs end-to-end here using React 19 + TypeScript + Tailwind CSS v4 + Framer Motion + Recharts + `@vis.gl/react-google-maps` + Express (`server.ts`) + `@google/genai` (Gemini Interactions API with structured JSON + Google Maps Grounding) + **Cloud SQL for PostgreSQL** (Drizzle ORM) + **Firebase Authentication**.
2. **External Reference Backend (`/backend-fastapi/`)**: Provides the requested Python 3.12 + FastAPI + Pydantic + SQLAlchemy + Argon2/JWT + Google ADK + Docker Compose source bundle for standalone deployment to **Google Cloud Run** and **Cloud SQL**.

## Running the FastAPI Backend Locally

```bash
cd backend-fastapi
export GEMINI_API_KEY="your-gemini-api-key"
export JWT_SECRET="replace-with-a-long-random-secret"
docker compose up --build
```

## Alembic Migrations

```bash
alembic init alembic
# Point sqlalchemy.url in alembic.ini to DATABASE_URL and target_metadata to models.Base.metadata
alembic revision --autogenerate -m "initial schema"
alembic upgrade head
```

## Deploying to Google Cloud Run

```bash
gcloud run deploy google-maps-ai-api \
  --source ./backend-fastapi \
  --region us-central1 \
  --set-env-vars GEMINI_API_KEY=...,JWT_SECRET=...,DATABASE_URL=...
```
