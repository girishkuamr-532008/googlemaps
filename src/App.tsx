import React, { useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Compass,
  Loader2,
  LogOut,
  Moon,
  Sun,
} from 'lucide-react';
import { ChatPanel } from './components/ChatPanel.tsx';
import { ItineraryPanel } from './components/ItineraryPanel.tsx';
import { FavoritesView, MyTripsView, PreferencesView } from './components/SavedViews.tsx';
import { PlaceSearchInput, TravelMap } from './components/TravelMap.tsx';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import type {
  ChatMessageRecord,
  FavoritePlaceRecord,
  SavedTripRecord,
  StopLocation,
  TravelMode,
  TripItinerary,
  UserPreferencesRecord,
} from './types/travel.ts';

type AppView = 'planner' | 'trips' | 'favorites' | 'preferences';
type PlannerMode = 'prompt' | 'details' | 'chat';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || '';

const DEFAULT_PREFERENCES: UserPreferencesRecord = {
  defaultOrigin: 'San Francisco, CA',
  currency: 'USD',
  travelMode: 'DRIVING',
  travelPace: 'balanced',
  foodPreference: 'Local specialties',
  accommodationPreference: 'Boutique hotel',
  interests: ['Scenic drives', 'Food', 'Nature'],
};

const STARTER_ROUTES = [
  {
    title: 'Pacific Coast Highway',
    subtitle: 'San Francisco to Big Sur · 3 days · $1,400',
    image: '/src/assets/images/route_pacific_coast_1798020109640.jpg',
    prompt:
      'Plan a 3-day scenic road trip from San Francisco to Big Sur, CA for 2 travelers with a $1,400 budget. Focus on coastal viewpoints, local seafood, and boutique inns.',
  },
  {
    title: 'Swiss Alpine Pass Loop',
    subtitle: 'Zurich to Interlaken · 4 days · $2,200',
    image: '/src/assets/images/route_alpine_pass_1798020108884.jpg',
    prompt:
      'Plan a 4-day scenic driving loop from Zurich to Interlaken and Lauterbrunnen in Switzerland for 2 travelers with a $2,200 budget, alpine passes, lakes, and regional dining.',
  },
  {
    title: 'Kyoto & Mountain Temples',
    subtitle: 'Kyoto to Amanohashidate · 3 days · $1,200',
    image: '/src/assets/images/route_kyoto_autumn_1798020109373.jpg',
    prompt:
      'Plan a 3-day cultural road trip starting in Kyoto visiting historic wooden temples, scenic mountain roads, and traditional dining for 2 travelers with a $1,200 budget.',
  },
];

export default function App() {
  const [view, setView] = useState<AppView>('planner');
  const [plannerMode, setPlannerMode] = useState<PlannerMode>('prompt');
  const [isDark, setIsDark] = useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  // Auth & PostgreSQL state
  const [user, setUser] = useState<User | null>(null);
  const [preferences, setPreferences] = useState<UserPreferencesRecord>(DEFAULT_PREFERENCES);
  const [savedTrips, setSavedTrips] = useState<SavedTripRecord[]>([]);
  const [favorites, setFavorites] = useState<FavoritePlaceRecord[]>([]);
  const [isLoadingTrips, setIsLoadingTrips] = useState(false);
  const [isLoadingFavorites, setIsLoadingFavorites] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: 'info' | 'error' } | null>(null);

  // Active Planner state
  const [promptText, setPromptText] = useState('');
  const [origin, setOrigin] = useState('San Francisco, CA');
  const [destination, setDestination] = useState('');
  const [durationDays, setDurationDays] = useState(3);
  const [startDate, setStartDate] = useState('');
  const [budgetUsd, setBudgetUsd] = useState(1400);
  const [travelers, setTravelers] = useState(2);
  const [travelMode, setTravelMode] = useState<TravelMode>('DRIVING');
  const [foodPreference, setFoodPreference] = useState('Local specialties');
  const [accommodationPreference, setAccommodationPreference] = useState('Boutique hotel');
  const [interestsInput, setInterestsInput] = useState('Scenic drives, Food, Nature');

  const [itinerary, setItinerary] = useState<TripItinerary | null>(null);
  const [activeTripId, setActiveTripId] = useState<number | null>(null);
  const [isSavedCurrent, setIsSavedCurrent] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSavingTrip, setIsSavingTrip] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [focusFavorite, setFocusFavorite] = useState<FavoritePlaceRecord | null>(null);

  // Chat state
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [isSendingChat, setIsSendingChat] = useState(false);

  const showToast = (message: string, tone: 'info' | 'error' = 'info') => {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 3200);
  };

  // Sync Tailwind v4 class-based dark mode on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  // Listen for Case A Google Maps Demo Key quota events
  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Auth listener & initial Postgres hydration
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setSavedTrips([]);
        setFavorites([]);
        return;
      }

      setIsLoadingTrips(true);
      setIsLoadingFavorites(true);
      try {
        const [meRes, tripsRes, favsRes, msgsRes] = await Promise.all([
          authFetch('/api/me'),
          authFetch('/api/trips'),
          authFetch('/api/favorites'),
          authFetch('/api/messages'),
        ]);

        if (meRes.ok) {
          const meData = await meRes.json();
          if (meData.preferences) {
            const p = meData.preferences as UserPreferencesRecord;
            setPreferences(p);
            setOrigin(p.defaultOrigin);
            setTravelMode(p.travelMode);
            setFoodPreference(p.foodPreference);
            setAccommodationPreference(p.accommodationPreference);
            setInterestsInput((p.interests ?? []).join(', '));
          }
        }
        if (tripsRes.ok) {
          const tData = await tripsRes.json();
          setSavedTrips(tData.trips ?? []);
        }
        if (favsRes.ok) {
          const fData = await favsRes.json();
          setFavorites(fData.favorites ?? []);
        }
        if (msgsRes.ok) {
          const mData = await msgsRes.json();
          setMessages(mData.messages ?? []);
        }
      } catch (err) {
        console.error('Failed to sync account data:', err);
      } finally {
        setIsLoadingTrips(false);
        setIsLoadingFavorites(false);
      }
    });
    return unsub;
  }, []);

  const favoriteKeys = useMemo(() => {
    const set = new Set<string>();
    for (const fav of favorites) {
      set.add(fav.placeKey);
    }
    return set;
  }, [favorites]);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      showToast('Signed in successfully');
    } catch (err) {
      console.error('Sign in failed:', err);
      showToast('Could not complete Google Sign-In. Please try again.', 'error');
    }
  };

  const handleSignOut = async () => {
    await logOut();
    showToast('Signed out');
  };

  const runGenerateTrip = async (overridePrompt?: string) => {
    setGenerateError(null);
    setIsGenerating(true);
    setFocusFavorite(null);

    const payload =
      overridePrompt || plannerMode === 'prompt'
        ? {
            prompt: (overridePrompt ?? promptText).trim(),
            travelMode,
            foodPreference,
            accommodationPreference,
          }
        : {
            origin: origin.trim(),
            destination: destination.trim(),
            durationDays,
            startDate: startDate || undefined,
            budgetUsd,
            travelers,
            travelMode,
            interests: interestsInput
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            foodPreference,
            accommodationPreference,
          };

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user) {
        const token = await user.getIdToken();
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch('/api/trips/generate', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate itinerary.');
      }

      const nextItinerary = data.itinerary as TripItinerary;
      setItinerary(nextItinerary);
      setActiveTripId(null);
      setIsSavedCurrent(false);
      setSelectedDay(null);
      setSelectedStopId(null);
      setTravelMode(nextItinerary.travelMode || travelMode);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate itinerary.';
      setGenerateError(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveTrip = async () => {
    if (!itinerary) return;
    if (!user) {
      showToast('Please sign in with Google to save trips.');
      void handleSignIn();
      return;
    }

    setIsSavingTrip(true);
    try {
      const res = await authFetch('/api/trips', {
        method: 'POST',
        body: JSON.stringify({ itinerary }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save trip.');
      const saved = data.trip as SavedTripRecord;
      setSavedTrips((prev) => [saved, ...prev]);
      setActiveTripId(saved.id);
      setIsSavedCurrent(true);
      showToast('Trip saved to My Trips');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save trip.', 'error');
    } finally {
      setIsSavingTrip(false);
    }
  };

  const handleToggleFavoriteTrip = async (trip: SavedTripRecord) => {
    try {
      const res = await authFetch(`/api/trips/${trip.id}/favorite`, {
        method: 'PATCH',
        body: JSON.stringify({ isFavorite: !trip.isFavorite }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update trip.');
      setSavedTrips((prev) => prev.map((t) => (t.id === trip.id ? data.trip : t)));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update favorite.', 'error');
    }
  };

  const handleDeleteTrip = async (tripId: number) => {
    try {
      const res = await authFetch(`/api/trips/${tripId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Could not delete trip.');
      setSavedTrips((prev) => prev.filter((t) => t.id !== tripId));
      if (activeTripId === tripId) {
        setActiveTripId(null);
        setIsSavedCurrent(false);
      }
      showToast('Trip deleted');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete trip.', 'error');
    }
  };

  const handleToggleFavoriteStop = async (stop: StopLocation) => {
    if (!user) {
      showToast('Please sign in with Google to bookmark places.');
      void handleSignIn();
      return;
    }

    const placeKey = `${stop.name}|${stop.lat.toFixed(3)}`;
    const existing = favorites.find((f) => f.placeKey === placeKey);

    try {
      if (existing) {
        const res = await authFetch(`/api/favorites/${existing.id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Could not remove place.');
        setFavorites((prev) => prev.filter((f) => f.id !== existing.id));
        showToast('Removed from Favorites');
      } else {
        const res = await authFetch('/api/favorites', {
          method: 'POST',
          body: JSON.stringify({
            placeKey,
            name: stop.name,
            category: stop.category,
            address: stop.address || '',
            lat: stop.lat,
            lng: stop.lng,
            googleMapsUri: stop.googleMapsUri ?? null,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not save place.');
        setFavorites((prev) => [data.favorite, ...prev]);
        showToast('Saved to Favorites');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update favorites.', 'error');
    }
  };

  const handleRemoveFavorite = async (id: number) => {
    try {
      const res = await authFetch(`/api/favorites/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Could not remove favorite.');
      setFavorites((prev) => prev.filter((f) => f.id !== id));
      showToast('Removed from Favorites');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove favorite.', 'error');
    }
  };

  const handleSavePreferences = async (nextPrefs: UserPreferencesRecord) => {
    const res = await authFetch('/api/preferences', {
      method: 'PUT',
      body: JSON.stringify(nextPrefs),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not save preferences.');
    setPreferences(data.preferences);
    setOrigin(data.preferences.defaultOrigin);
    setTravelMode(data.preferences.travelMode);
    setFoodPreference(data.preferences.foodPreference);
    setAccommodationPreference(data.preferences.accommodationPreference);
    setInterestsInput((data.preferences.interests ?? []).join(', '));
  };

  const handleSendChat = async (messageText: string) => {
    const userMsg: ChatMessageRecord = {
      id: `u-${Date.now()}`,
      tripId: activeTripId,
      role: 'user',
      content: messageText,
      places: [],
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setIsSendingChat(true);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user) {
        const token = await user.getIdToken();
        headers.Authorization = `Bearer ${token}`;
      }

      const history = [...messages.slice(-8)].map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: messageText,
          tripId: activeTripId,
          history,
          activeTrip: itinerary
            ? {
                title: itinerary.title,
                origin: itinerary.origin,
                destination: itinerary.destination,
                durationDays: itinerary.durationDays,
                budgetUsd: itinerary.budgetUsd,
                travelers: itinerary.travelers,
                foodPreference: itinerary.foodPreference,
                accommodationPreference: itinerary.accommodationPreference,
                destinationLat: itinerary.destinationLat,
                destinationLng: itinerary.destinationLng,
              }
            : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Chat request failed.');

      const assistantMsg: ChatMessageRecord = {
        id: `a-${Date.now()}`,
        tripId: activeTripId,
        role: 'assistant',
        content: data.reply,
        places: data.places ?? [],
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach travel agent.';
      showToast(msg, 'error');
    } finally {
      setIsSendingChat(false);
    }
  };

  const handleClearChat = async () => {
    setMessages([]);
    if (user) {
      try {
        await authFetch('/api/messages', { method: 'DELETE' });
      } catch {
        // Ignore clear error
      }
    }
  };

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'planner', label: 'Planner' },
    { id: 'trips', label: 'My Trips' },
    { id: 'favorites', label: 'Favorites' },
    { id: 'preferences', label: 'Preferences' },
  ];

  return (
    <APIProvider apiKey={MAPS_API_KEY} language="en">
      <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-900 dark:text-slate-100">
        {/* Case A Demo Key Quota Notice */}
        {quotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        {/* Strict 3-Zone Top Bar */}
        <header className="h-16 sticky top-0 z-40 px-4 sm:px-6 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => setView('planner')}
            className="text-lg font-display font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Google Maps AI
          </button>

          {/* Zone 2: 4 single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#2563EB] border-[#2563EB]'
                      : 'text-slate-600 dark:text-slate-300 border-transparent hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary Auth action */}
          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <div className="flex items-center gap-2.5">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Account'}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-[#2563EB] text-white text-xs font-semibold flex items-center justify-center">
                    {(user.email || 'U')[0].toUpperCase()}
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg hover:bg-blue-700 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                Sign In
              </button>
            )}
          </div>
        </header>

        {/* Mobile compact nav strip */}
        <nav className="md:hidden flex items-center justify-around border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-2 text-xs font-medium">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              className={`px-2.5 py-1 rounded-md whitespace-nowrap cursor-pointer ${
                view === item.id
                  ? 'text-[#2563EB] bg-blue-50 dark:bg-blue-950/50'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Main Content */}
        <main className="flex-1 flex flex-col">
          {view === 'planner' && (
            <div className="flex-1 flex flex-col lg:flex-row">
              {/* Left Planning & Itinerary Column */}
              <aside className="w-full lg:w-[460px] xl:w-[500px] shrink-0 bg-[#F8FAFC] dark:bg-[#0F172A] border-r border-slate-200 dark:border-slate-800 lg:h-[calc(100vh-64px)] lg:overflow-y-auto planner-scroll">
                <div className="p-5 sm:p-6 space-y-5">
                  {/* Workspace toolbar: Mode segmented switch + Theme toggle */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg flex-1">
                      {(
                        [
                          { id: 'prompt', label: 'Prompt' },
                          { id: 'details', label: 'Trip Details' },
                          { id: 'chat', label: 'Chat' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setPlannerMode(m.id)}
                          className={`flex-1 py-1.5 px-2.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                            plannerMode === m.id
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsDark((d) => !d)}
                      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                      className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
                    >
                      {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Planner Inputs */}
                  {plannerMode === 'chat' ? (
                    <ChatPanel
                      messages={messages}
                      isSending={isSendingChat}
                      onSendMessage={handleSendChat}
                      onClearHistory={handleClearChat}
                      activeTrip={itinerary}
                      isSignedIn={Boolean(user)}
                    />
                  ) : (
                    <>
                      {!itinerary && (
                        <div className="space-y-1.5">
                          <h1 className="text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
                            Plan your next road trip on Google Maps
                          </h1>
                          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                            Describe your route in plain language or set exact dates, budget, and
                            stops.
                          </p>
                        </div>
                      )}

                      {plannerMode === 'prompt' ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void runGenerateTrip();
                          }}
                          className="space-y-3"
                        >
                          <textarea
                            value={promptText}
                            onChange={(e) => setPromptText(e.target.value)}
                            rows={3}
                            placeholder="Example: 4-day coastal road trip from San Francisco to Santa Barbara for 2 people under $1,800 with seafood stops and ocean overlooks..."
                            className="w-full p-3.5 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB] resize-none leading-relaxed"
                          />
                          <button
                            type="submit"
                            disabled={isGenerating || !promptText.trim()}
                            className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            {isGenerating ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Planning route and stops...
                              </>
                            ) : (
                              <>
                                Generate Itinerary
                                <ArrowRight className="w-4 h-4" />
                              </>
                            )}
                          </button>
                        </form>
                      ) : (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void runGenerateTrip();
                          }}
                          className="space-y-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
                        >
                          <div>
                            <label
                              htmlFor="origin-input"
                              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                            >
                              Starting Location
                            </label>
                            <PlaceSearchInput
                              id="origin-input"
                              value={origin}
                              onChange={setOrigin}
                              placeholder="City or starting address"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="dest-input"
                              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                            >
                              Destination
                            </label>
                            <PlaceSearchInput
                              id="dest-input"
                              value={destination}
                              onChange={setDestination}
                              placeholder="Where are you heading?"
                            />
                          </div>

                          <div className="grid grid-cols-3 gap-2.5">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                Days
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={7}
                                value={durationDays}
                                onChange={(e) => setDurationDays(Number(e.target.value) || 1)}
                                className="w-full h-10 px-3 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                Travelers
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={16}
                                value={travelers}
                                onChange={(e) => setTravelers(Number(e.target.value) || 1)}
                                className="w-full h-10 px-3 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                Budget ($)
                              </label>
                              <input
                                type="number"
                                min={100}
                                step={100}
                                value={budgetUsd}
                                onChange={(e) => setBudgetUsd(Number(e.target.value) || 500)}
                                className="w-full h-10 px-3 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono tabular-nums"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                Start Date
                              </label>
                              <input
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="w-full h-10 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                Transport
                              </label>
                              <select
                                value={travelMode}
                                onChange={(e) => setTravelMode(e.target.value as TravelMode)}
                                className="w-full h-10 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                              >
                                <option value="DRIVING">Driving</option>
                                <option value="TRANSIT">Transit</option>
                                <option value="WALKING">Walking</option>
                                <option value="BICYCLING">Bicycling</option>
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                Food Preference
                              </label>
                              <input
                                type="text"
                                value={foodPreference}
                                onChange={(e) => setFoodPreference(e.target.value)}
                                className="w-full h-10 px-3 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                Lodging Style
                              </label>
                              <input
                                type="text"
                                value={accommodationPreference}
                                onChange={(e) => setAccommodationPreference(e.target.value)}
                                className="w-full h-10 px-3 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                              Interests
                            </label>
                            <input
                              type="text"
                              value={interestsInput}
                              onChange={(e) => setInterestsInput(e.target.value)}
                              placeholder="Scenic drives, Food, Nature, Museums"
                              className="w-full h-10 px-3 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                            />
                          </div>

                          <button
                            type="submit"
                            disabled={isGenerating || !origin.trim() || !destination.trim()}
                            className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            {isGenerating ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Generating route...
                              </>
                            ) : (
                              'Generate Itinerary'
                            )}
                          </button>
                        </form>
                      )}

                      {generateError && (
                        <div className="px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                          {generateError}
                        </div>
                      )}

                      <AnimatePresence mode="wait">
                        {itinerary ? (
                          <motion.div
                            key={itinerary.title}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.2 }}
                          >
                            <ItineraryPanel
                              itinerary={itinerary}
                              selectedDay={selectedDay}
                              onSelectDay={setSelectedDay}
                              selectedStopId={selectedStopId}
                              onSelectStop={(stop) => setSelectedStopId(stop.id)}
                              favoriteKeys={favoriteKeys}
                              onToggleFavoriteStop={handleToggleFavoriteStop}
                              onSaveTrip={handleSaveTrip}
                              isSavingTrip={isSavingTrip}
                              isSaved={isSavedCurrent}
                              onReset={() => {
                                setItinerary(null);
                                setActiveTripId(null);
                                setIsSavedCurrent(false);
                                setSelectedDay(null);
                                setSelectedStopId(null);
                              }}
                            />
                          </motion.div>
                        ) : (
                          !isGenerating && (
                            <motion.div
                              key="starters"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              className="pt-2 space-y-3"
                            >
                              <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                                <Compass className="w-3.5 h-3.5 text-[#14B8A6]" />
                                <span>Starter routes</span>
                              </div>
                              <div className="space-y-3">
                                {STARTER_ROUTES.map((route) => (
                                  <button
                                    key={route.title}
                                    type="button"
                                    onClick={() => {
                                      setPromptText(route.prompt);
                                      setPlannerMode('prompt');
                                      void runGenerateTrip(route.prompt);
                                    }}
                                    className="group relative w-full h-28 rounded-xl overflow-hidden text-left border border-slate-200 dark:border-slate-800 bg-slate-900 cursor-pointer"
                                  >
                                    <img
                                      src={route.image}
                                      alt={route.title}
                                      referrerPolicy="no-referrer"
                                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
                                    <div className="relative h-full p-4 flex flex-col justify-end">
                                      <h3 className="text-sm font-display font-semibold text-white">
                                        {route.title}
                                      </h3>
                                      <p className="text-xs text-slate-200/90 tabular-nums">
                                        {route.subtitle}
                                      </p>
                                    </div>
                                  </button>
                                ))}
                              </div>
                            </motion.div>
                          )
                        )}
                      </AnimatePresence>
                    </>
                  )}
                </div>
              </aside>

              {/* Right Full-Height Interactive Google Map */}
              <section className="relative w-full h-[540px] sm:h-[600px] lg:flex-1 lg:min-w-0 lg:h-[calc(100vh-64px)] lg:sticky lg:top-16 shrink-0">
                <TravelMap
                  itinerary={itinerary}
                  selectedDay={selectedDay}
                  onSelectDay={setSelectedDay}
                  selectedStopId={selectedStopId}
                  onSelectStop={(stop) => setSelectedStopId(stop ? stop.id : null)}
                  travelMode={travelMode}
                  onTravelModeChange={setTravelMode}
                  favoriteKeys={favoriteKeys}
                  onToggleFavoriteStop={handleToggleFavoriteStop}
                  focusFavorite={focusFavorite}
                  isDark={isDark}
                />
              </section>
            </div>
          )}

          {view === 'trips' && (
            <MyTripsView
              trips={savedTrips}
              isSignedIn={Boolean(user)}
              isLoading={isLoadingTrips}
              onSignIn={handleSignIn}
              onOpenTrip={(trip) => {
                setItinerary(trip.itinerary);
                setActiveTripId(trip.id);
                setIsSavedCurrent(true);
                setSelectedDay(null);
                setSelectedStopId(null);
                setFocusFavorite(null);
                setTravelMode(trip.travelMode);
                setView('planner');
              }}
              onToggleFavorite={handleToggleFavoriteTrip}
              onDeleteTrip={handleDeleteTrip}
              onStartNew={() => setView('planner')}
            />
          )}

          {view === 'favorites' && (
            <FavoritesView
              favorites={favorites}
              isSignedIn={Boolean(user)}
              isLoading={isLoadingFavorites}
              onSignIn={handleSignIn}
              onViewOnMap={(fav) => {
                setFocusFavorite(fav);
                setView('planner');
              }}
              onRemoveFavorite={handleRemoveFavorite}
            />
          )}

          {view === 'preferences' && (
            <PreferencesView
              preferences={preferences}
              isSignedIn={Boolean(user)}
              onSignIn={handleSignIn}
              onSave={handleSavePreferences}
            />
          )}
        </main>

        {/* Subtle toast notice */}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg text-xs font-medium shadow-lg ${
                toast.tone === 'error'
                  ? 'bg-red-600 text-white'
                  : 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
              }`}
            >
              {toast.message}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </APIProvider>
  );
}
