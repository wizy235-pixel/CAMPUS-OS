import { Router } from 'express';
import { z } from 'zod';
import { authenticatedUserId, requireAuth } from '../middleware/auth.js';
import { pool } from '../db/pool.js';

const searchSchema = z.object({
  q: z.string().trim().min(3).max(120),
  latitude: z.coerce.number().finite().min(-90).max(90).optional(),
  longitude: z.coerce.number().finite().min(-180).max(180).optional(),
}).refine(
  ({ latitude, longitude }) => (latitude === undefined) === (longitude === undefined),
  { message: 'Both coordinates are required for nearby search' },
);

type NominatimPlace = {
  display_name: string;
  lat: string;
  lon: string;
  type: string;
};

const cache = new Map<string, { expiresAt: number; results: LocationResult[] }>();
let nextUpstreamRequestAt = 0;
let upstreamQueue: Promise<void> = Promise.resolve();
const accountRequests = new Map<string, number[]>();

type LocationResult = {
  displayName: string;
  latitude: number;
  longitude: number;
  type: string;
};

export const locationsRouter = Router();
locationsRouter.use(requireAuth);

locationsRouter.get('/search', async (request, response) => {
  const parsed = searchSchema.safeParse(request.query);
  if (!parsed.success) {
    response.status(400).json({ error: 'invalid_location_search' });
    return;
  }
  const userId = authenticatedUserId(request);
  const now = Date.now();
  const recent = (accountRequests.get(userId) ?? []).filter((timestamp) => now - timestamp < 60_000);
  if (recent.length >= 20) {
    response.status(429).json({ error: 'location_search_rate_limited' });
    return;
  }
  recent.push(now);
  accountRequests.set(userId, recent);

  const { q: query, latitude, longitude } = parsed.data;
  const cacheKey = `${query.toLocaleLowerCase()}|${latitude?.toFixed(2) ?? ''}|${longitude?.toFixed(2) ?? ''}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    response.json(cached.results);
    return;
  }

  try {
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('q', query);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('limit', '8');
    if (latitude !== undefined && longitude !== undefined) {
      const latitudeRadius = 0.45;
      const longitudeRadius = Math.min(180, latitudeRadius / Math.max(Math.cos((latitude * Math.PI) / 180), 0.25));
      url.searchParams.set(
        'viewbox',
        [
          Math.max(-180, longitude - longitudeRadius),
          Math.min(90, latitude + latitudeRadius),
          Math.min(180, longitude + longitudeRadius),
          Math.max(-90, latitude - latitudeRadius),
        ].join(','),
      );
      url.searchParams.set('bounded', '1');
    }
    const upstreamResponse = await fetchNominatim(url);
    if (!upstreamResponse.ok) {
      response.status(502).json({ error: 'location_search_unavailable' });
      return;
    }
    const places = await upstreamResponse.json() as NominatimPlace[];
    const results = places.flatMap((place) => {
      const latitude = Number(place.lat);
      const longitude = Number(place.lon);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
          || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
        return [];
      }
      return [{
        displayName: place.display_name,
        latitude,
        longitude,
        type: place.type,
      }];
    });
    if (cache.size >= 100) {
      const oldest = cache.keys().next().value;
      if (oldest) cache.delete(oldest);
    }
    cache.set(cacheKey, { expiresAt: now + 5 * 60_000, results });
    response.json(results);
  } catch (error) {
    console.error('Campus search provider request failed', error);
    response.status(502).json({ error: 'location_search_unavailable' });
  }
});

async function fetchNominatim(url: URL): Promise<Response> {
  let releaseQueue: () => void = () => {};
  const current = new Promise<void>((resolve) => {
    releaseQueue = resolve;
  });
  const previous = upstreamQueue;
  upstreamQueue = previous.then(() => current);
  await previous;
  try {
    const delay = Math.max(0, nextUpstreamRequestAt - Date.now());
    if (delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
    nextUpstreamRequestAt = Date.now() + 1_000;
    return await fetch(url, {
      headers: { 'User-Agent': 'CampusOS/0.1 (+https://github.com/wizy235-pixel/campus-os)' },
      signal: AbortSignal.timeout(8_000),
    });
  } finally {
    releaseQueue();
  }
}

export const publicProfileRouter = Router();

publicProfileRouter.get('/students/:id', async (request, response) => {
  const id = z.string().uuid().safeParse(request.params.id);
  if (!id.success) {
    response.status(404).json({ error: 'public_profile_not_found' });
    return;
  }
  const { rows } = await pool.query(
    `SELECT users.id, users.name, users.university, users.program,
       users.study_year AS year, users.faculty, users.department,
       users.academic_level AS "academicLevel", users.campus, users.bio
     FROM users
     JOIN user_preferences ON user_preferences.user_id = users.id
     WHERE users.id = $1 AND user_preferences.share_profile = TRUE`,
    [id.data],
  );
  if (!rows[0]) {
    response.status(404).json({ error: 'public_profile_not_found' });
    return;
  }
  response.json(rows[0]);
});
