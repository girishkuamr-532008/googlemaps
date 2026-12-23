import { GoogleGenAI } from '@google/genai';
import type {
  GroundedPlace,
  TripItinerary,
  TripRequestPayload,
} from '../types/travel.ts';

let sharedAi: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  if (!sharedAi) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
    }
    sharedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedAi;
}

const ITINERARY_JSON_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Concise, inviting title for the road trip or itinerary.' },
    summary: { type: 'string', description: '2-3 sentence overview of the route and highlights.' },
    origin: { type: 'string' },
    originLat: { type: 'number' },
    originLng: { type: 'number' },
    destination: { type: 'string' },
    destinationLat: { type: 'number' },
    destinationLng: { type: 'number' },
    durationDays: { type: 'integer' },
    budgetUsd: { type: 'number' },
    estimatedTotalUsd: { type: 'number' },
    travelers: { type: 'integer' },
    travelMode: {
      type: 'string',
      enum: ['DRIVING', 'TRANSIT', 'WALKING', 'BICYCLING'],
    },
    interests: { type: 'array', items: { type: 'string' } },
    foodPreference: { type: 'string' },
    accommodationPreference: { type: 'string' },
    distanceKm: { type: 'number' },
    driveDurationHours: { type: 'number' },
    bestSeason: { type: 'string' },
    packingTips: { type: 'array', items: { type: 'string' } },
    budgetBreakdown: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          category: {
            type: 'string',
            enum: ['accommodation', 'food', 'transport', 'activities', 'misc'],
          },
          label: { type: 'string' },
          amountUsd: { type: 'number' },
          percentage: { type: 'number' },
        },
        required: ['category', 'label', 'amountUsd', 'percentage'],
      },
    },
    days: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          dayNumber: { type: 'integer' },
          title: { type: 'string' },
          summary: { type: 'string' },
          overnightLocation: { type: 'string' },
          estimatedDayCostUsd: { type: 'number' },
          stops: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                name: { type: 'string' },
                category: {
                  type: 'string',
                  enum: ['attraction', 'restaurant', 'hotel', 'viewpoint', 'nature', 'culture', 'stop'],
                },
                description: { type: 'string' },
                startTime: { type: 'string', description: '24-hour time e.g. 09:30' },
                durationMinutes: { type: 'integer' },
                estimatedCostUsd: { type: 'number' },
                address: { type: 'string' },
                lat: { type: 'number' },
                lng: { type: 'number' },
                tips: { type: 'string' },
              },
              required: [
                'id',
                'name',
                'category',
                'description',
                'startTime',
                'durationMinutes',
                'estimatedCostUsd',
                'address',
                'lat',
                'lng',
              ],
            },
          },
        },
        required: ['dayNumber', 'title', 'summary', 'overnightLocation', 'estimatedDayCostUsd', 'stops'],
      },
    },
  },
  required: [
    'title',
    'summary',
    'origin',
    'originLat',
    'originLng',
    'destination',
    'destinationLat',
    'destinationLng',
    'durationDays',
    'budgetUsd',
    'estimatedTotalUsd',
    'travelers',
    'travelMode',
    'interests',
    'foodPreference',
    'accommodationPreference',
    'distanceKm',
    'driveDurationHours',
    'budgetBreakdown',
    'days',
  ],
};

function extractGroundedPlaces(interaction: unknown): GroundedPlace[] {
  const placesByUrl = new Map<string, GroundedPlace>();
  const steps = (interaction as { steps?: Array<Record<string, unknown>> })?.steps ?? [];

  for (const step of steps) {
    if (step.type === 'google_maps_result') {
      const results = (step.result as Array<Record<string, unknown>>) ?? [];
      for (const res of results) {
        const places = (res.places as Array<Record<string, unknown>>) ?? [];
        for (const place of places) {
          const url = typeof place.url === 'string' ? place.url : '';
          if (url && !placesByUrl.has(url)) {
            const rawSnippets = Array.isArray(place.review_snippets) ? place.review_snippets : [];
            const snippets = rawSnippets
              .map((s) =>
                typeof s === 'string'
                  ? s
                  : typeof (s as Record<string, unknown>)?.text === 'string'
                    ? String((s as Record<string, unknown>).text)
                    : ''
              )
              .filter(Boolean)
              .slice(0, 2);

            placesByUrl.set(url, {
              name: typeof place.name === 'string' ? place.name : 'Google Maps Place',
              url,
              reviewSnippets: snippets.length ? snippets : undefined,
            });
          }
        }
      }
    } else if (step.type === 'model_output') {
      const content = (step.content as Array<Record<string, unknown>>) ?? [];
      for (const block of content) {
        if (block.type === 'text') {
          const annotations = (block.annotations as Array<Record<string, unknown>>) ?? [];
          for (const ann of annotations) {
            const url = typeof ann.url === 'string' ? ann.url : '';
            if (!url || placesByUrl.has(url)) continue;
            if (ann.type === 'place_citation') {
              const rawSnippets = Array.isArray(ann.review_snippets) ? ann.review_snippets : [];
              const snippets = rawSnippets
                .map((s) => (typeof s === 'string' ? s : ''))
                .filter(Boolean)
                .slice(0, 2);
              placesByUrl.set(url, {
                name: typeof ann.name === 'string' ? ann.name : 'Google Maps Place',
                url,
                reviewSnippets: snippets.length ? snippets : undefined,
              });
            } else if (ann.type === 'url_citation') {
              placesByUrl.set(url, {
                name: typeof ann.title === 'string' ? ann.title : url,
                url,
              });
            }
          }
        }
      }
    }
  }

  return Array.from(placesByUrl.values()).slice(0, 12);
}

export async function generateStructuredItinerary(
  payload: TripRequestPayload
): Promise<TripItinerary> {
  const ai = getAiClient();

  const requestSummary = payload.prompt?.trim()
    ? `Traveler natural language request: "${payload.prompt.trim()}"`
    : 'Plan a detailed road trip itinerary from the structured preferences below.';

  const userPrompt = [
    requestSummary,
    payload.origin ? `Starting location: ${payload.origin}` : '',
    payload.destination ? `Destination: ${payload.destination}` : '',
    payload.durationDays ? `Duration: ${payload.durationDays} days` : '',
    payload.startDate ? `Start date: ${payload.startDate}` : '',
    payload.endDate ? `End date: ${payload.endDate}` : '',
    payload.budgetUsd ? `Total budget (USD): $${payload.budgetUsd}` : '',
    payload.travelers ? `Number of travelers: ${payload.travelers}` : '',
    payload.travelMode ? `Preferred travel mode: ${payload.travelMode}` : '',
    payload.interests?.length ? `Interests: ${payload.interests.join(', ')}` : '',
    payload.foodPreference ? `Food preference: ${payload.foodPreference}` : '',
    payload.accommodationPreference
      ? `Accommodation preference: ${payload.accommodationPreference}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const systemInstruction = `You are Google Maps AI, an expert road trip and travel planning agent.
Create a realistic, geographically logical, day-by-day itinerary with accurate real-world latitudes and longitudes (decimal degrees) so every stop plots accurately on Google Maps along the actual travel corridor.
Rules:
- Keep days logically sequenced geographically from origin to destination without unrealistic backtracking.
- Include 3 to 5 well-paced stops per day combining attractions, viewpoints, food stops matching food preferences, and overnight lodging matching accommodation preferences.
- Keep durationDays between 1 and 7 days (default 3 if unspecified).
- Balance estimatedTotalUsd close to the user's budgetUsd (default realistic mid-range budget if unspecified). Ensure budgetBreakdown percentages sum to ~100 and amounts sum to estimatedTotalUsd.
- Use concise, clear, factual descriptions and practical timing tips.
- Output strictly valid JSON matching the schema.`;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: userPrompt,
    system_instruction: systemInstruction,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: ITINERARY_JSON_SCHEMA,
    },
  });

  const rawJson = interaction.output_text?.trim();
  if (!rawJson) {
    throw new Error('The travel planning agent returned an empty itinerary. Please try again.');
  }

  let parsed: TripItinerary;
  try {
    parsed = JSON.parse(rawJson) as TripItinerary;
  } catch (err) {
    console.error('Failed to parse itinerary JSON:', rawJson.slice(0, 400), err);
    throw new Error('Unable to parse the generated itinerary. Please refine your prompt and retry.');
  }

  // Normalize dates if requested
  if (payload.startDate && !parsed.startDate) parsed.startDate = payload.startDate;
  if (payload.endDate && !parsed.endDate) parsed.endDate = payload.endDate;

  // Enrich with verified Google Maps Grounding places (separate call, no JSON response_format)
  try {
    const centerLat = Number.isFinite(parsed.destinationLat) ? parsed.destinationLat : undefined;
    const centerLng = Number.isFinite(parsed.destinationLng) ? parsed.destinationLng : undefined;

    const groundingInteraction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `Recommend verified highlights, top restaurants (${parsed.foodPreference}), and stays (${parsed.accommodationPreference}) along a trip from ${parsed.origin} to ${parsed.destination}. Keep it concise.`,
      system_instruction:
        'Use Google Maps grounding to cite real, verified places with accurate Google Maps URLs.',
      tools: [
        {
          type: 'google_maps',
          ...(centerLat !== undefined && centerLng !== undefined
            ? { latitude: centerLat, longitude: centerLng }
            : {}),
        },
      ],
      store: false,
    });

    const groundedPlaces = extractGroundedPlaces(groundingInteraction);
    parsed.groundedPlaces = groundedPlaces;
  } catch (groundingErr) {
    // Grounding enrichment is additive; keep structured itinerary if grounding rate-limits
    console.warn('Google Maps grounding enrichment skipped:', groundingErr);
    parsed.groundedPlaces = [];
  }

  // Build Google Maps search/directions links for each stop when not present
  parsed.days = (parsed.days ?? []).map((day, dIdx) => ({
    ...day,
    dayNumber: day.dayNumber || dIdx + 1,
    stops: (day.stops ?? []).map((stop, sIdx) => ({
      ...stop,
      id: stop.id || `d${dIdx + 1}-s${sIdx + 1}`,
      googleMapsUri:
        stop.googleMapsUri ||
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          `${stop.name} ${stop.address || parsed.destination}`
        )}`,
    })),
  }));

  return parsed;
}

export async function runTravelAgentChat(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  activeTrip?: {
    title: string;
    origin: string;
    destination: string;
    durationDays: number;
    budgetUsd: number;
    travelers: number;
    foodPreference: string;
    accommodationPreference: string;
    destinationLat?: number;
    destinationLng?: number;
  } | null;
  latitude?: number;
  longitude?: number;
}): Promise<{ reply: string; places: GroundedPlace[] }> {
  const ai = getAiClient();

  const contextLines: string[] = [];
  if (params.activeTrip) {
    contextLines.push(
      `Active trip context: "${params.activeTrip.title}" from ${params.activeTrip.origin} to ${params.activeTrip.destination} (${params.activeTrip.durationDays} days, $${params.activeTrip.budgetUsd} budget, ${params.activeTrip.travelers} travelers, food: ${params.activeTrip.foodPreference}, lodging: ${params.activeTrip.accommodationPreference}).`
    );
  }

  const recentHistory = params.history.slice(-8);
  const historyTranscript = recentHistory.length
    ? recentHistory
        .map((m) => `${m.role === 'user' ? 'Traveler' : 'Agent'}: ${m.content}`)
        .join('\n')
    : '';

  const promptParts = [
    ...contextLines,
    historyTranscript ? `Conversation so far:\n${historyTranscript}` : '',
    `Traveler: ${params.message}`,
  ].filter(Boolean);

  const lat =
    params.latitude ?? params.activeTrip?.destinationLat ?? undefined;
  const lng =
    params.longitude ?? params.activeTrip?.destinationLng ?? undefined;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: promptParts.join('\n\n'),
    system_instruction:
      'You are Google Maps AI, a knowledgeable, concise travel and road trip assistant. Use Google Maps grounding to suggest verified stops, restaurants, scenic overlooks, and hotels. Format replies cleanly with short paragraphs and bullet points in Markdown. Never invent fake URLs or ratings.',
    tools: [
      {
        type: 'google_maps',
        ...(lat !== undefined && lng !== undefined && Number.isFinite(lat) && Number.isFinite(lng)
          ? { latitude: lat, longitude: lng }
          : {}),
      },
    ],
    store: false,
  });

  const reply =
    interaction.output_text?.trim() ||
    'I could not find a detailed answer for that request. Please try rephrasing your question.';
  const places = extractGroundedPlaces(interaction);

  return { reply, places };
}
