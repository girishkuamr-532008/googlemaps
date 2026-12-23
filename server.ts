import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  addFavoriteForUser,
  addMessageForUser,
  clearMessagesForUser,
  createTripForUser,
  deleteFavoriteForUser,
  deleteTripForUser,
  getOrCreateUser,
  getUserPreferences,
  listFavoritesForUser,
  listMessagesForUser,
  listTripsForUser,
  toggleTripFavoriteForUser,
  upsertUserPreferences,
} from './src/db/queries.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { generateStructuredItinerary, runTravelAgentChat } from './src/server/geminiAgent.ts';
import type { TripItinerary } from './src/types/travel.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '2mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Validation schemas
const generateTripSchema = z.object({
  prompt: z.string().max(1500).optional(),
  origin: z.string().max(200).optional(),
  destination: z.string().max(200).optional(),
  durationDays: z.number().int().min(1).max(7).optional(),
  startDate: z.string().max(32).optional(),
  endDate: z.string().max(32).optional(),
  budgetUsd: z.number().min(100).max(100000).optional(),
  travelers: z.number().int().min(1).max(20).optional(),
  travelMode: z.enum(['DRIVING', 'TRANSIT', 'WALKING', 'BICYCLING']).optional(),
  interests: z.array(z.string().max(60)).max(15).optional(),
  foodPreference: z.string().max(120).optional(),
  accommodationPreference: z.string().max(120).optional(),
});

const preferencesSchema = z.object({
  defaultOrigin: z.string().min(1).max(200),
  currency: z.string().min(3).max(6),
  travelMode: z.enum(['DRIVING', 'TRANSIT', 'WALKING', 'BICYCLING']),
  travelPace: z.enum(['relaxed', 'balanced', 'packed']),
  foodPreference: z.string().max(120),
  accommodationPreference: z.string().max(120),
  interests: z.array(z.string().max(60)).max(15),
});

const favoriteSchema = z.object({
  placeKey: z.string().min(1).max(300),
  name: z.string().min(1).max(200),
  category: z.string().max(60).default('attraction'),
  address: z.string().max(300).default(''),
  lat: z.number().finite(),
  lng: z.number().finite(),
  googleMapsUri: z.string().max(600).nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
});

const chatSchema = z.object({
  message: z.string().min(1).max(1500),
  tripId: z.number().int().positive().nullable().optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      })
    )
    .max(20)
    .optional(),
  activeTrip: z
    .object({
      title: z.string().max(200),
      origin: z.string().max(200),
      destination: z.string().max(200),
      durationDays: z.number().int().min(1).max(14),
      budgetUsd: z.number().min(0),
      travelers: z.number().int().min(1),
      foodPreference: z.string().max(120),
      accommodationPreference: z.string().max(120),
      destinationLat: z.number().finite().optional(),
      destinationLng: z.number().finite().optional(),
    })
    .nullable()
    .optional(),
  latitude: z.number().finite().optional(),
  longitude: z.number().finite().optional(),
});

async function resolveDbUser(req: AuthRequest) {
  const token = req.user!;
  return getOrCreateUser(
    token.uid,
    token.email ?? `${token.uid}@users.local`,
    typeof token.name === 'string' ? token.name : null,
    typeof token.picture === 'string' ? token.picture : null
  );
}

// ---------- AI Planning Routes (usable signed out or signed in) ----------

app.post('/api/trips/generate', optionalAuth, async (req: AuthRequest, res) => {
  const parsed = generateTripSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please check your trip details and try again.' });
    return;
  }

  const data = parsed.data;
  if (!data.prompt?.trim() && (!data.origin?.trim() || !data.destination?.trim())) {
    res.status(400).json({
      error: 'Please enter a travel request or both a starting location and destination.',
    });
    return;
  }

  try {
    const itinerary = await generateStructuredItinerary(data);
    res.json({ itinerary });
  } catch (err: unknown) {
    console.error('Itinerary generation failed:', err);
    const status =
      typeof (err as { status?: number })?.status === 'number'
        ? (err as { status: number }).status
        : 500;
    const message =
      status === 429
        ? 'AI planning limit reached temporarily. Please wait a moment and try again.'
        : err instanceof Error
          ? err.message
          : 'Failed to generate itinerary. Please try again.';
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  }
});

app.post('/api/chat', optionalAuth, async (req: AuthRequest, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid message.' });
    return;
  }

  const { message, tripId = null, history = [], activeTrip = null, latitude, longitude } =
    parsed.data;

  try {
    const result = await runTravelAgentChat({
      message,
      history,
      activeTrip,
      latitude,
      longitude,
    });

    // Persist chat messages in Cloud SQL PostgreSQL when authenticated
    if (req.user) {
      try {
        const dbUser = await resolveDbUser(req);
        await addMessageForUser(dbUser.id, tripId, 'user', message, []);
        await addMessageForUser(dbUser.id, tripId, 'assistant', result.reply, result.places);
      } catch (dbErr) {
        console.warn('Could not persist chat turn:', dbErr);
      }
    }

    res.json({
      reply: result.reply,
      places: result.places,
    });
  } catch (err: unknown) {
    console.error('Chat agent failed:', err);
    const status =
      typeof (err as { status?: number })?.status === 'number'
        ? (err as { status: number }).status
        : 500;
    const msg =
      status === 429
        ? 'AI chat quota reached temporarily. Please wait a moment and try again.'
        : err instanceof Error
          ? err.message
          : 'Unable to reach the travel assistant right now.';
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: msg });
  }
});

// ---------- Protected PostgreSQL Routes ----------

app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const preferences = await getUserPreferences(dbUser.id);
    res.json({
      user: {
        id: dbUser.id,
        uid: dbUser.uid,
        email: dbUser.email,
        displayName: dbUser.displayName,
        photoUrl: dbUser.photoUrl,
      },
      preferences,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to load account.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/preferences', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const preferences = await getUserPreferences(dbUser.id);
    res.json({ preferences });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to load preferences.';
    res.status(500).json({ error: message });
  }
});

app.put('/api/preferences', requireAuth, async (req: AuthRequest, res) => {
  const parsed = preferencesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid preferences values.' });
    return;
  }

  try {
    const dbUser = await resolveDbUser(req);
    const preferences = await upsertUserPreferences(dbUser.id, parsed.data);
    res.json({ preferences });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to save preferences.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/trips', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const rows = await listTripsForUser(dbUser.id);
    res.json({ trips: rows });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to load saved trips.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/trips', requireAuth, async (req: AuthRequest, res) => {
  const body = req.body as { itinerary?: TripItinerary };
  if (!body?.itinerary || !body.itinerary.title || !body.itinerary.origin || !body.itinerary.destination) {
    res.status(400).json({ error: 'Valid itinerary payload is required.' });
    return;
  }

  try {
    const dbUser = await resolveDbUser(req);
    const saved = await createTripForUser(dbUser.id, body.itinerary);
    res.status(201).json({ trip: saved });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to save trip.';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/trips/:id/favorite', requireAuth, async (req: AuthRequest, res) => {
  const tripId = Number(req.params.id);
  const isFavorite = Boolean(req.body?.isFavorite);
  if (!Number.isInteger(tripId) || tripId <= 0) {
    res.status(400).json({ error: 'Invalid trip ID.' });
    return;
  }

  try {
    const dbUser = await resolveDbUser(req);
    const updated = await toggleTripFavoriteForUser(dbUser.id, tripId, isFavorite);
    if (!updated) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    res.json({ trip: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to update trip.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/trips/:id', requireAuth, async (req: AuthRequest, res) => {
  const tripId = Number(req.params.id);
  if (!Number.isInteger(tripId) || tripId <= 0) {
    res.status(400).json({ error: 'Invalid trip ID.' });
    return;
  }

  try {
    const dbUser = await resolveDbUser(req);
    const deleted = await deleteTripForUser(dbUser.id, tripId);
    if (!deleted) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to delete trip.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/favorites', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const rows = await listFavoritesForUser(dbUser.id);
    res.json({ favorites: rows });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to load favorite places.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/favorites', requireAuth, async (req: AuthRequest, res) => {
  const parsed = favoriteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid place details.' });
    return;
  }

  try {
    const dbUser = await resolveDbUser(req);
    const favorite = await addFavoriteForUser(dbUser.id, parsed.data);
    res.status(201).json({ favorite });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to save favorite place.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/favorites/:id', requireAuth, async (req: AuthRequest, res) => {
  const favId = Number(req.params.id);
  if (!Number.isInteger(favId) || favId <= 0) {
    res.status(400).json({ error: 'Invalid favorite ID.' });
    return;
  }

  try {
    const dbUser = await resolveDbUser(req);
    const deleted = await deleteFavoriteForUser(dbUser.id, favId);
    if (!deleted) {
      res.status(404).json({ error: 'Favorite not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to remove favorite place.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/messages', requireAuth, async (req: AuthRequest, res) => {
  const rawTripId = req.query.tripId;
  const tripId =
    typeof rawTripId === 'string' && rawTripId.trim() !== '' ? Number(rawTripId) : null;
  if (tripId !== null && (!Number.isInteger(tripId) || tripId <= 0)) {
    res.status(400).json({ error: 'Invalid trip ID.' });
    return;
  }

  try {
    const dbUser = await resolveDbUser(req);
    const rows = await listMessagesForUser(dbUser.id, tripId);
    res.json({ messages: rows });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to load messages.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/messages', requireAuth, async (req: AuthRequest, res) => {
  const rawTripId = req.query.tripId;
  const tripId =
    typeof rawTripId === 'string' && rawTripId.trim() !== '' ? Number(rawTripId) : null;

  try {
    const dbUser = await resolveDbUser(req);
    await clearMessagesForUser(dbUser.id, tripId);
    res.json({ cleared: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to clear chat history.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Google Maps AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
