export type TravelMode = 'DRIVING' | 'TRANSIT' | 'WALKING' | 'BICYCLING';

export type BudgetCategory = 'accommodation' | 'food' | 'transport' | 'activities' | 'misc';

export interface StopLocation {
  id: string;
  name: string;
  category: 'attraction' | 'restaurant' | 'hotel' | 'viewpoint' | 'nature' | 'culture' | 'stop';
  description: string;
  startTime: string;
  durationMinutes: number;
  estimatedCostUsd: number;
  address: string;
  lat: number;
  lng: number;
  placeId?: string;
  googleMapsUri?: string;
  tips?: string;
}

export interface DayPlan {
  dayNumber: number;
  title: string;
  summary: string;
  overnightLocation: string;
  estimatedDayCostUsd: number;
  stops: StopLocation[];
}

export interface BudgetBreakdownItem {
  category: BudgetCategory;
  label: string;
  amountUsd: number;
  percentage: number;
}

export interface GroundedPlace {
  name: string;
  url: string;
  reviewSnippets?: string[];
  category?: string;
}

export interface TripItinerary {
  title: string;
  summary: string;
  origin: string;
  originLat: number;
  originLng: number;
  destination: string;
  destinationLat: number;
  destinationLng: number;
  durationDays: number;
  startDate?: string;
  endDate?: string;
  budgetUsd: number;
  estimatedTotalUsd: number;
  travelers: number;
  travelMode: TravelMode;
  interests: string[];
  foodPreference: string;
  accommodationPreference: string;
  distanceKm: number;
  driveDurationHours: number;
  bestSeason?: string;
  packingTips?: string[];
  budgetBreakdown: BudgetBreakdownItem[];
  days: DayPlan[];
  groundedPlaces?: GroundedPlace[];
}

export interface SavedTripRecord {
  id: number;
  title: string;
  origin: string;
  destination: string;
  durationDays: number;
  budgetUsd: number;
  estimatedTotalUsd: number;
  travelers: number;
  travelMode: TravelMode;
  startDate: string | null;
  endDate: string | null;
  isFavorite: boolean;
  itinerary: TripItinerary;
  createdAt: string;
  updatedAt: string;
}

export interface FavoritePlaceRecord {
  id: number;
  placeKey: string;
  name: string;
  category: string;
  address: string;
  lat: number;
  lng: number;
  googleMapsUri: string | null;
  notes: string | null;
  createdAt: string;
}

export interface UserPreferencesRecord {
  defaultOrigin: string;
  currency: string;
  travelMode: TravelMode;
  travelPace: 'relaxed' | 'balanced' | 'packed';
  foodPreference: string;
  accommodationPreference: string;
  interests: string[];
}

export interface ChatMessageRecord {
  id: number | string;
  tripId: number | null;
  role: 'user' | 'assistant';
  content: string;
  places: GroundedPlace[];
  createdAt: string;
}

export interface TripRequestPayload {
  prompt?: string;
  origin?: string;
  destination?: string;
  durationDays?: number;
  startDate?: string;
  endDate?: string;
  budgetUsd?: number;
  travelers?: number;
  travelMode?: TravelMode;
  interests?: string[];
  foodPreference?: string;
  accommodationPreference?: string;
}
