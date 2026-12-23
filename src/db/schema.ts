import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type { GroundedPlace, TripItinerary } from '../types/travel.ts';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userPreferences = pgTable('user_preferences', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  defaultOrigin: text('default_origin').default('San Francisco, CA').notNull(),
  currency: text('currency').default('USD').notNull(),
  travelMode: text('travel_mode').default('DRIVING').notNull(),
  travelPace: text('travel_pace').default('balanced').notNull(),
  foodPreference: text('food_preference').default('Local specialties').notNull(),
  accommodationPreference: text('accommodation_preference').default('Boutique hotel').notNull(),
  interests: jsonb('interests').$type<string[]>().default([]).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const trips = pgTable('trips', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  origin: text('origin').notNull(),
  destination: text('destination').notNull(),
  durationDays: integer('duration_days').notNull(),
  budgetUsd: integer('budget_usd').notNull(),
  estimatedTotalUsd: integer('estimated_total_usd').notNull(),
  travelers: integer('travelers').default(2).notNull(),
  travelMode: text('travel_mode').default('DRIVING').notNull(),
  startDate: text('start_date'),
  endDate: text('end_date'),
  isFavorite: boolean('is_favorite').default(false).notNull(),
  itinerary: jsonb('itinerary').$type<TripItinerary>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const favorites = pgTable(
  'favorites',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    placeKey: text('place_key').notNull(),
    name: text('name').notNull(),
    category: text('category').default('attraction').notNull(),
    address: text('address').default('').notNull(),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    googleMapsUri: text('google_maps_uri'),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('favorites_user_place_idx').on(table.userId, table.placeKey)]
);

export const conversationMessages = pgTable('conversation_messages', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  tripId: integer('trip_id').references(() => trips.id, { onDelete: 'set null' }),
  role: text('role').notNull(),
  content: text('content').notNull(),
  places: jsonb('places').$type<GroundedPlace[]>().default([]).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  preferences: one(userPreferences, {
    fields: [users.id],
    references: [userPreferences.userId],
  }),
  trips: many(trips),
  favorites: many(favorites),
  messages: many(conversationMessages),
}));

export const tripsRelations = relations(trips, ({ one, many }) => ({
  user: one(users, {
    fields: [trips.userId],
    references: [users.id],
  }),
  messages: many(conversationMessages),
}));

export const favoritesRelations = relations(favorites, ({ one }) => ({
  user: one(users, {
    fields: [favorites.userId],
    references: [users.id],
  }),
}));

export const conversationMessagesRelations = relations(conversationMessages, ({ one }) => ({
  user: one(users, {
    fields: [conversationMessages.userId],
    references: [users.id],
  }),
  trip: one(trips, {
    fields: [conversationMessages.tripId],
    references: [trips.id],
  }),
}));
