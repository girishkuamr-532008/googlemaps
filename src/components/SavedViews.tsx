import React, { useEffect, useState } from 'react';
import {
  Check,
  ExternalLink,
  Heart,
  MapPin,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  FavoritePlaceRecord,
  SavedTripRecord,
  TravelMode,
  UserPreferencesRecord,
} from '../types/travel.ts';

function SignInPrompt({
  title,
  description,
  onSignIn,
}: {
  title: string;
  description: string;
  onSignIn: () => void;
}) {
  return (
    <div className="max-w-lg mx-auto my-20 px-6 py-12 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
      <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">{title}</h2>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
        {description}
      </p>
      <button
        type="button"
        onClick={onSignIn}
        className="mt-6 inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-blue-700 transition-colors cursor-pointer"
      >
        Sign in with Google
      </button>
    </div>
  );
}

export function MyTripsView({
  trips,
  isSignedIn,
  isLoading,
  onSignIn,
  onOpenTrip,
  onToggleFavorite,
  onDeleteTrip,
  onStartNew,
}: {
  trips: SavedTripRecord[];
  isSignedIn: boolean;
  isLoading: boolean;
  onSignIn: () => void;
  onOpenTrip: (trip: SavedTripRecord) => void;
  onToggleFavorite: (trip: SavedTripRecord) => void;
  onDeleteTrip: (tripId: number) => void;
  onStartNew: () => void;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'favorites'>('all');

  if (!isSignedIn) {
    return (
      <SignInPrompt
        title="Sign in to view your saved trips"
        description="Save generated road trips, bookmark favorite itineraries, and reload routes directly onto Google Maps across devices."
        onSignIn={onSignIn}
      />
    );
  }

  const filtered = trips.filter((trip) => {
    if (filter === 'favorites' && !trip.isFavorite) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      trip.title.toLowerCase().includes(q) ||
      trip.origin.toLowerCase().includes(q) ||
      trip.destination.toLowerCase().includes(q)
    );
  });

  return (
    <div className="max-w-5xl mx-auto px-6 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            My Trips
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {trips.length} saved {trips.length === 1 ? 'itinerary' : 'itineraries'} in your account
          </p>
        </div>
        <button
          type="button"
          onClick={onStartNew}
          className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Plan New Trip
        </button>
      </div>

      <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by destination or title..."
            className="w-full h-10 pl-9 pr-3 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              filter === 'all'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            All Trips
          </button>
          <button
            type="button"
            onClick={() => setFilter('favorites')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              filter === 'favorites'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Favorites
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-36 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-10 py-14 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            {trips.length === 0 ? 'No saved trips yet' : 'No trips match your filter'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Generate a road trip in the Planner and click Save Trip to keep it here.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {filtered.map((trip) => (
            <article
              key={trip.id}
              className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col justify-between gap-4 hover:border-[#2563EB]/60 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-display font-semibold text-slate-900 dark:text-white leading-snug">
                    {trip.title}
                  </h3>
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(trip)}
                    aria-label="Toggle favorite trip"
                    className="p-1.5 rounded-md text-slate-400 hover:text-[#F59E0B] cursor-pointer"
                  >
                    <Heart
                      className={`w-4 h-4 ${
                        trip.isFavorite ? 'fill-[#F59E0B] text-[#F59E0B]' : ''
                      }`}
                    />
                  </button>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {trip.origin} to {trip.destination} · {trip.durationDays} days ·{' '}
                  {trip.travelers} travelers · ${trip.estimatedTotalUsd.toLocaleString('en-US')}
                </p>
                <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                  {trip.itinerary.summary}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => onOpenTrip(trip)}
                  className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  Open on Map
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteTrip(trip.id)}
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function FavoritesView({
  favorites,
  isSignedIn,
  isLoading,
  onSignIn,
  onViewOnMap,
  onRemoveFavorite,
}: {
  favorites: FavoritePlaceRecord[];
  isSignedIn: boolean;
  isLoading: boolean;
  onSignIn: () => void;
  onViewOnMap: (fav: FavoritePlaceRecord) => void;
  onRemoveFavorite: (id: number) => void;
}) {
  if (!isSignedIn) {
    return (
      <SignInPrompt
        title="Sign in to manage favorite places"
        description="Bookmark stops, restaurants, scenic overlooks, and hotels directly from any itinerary or map marker."
        onSignIn={onSignIn}
      />
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-6 py-10">
      <div className="pb-6 border-b border-slate-200 dark:border-slate-800">
        <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
          Favorite Places
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {favorites.length} saved {favorites.length === 1 ? 'stop' : 'stops'} for future road trips
        </p>
      </div>

      {isLoading ? (
        <div className="mt-8 space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-20 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse"
            />
          ))}
        </div>
      ) : favorites.length === 0 ? (
        <div className="mt-10 py-14 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            No favorite places saved yet
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Click the heart icon on any itinerary stop or map InfoWindow to save it here.
          </p>
        </div>
      ) : (
        <div className="mt-6 divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
          {favorites.map((fav) => (
            <div
              key={fav.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
            >
              <div className="flex items-start gap-3 min-w-0">
                <MapPin className="w-4 h-4 text-[#14B8A6] mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {fav.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                    {fav.category} · {fav.address || `${fav.lat.toFixed(4)}, ${fav.lng.toFixed(4)}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onViewOnMap(fav)}
                  className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                >
                  Show on Map
                </button>
                {fav.googleMapsUri && (
                  <a
                    href={fav.googleMapsUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  >
                    Maps
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => onRemoveFavorite(fav.id)}
                  className="p-1.5 rounded-md text-slate-400 hover:text-red-600 cursor-pointer"
                  aria-label="Remove favorite"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const INTEREST_OPTIONS = [
  'Scenic drives',
  'Food',
  'Nature',
  'History',
  'Photography',
  'Architecture',
  'Beaches',
  'Mountains',
  'Coffee',
  'Local markets',
];

export function PreferencesView({
  preferences,
  isSignedIn,
  onSignIn,
  onSave,
}: {
  preferences: UserPreferencesRecord;
  isSignedIn: boolean;
  onSignIn: () => void;
  onSave: (prefs: UserPreferencesRecord) => Promise<void>;
}) {
  const [form, setForm] = useState<UserPreferencesRecord>(preferences);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setForm(preferences);
  }, [preferences]);

  if (!isSignedIn) {
    return (
      <SignInPrompt
        title="Sign in to customize travel preferences"
        description="Save your default starting city, preferred pace, dining style, and travel mode so every new itinerary starts tailored to you."
        onSignIn={onSignIn}
      />
    );
  }

  const toggleInterest = (interest: string) => {
    setForm((prev) => ({
      ...prev,
      interests: prev.interests.includes(interest)
        ? prev.interests.filter((i) => i !== interest)
        : [...prev.interests, interest],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSave(form);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-6 py-10">
      <div className="pb-6 border-b border-slate-200 dark:border-slate-800">
        <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
          Travel Preferences
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Defaults automatically applied when you compose a new itinerary
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-6">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Default Starting Location
            </label>
            <input
              type="text"
              value={form.defaultOrigin}
              onChange={(e) => setForm({ ...form, defaultOrigin: e.target.value })}
              className="w-full h-10 px-3 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Preferred Travel Mode
            </label>
            <select
              value={form.travelMode}
              onChange={(e) => setForm({ ...form, travelMode: e.target.value as TravelMode })}
              className="w-full h-10 px-3 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              <option value="DRIVING">Driving</option>
              <option value="TRANSIT">Public Transit</option>
              <option value="WALKING">Walking</option>
              <option value="BICYCLING">Bicycling</option>
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Trip Pace
            </label>
            <select
              value={form.travelPace}
              onChange={(e) =>
                setForm({
                  ...form,
                  travelPace: e.target.value as UserPreferencesRecord['travelPace'],
                })
              }
              className="w-full h-10 px-3 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              <option value="relaxed">Relaxed (2–3 stops/day)</option>
              <option value="balanced">Balanced (3–4 stops/day)</option>
              <option value="packed">Packed (5+ stops/day)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Food Preference
            </label>
            <input
              type="text"
              value={form.foodPreference}
              onChange={(e) => setForm({ ...form, foodPreference: e.target.value })}
              placeholder="e.g. Vegetarian, Seafood, Street food"
              className="w-full h-10 px-3 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Accommodation Preference
          </label>
          <input
            type="text"
            value={form.accommodationPreference}
            onChange={(e) => setForm({ ...form, accommodationPreference: e.target.value })}
            placeholder="e.g. Boutique hotel, Cabins, Budget inn"
            className="w-full h-10 px-3 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
            Interests
          </label>
          <div className="flex flex-wrap gap-2">
            {INTEREST_OPTIONS.map((interest) => {
              const active = form.interests.includes(interest);
              return (
                <button
                  key={interest}
                  type="button"
                  onClick={() => toggleInterest(interest)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2563EB] text-white border-[#2563EB]'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                  }`}
                >
                  {interest}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0D9488]">
              <Check className="w-3.5 h-3.5" />
              Preferences saved
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
