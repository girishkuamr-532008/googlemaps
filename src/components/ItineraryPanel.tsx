import { useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Heart,
  MapPin,
  RotateCcw,
} from 'lucide-react';
import { BudgetPanel } from './BudgetPanel.tsx';
import type { StopLocation, TripItinerary } from '../types/travel.ts';

interface ItineraryPanelProps {
  itinerary: TripItinerary;
  selectedDay: number | null;
  onSelectDay: (day: number | null) => void;
  selectedStopId: string | null;
  onSelectStop: (stop: StopLocation) => void;
  favoriteKeys: Set<string>;
  onToggleFavoriteStop: (stop: StopLocation) => void;
  onSaveTrip: () => void;
  isSavingTrip: boolean;
  isSaved: boolean;
  onReset: () => void;
}

const CATEGORY_LABELS: Record<StopLocation['category'], string> = {
  attraction: 'Attraction',
  restaurant: 'Dining',
  hotel: 'Stay',
  viewpoint: 'Viewpoint',
  nature: 'Nature',
  culture: 'Culture',
  stop: 'Stop',
};

function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h} hr`;
}

export function ItineraryPanel({
  itinerary,
  selectedDay,
  onSelectDay,
  selectedStopId,
  onSelectStop,
  favoriteKeys,
  onToggleFavoriteStop,
  onSaveTrip,
  isSavingTrip,
  isSaved,
  onReset,
}: ItineraryPanelProps) {
  const [activeTab, setActiveTab] = useState<'itinerary' | 'budget' | 'places'>('itinerary');
  const [collapsedDays, setCollapsedDays] = useState<Record<number, boolean>>({});

  const toggleDayExpand = (dayNum: number) => {
    setCollapsedDays((prev) => ({ ...prev, [dayNum]: !prev[dayNum] }));
  };

  const groundedPlaces = itinerary.groundedPlaces ?? [];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
            {itinerary.title}
          </h2>
          <button
            type="button"
            onClick={onReset}
            title="Start a new trip"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          <span>
            {itinerary.origin} to {itinerary.destination}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {itinerary.durationDays} {itinerary.durationDays === 1 ? 'day' : 'days'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {itinerary.travelers} {itinerary.travelers === 1 ? 'traveler' : 'travelers'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
            ${Math.round(itinerary.estimatedTotalUsd).toLocaleString('en-US')} est.
          </span>
        </div>

        <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {itinerary.summary}
        </p>

        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={onSaveTrip}
            disabled={isSavingTrip || isSaved}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              isSaved
                ? 'bg-[#14B8A6] text-white'
                : 'bg-[#2563EB] text-white hover:bg-blue-700 disabled:opacity-60'
            }`}
          >
            {isSaved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
            {isSaved ? 'Saved to My Trips' : isSavingTrip ? 'Saving...' : 'Save Trip'}
          </button>
          <a
            href={`https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
              itinerary.origin
            )}&destination=${encodeURIComponent(itinerary.destination)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 transition-colors"
          >
            Open Route
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
        {(
          [
            { id: 'itinerary', label: 'Itinerary' },
            { id: 'budget', label: 'Budget' },
            { id: 'places', label: `Places (${groundedPlaces.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 py-1.5 px-3 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'budget' && <BudgetPanel itinerary={itinerary} />}

      {activeTab === 'places' && (
        <div className="space-y-3 py-2">
          {groundedPlaces.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
              Verified Google Maps place references will appear here for generated routes. Ask the
              Travel Agent Chat tab for specific stops or restaurants anytime.
            </p>
          ) : (
            groundedPlaces.map((place) => (
              <a
                key={place.url}
                href={place.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group block p-3.5 bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl hover:border-[#2563EB] transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <MapPin className="w-4 h-4 text-[#14B8A6] shrink-0" />
                    <span className="text-sm font-medium text-slate-900 dark:text-white group-hover:text-[#2563EB] truncate">
                      {place.name}
                    </span>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#2563EB] shrink-0" />
                </div>
                {place.reviewSnippets && place.reviewSnippets[0] && (
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                    "{place.reviewSnippets[0]}"
                  </p>
                )}
              </a>
            ))
          )}
        </div>
      )}

      {activeTab === 'itinerary' && (
        <div className="space-y-4">
          {itinerary.days.map((day) => {
            const isCollapsed = Boolean(collapsedDays[day.dayNumber]);
            const isFocusedDay = selectedDay === day.dayNumber;
            return (
              <section
                key={day.dayNumber}
                className={`border rounded-xl overflow-hidden transition-colors ${
                  isFocusedDay
                    ? 'border-[#2563EB] bg-white dark:bg-slate-900'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                }`}
              >
                <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => onSelectDay(isFocusedDay ? null : day.dayNumber)}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <span className="font-semibold text-[#2563EB]">Day {day.dayNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span>${Math.round(day.estimatedDayCostUsd)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{day.overnightLocation}</span>
                    </div>
                    <h3 className="mt-0.5 text-sm font-display font-semibold text-slate-900 dark:text-white truncate">
                      {day.title}
                    </h3>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleDayExpand(day.dayNumber)}
                    aria-label={isCollapsed ? 'Expand day' : 'Collapse day'}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {isCollapsed ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronUp className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {!isCollapsed && (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {day.stops.map((stop, idx) => {
                      const isSelected = stop.id === selectedStopId;
                      const favKey = `${stop.name}|${stop.lat.toFixed(3)}`;
                      const isFav = favoriteKeys.has(favKey);
                      return (
                        <div
                          key={stop.id}
                          onClick={() => {
                            if (selectedDay !== null && selectedDay !== day.dayNumber) {
                              onSelectDay(day.dayNumber);
                            }
                            onSelectStop(stop);
                          }}
                          className={`px-4 py-3 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-blue-50/70 dark:bg-blue-950/30'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                                <span className="font-semibold text-slate-700 dark:text-slate-300">
                                  {idx + 1}.
                                </span>
                                <span>{stop.startTime}</span>
                                <span aria-hidden="true">·</span>
                                <span>{formatMinutes(stop.durationMinutes)}</span>
                                <span aria-hidden="true">·</span>
                                <span>{CATEGORY_LABELS[stop.category] ?? stop.category}</span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {stop.estimatedCostUsd > 0
                                    ? `$${stop.estimatedCostUsd}`
                                    : 'Free'}
                                </span>
                              </div>
                              <h4 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                                {stop.name}
                              </h4>
                              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                                {stop.description}
                              </p>
                              {stop.tips && (
                                <p className="mt-1.5 text-[11px] text-[#0D9488] dark:text-[#2DD4BF]">
                                  Tip: {stop.tips}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-col items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleFavoriteStop(stop);
                                }}
                                aria-label="Save place to favorites"
                                className="p-1.5 rounded-md text-slate-400 hover:text-[#F59E0B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Heart
                                  className={`w-4 h-4 ${
                                    isFav ? 'fill-[#F59E0B] text-[#F59E0B]' : ''
                                  }`}
                                />
                              </button>
                              {stop.googleMapsUri && (
                                <a
                                  href={stop.googleMapsUri}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  aria-label="Open on Google Maps"
                                  className="p-1.5 rounded-md text-slate-400 hover:text-[#2563EB] hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}

          {itinerary.packingTips && itinerary.packingTips.length > 0 && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Preparation Notes
              </h4>
              <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400 list-disc pl-4">
                {itinerary.packingTips.slice(0, 5).map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
