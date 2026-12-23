# Google Maps AI

An intelligent agent-based travel planning and road trip recommendation system built with interactive Google Maps, Gemini AI (`@google/genai` Interactions API), Google Maps Grounding, budget analytics, Google Sign-In, and PostgreSQL persistence.

Project URL: https://roadtrip-ai-9336.ai.studio/
## Overview

Google Maps AI lets travelers describe a trip in natural language or enter structured preferences (origin, destination, duration, dates, budget, travelers, transport mode, food, and lodging) to generate realistic day-by-day itineraries plotted directly on an interactive Google Map.

### Core Features

- **Natural Language & Structured Trip Planner**: Compose trips via free-form prompts, a guided form with Google Places Autocomplete, or starter scenic routes.
- **Interactive Google Maps (`@vis.gl/react-google-maps`)**:
  - Modern **Routes API** integration (`Route.computeRoutes()`) with multi-stop road polylines, live distance/duration calculations, and travel mode switching (`DRIVING`, `TRANSIT`, `WALKING`, `BICYCLING`).
  - Numbered `AdvancedMarker` pins color-coded by stop category with interactive `InfoWindow` previews.
  - Day-by-day route filtering and click-to-focus synchronization with the itinerary timeline.
- **Gemini AI Travel Agent (Server-Side)**:
  - Generates structured JSON day-by-day itineraries using `ai.interactions.create` (`gemini-helium`).
  - Multi-turn **Travel Agent Chat** grounded with **Google Maps Grounding**, returning clickable Google Maps links and review snippets.
- **Budget Visualization (`Recharts`)**: Category donut chart (accommodation, food, transport, activities, misc) and daily spend bar chart compared against your average daily target.
- **Accounts & PostgreSQL Persistence**:
  - Google Sign-In via Firebase Authentication with server-side ID token verification (`firebase-admin`).
  - Cloud SQL for PostgreSQL database managed with Drizzle ORM storing `users`, `user_preferences`, `trips`, `favorites`, and `conversation_messages`.
- **Dual-Theme UI**: Full light and dark mode support built with Tailwind CSS v4.

## Project Architecture

```text
User
  -> React 19 + Vite + TypeScript Frontend (@vis.gl/react-google-maps, Recharts, Framer Motion)
  -> Express Server (server.ts)
      -> Firebase Admin Auth Verification
      -> @google/genai (Gemini Interactions API + Google Maps Grounding)
      -> Drizzle ORM -> Cloud SQL for PostgreSQL
```

### Key Directories

| Path | Description |
| --- | --- |
| `src/App.tsx` | Application shell, top navigation, dual-theme toggle, planner modes, and account sync |
| `src/components/TravelMap.tsx` | Interactive Google Map, `Route.computeRoutes()`, `AdvancedMarker`, `InfoWindow`, and `PlaceAutocompleteElement` |
| `src/components/ItineraryPanel.tsx` | Expandable day-by-day stop timeline, Budget tab, and Grounded Places tab |
| `src/components/BudgetPanel.tsx` | Recharts category breakdown and daily spend charts |
| `src/components/ChatPanel.tsx` | Multi-turn Gemini travel assistant with verified Google Maps links |
| `src/components/SavedViews.tsx` | `My Trips`, `Favorites`, and `Preferences` views backed by PostgreSQL |
| `src/server/geminiAgent.ts` | Server-side Gemini structured itinerary generation and Maps grounding chat |
| `src/db/` | Drizzle PostgreSQL schema, lazy `pg.Pool` connection, and typed query helpers |
| `src/lib/` | Firebase client Auth and server-side Firebase Admin token verification |
| `server.ts` | Express backend mounting Vite middleware in development and serving API routes |
| `backend-fastapi/` | Standalone Python 3.12 + FastAPI + Google ADK + SQLAlchemy + JWT/Argon2 + Docker Compose reference backend |

## Environment Variables

Configure these environment variables locally (never commit secret values):

| Variable | Description |
| --- | --- |
| `GEMINI_API_KEY` | Gemini API key used server-side by `@google/genai` |
| `VITE_GOOGLE_MAPS_API_KEY` | Google Maps Platform API key for Maps JavaScript, Routes, and Places (New) |
| `APP_URL` | Hosted application URL |
| `SQL_HOST` | PostgreSQL host or Cloud SQL Unix socket directory |
| `SQL_USER` | PostgreSQL runtime username |
| `SQL_PASSWORD` | PostgreSQL runtime password |
| `SQL_DB_NAME` | PostgreSQL database name |
| `SQL_ADMIN_USER` | PostgreSQL admin username (for Drizzle schema pushes) |
| `SQL_ADMIN_PASSWORD` | PostgreSQL admin password (for Drizzle schema pushes) |

## Local Development (Live Node.js App)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Push the PostgreSQL schema (requires admin database credentials):
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts
   ```
3. Start the full-stack development server on port `3000`:
   ```bash
   npm run dev
   ```
4. Type-check and build for production:
   ```bash
   npm run lint
   npm run build
   npm start
   ```

## External Python / FastAPI Reference Backend

Google AI Studio executes the Node.js (React + Vite + Express + Cloud SQL PostgreSQL) application directly. A separate **Python + FastAPI + Google ADK + SQLAlchemy + PostgreSQL + Docker Compose** backend bundle is included in [`backend-fastapi/`](./backend-fastapi/) for standalone deployment to Google Cloud Run or local Docker environments. See [`backend-fastapi/SETUP_GUIDE.md`](./backend-fastapi/SETUP_GUIDE.md) for Alembic migration and deployment commands.

## Google Maps Platform Notice

- **Usage Attribution & Modern APIs**: Uses Maps JavaScript API (`@vis.gl/react-google-maps`), Routes API (`Route.computeRoutes`), Places API (New) (`PlaceAutocompleteElement`), and Grounding with Google Maps in the Gemini API.
- **API Key Restrictions**: Before production deployment, restrict your API key by HTTP referrers and required APIs via the [Google Cloud API key restrictions guide](https://docs.cloud.google.com/api-keys/docs/add-restrictions-api-keys).
- **Terms & Billing**: Usage of Google Maps Platform services may incur costs against your Google Cloud billing account and is subject to the [Google Maps Platform Terms of Service](https://cloud.google.com/maps-platform/terms).
