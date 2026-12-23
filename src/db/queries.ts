import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  conversationMessages,
  favorites,
  trips,
  userPreferences,
  users,
} from './schema.ts';
import type {
  GroundedPlace,
  TravelMode,
  TripItinerary,
  UserPreferencesRecord,
} from '../types/travel.ts';

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null,
  photoUrl?: string | null
) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName ?? null,
        photoUrl: photoUrl ?? null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName ?? null,
          photoUrl: photoUrl ?? null,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Unable to sync user profile. Please try again.', { cause: error });
  }
}

export async function getUserPreferences(userId: number): Promise<UserPreferencesRecord> {
  try {
    const rows = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);

    if (rows.length === 0) {
      return {
        defaultOrigin: 'San Francisco, CA',
        currency: 'USD',
        travelMode: 'DRIVING',
        travelPace: 'balanced',
        foodPreference: 'Local specialties',
        accommodationPreference: 'Boutique hotel',
        interests: ['Scenic drives', 'Food', 'Nature'],
      };
    }

    const row = rows[0];
    return {
      defaultOrigin: row.defaultOrigin,
      currency: row.currency,
      travelMode: (row.travelMode as TravelMode) || 'DRIVING',
      travelPace: (row.travelPace as 'relaxed' | 'balanced' | 'packed') || 'balanced',
      foodPreference: row.foodPreference,
      accommodationPreference: row.accommodationPreference,
      interests: Array.isArray(row.interests) ? row.interests : [],
    };
  } catch (error) {
    console.error('Failed to fetch preferences:', error);
    throw new Error('Unable to load preferences. Please try again.', { cause: error });
  }
}

export async function upsertUserPreferences(
  userId: number,
  prefs: UserPreferencesRecord
): Promise<UserPreferencesRecord> {
  try {
    const rows = await db
      .insert(userPreferences)
      .values({
        userId,
        defaultOrigin: prefs.defaultOrigin,
        currency: prefs.currency,
        travelMode: prefs.travelMode,
        travelPace: prefs.travelPace,
        foodPreference: prefs.foodPreference,
        accommodationPreference: prefs.accommodationPreference,
        interests: prefs.interests,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: {
          defaultOrigin: prefs.defaultOrigin,
          currency: prefs.currency,
          travelMode: prefs.travelMode,
          travelPace: prefs.travelPace,
          foodPreference: prefs.foodPreference,
          accommodationPreference: prefs.accommodationPreference,
          interests: prefs.interests,
          updatedAt: new Date(),
        },
      })
      .returning();

    const row = rows[0];
    return {
      defaultOrigin: row.defaultOrigin,
      currency: row.currency,
      travelMode: row.travelMode as TravelMode,
      travelPace: row.travelPace as 'relaxed' | 'balanced' | 'packed',
      foodPreference: row.foodPreference,
      accommodationPreference: row.accommodationPreference,
      interests: Array.isArray(row.interests) ? row.interests : [],
    };
  } catch (error) {
    console.error('Failed to save preferences:', error);
    throw new Error('Unable to save preferences. Please try again.', { cause: error });
  }
}

export async function listTripsForUser(userId: number) {
  try {
    return await db
      .select()
      .from(trips)
      .where(eq(trips.userId, userId))
      .orderBy(desc(trips.updatedAt));
  } catch (error) {
    console.error('Failed to list trips:', error);
    throw new Error('Unable to load saved trips. Please try again.', { cause: error });
  }
}

export async function createTripForUser(userId: number, itinerary: TripItinerary) {
  try {
    const rows = await db
      .insert(trips)
      .values({
        userId,
        title: itinerary.title,
        origin: itinerary.origin,
        destination: itinerary.destination,
        durationDays: Math.max(1, Math.round(itinerary.durationDays || 1)),
        budgetUsd: Math.max(0, Math.round(itinerary.budgetUsd || 0)),
        estimatedTotalUsd: Math.max(0, Math.round(itinerary.estimatedTotalUsd || 0)),
        travelers: Math.max(1, Math.round(itinerary.travelers || 1)),
        travelMode: itinerary.travelMode || 'DRIVING',
        startDate: itinerary.startDate ?? null,
        endDate: itinerary.endDate ?? null,
        isFavorite: false,
        itinerary,
        updatedAt: new Date(),
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Failed to create trip:', error);
    throw new Error('Unable to save trip. Please try again.', { cause: error });
  }
}

export async function toggleTripFavoriteForUser(userId: number, tripId: number, isFavorite: boolean) {
  try {
    const rows = await db
      .update(trips)
      .set({ isFavorite, updatedAt: new Date() })
      .where(and(eq(trips.id, tripId), eq(trips.userId, userId)))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    console.error('Failed to update trip favorite:', error);
    throw new Error('Unable to update trip. Please try again.', { cause: error });
  }
}

export async function deleteTripForUser(userId: number, tripId: number) {
  try {
    const rows = await db
      .delete(trips)
      .where(and(eq(trips.id, tripId), eq(trips.userId, userId)))
      .returning({ id: trips.id });
    return rows.length > 0;
  } catch (error) {
    console.error('Failed to delete trip:', error);
    throw new Error('Unable to delete trip. Please try again.', { cause: error });
  }
}

export async function listFavoritesForUser(userId: number) {
  try {
    return await db
      .select()
      .from(favorites)
      .where(eq(favorites.userId, userId))
      .orderBy(desc(favorites.createdAt));
  } catch (error) {
    console.error('Failed to list favorites:', error);
    throw new Error('Unable to load favorites. Please try again.', { cause: error });
  }
}

export async function addFavoriteForUser(
  userId: number,
  input: {
    placeKey: string;
    name: string;
    category: string;
    address: string;
    lat: number;
    lng: number;
    googleMapsUri?: string | null;
    notes?: string | null;
  }
) {
  try {
    const rows = await db
      .insert(favorites)
      .values({
        userId,
        placeKey: input.placeKey,
        name: input.name,
        category: input.category,
        address: input.address,
        lat: input.lat,
        lng: input.lng,
        googleMapsUri: input.googleMapsUri ?? null,
        notes: input.notes ?? null,
      })
      .onConflictDoUpdate({
        target: [favorites.userId, favorites.placeKey],
        set: {
          name: input.name,
          category: input.category,
          address: input.address,
          lat: input.lat,
          lng: input.lng,
          googleMapsUri: input.googleMapsUri ?? null,
          notes: input.notes ?? null,
        },
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Failed to save favorite place:', error);
    throw new Error('Unable to save favorite place. Please try again.', { cause: error });
  }
}

export async function deleteFavoriteForUser(userId: number, favoriteId: number) {
  try {
    const rows = await db
      .delete(favorites)
      .where(and(eq(favorites.id, favoriteId), eq(favorites.userId, userId)))
      .returning({ id: favorites.id });
    return rows.length > 0;
  } catch (error) {
    console.error('Failed to delete favorite:', error);
    throw new Error('Unable to remove favorite. Please try again.', { cause: error });
  }
}

export async function listMessagesForUser(userId: number, tripId: number | null) {
  try {
    const condition =
      tripId !== null
        ? and(eq(conversationMessages.userId, userId), eq(conversationMessages.tripId, tripId))
        : eq(conversationMessages.userId, userId);

    const rows = await db
      .select()
      .from(conversationMessages)
      .where(condition)
      .orderBy(conversationMessages.createdAt)
      .limit(60);
    return rows;
  } catch (error) {
    console.error('Failed to load conversation history:', error);
    throw new Error('Unable to load chat history. Please try again.', { cause: error });
  }
}

export async function addMessageForUser(
  userId: number,
  tripId: number | null,
  role: 'user' | 'assistant',
  content: string,
  places: GroundedPlace[] = []
) {
  try {
    const rows = await db
      .insert(conversationMessages)
      .values({
        userId,
        tripId,
        role,
        content,
        places,
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Failed to store conversation message:', error);
    throw new Error('Unable to save message. Please try again.', { cause: error });
  }
}

export async function clearMessagesForUser(userId: number, tripId: number | null) {
  try {
    const condition =
      tripId !== null
        ? and(eq(conversationMessages.userId, userId), eq(conversationMessages.tripId, tripId))
        : eq(conversationMessages.userId, userId);
    await db.delete(conversationMessages).where(condition);
  } catch (error) {
    console.error('Failed to clear conversation history:', error);
    throw new Error('Unable to clear chat history. Please try again.', { cause: error });
  }
}
