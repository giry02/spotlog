import { isSafeTogetherImageUrl } from '../together/contentMedia.ts';
import type { TravelTour, TravelTourBooking, TravelTourSession } from './travelTours';

export const TOUR_OPERATOR_STORAGE_KEY = 'spotlog.demo-tour-operator.v1';
export const TOUR_OPERATOR_CHANGE_EVENT = 'spotlog:demo-tour-operator-changed';

type TourStorage = Pick<Storage, 'getItem' | 'setItem'>;
type TourListing = { tour: TravelTour; published: boolean };

export type TourDraftInput = Pick<TravelTour,
  'title' | 'operator' | 'area' | 'region' | 'category' | 'description' | 'image' | 'price' | 'durationMinutes' | 'meeting' | 'photoCredit'>
  & Pick<TravelTourSession, 'date' | 'time' | 'seats'>;

export interface TourReservation extends TravelTourBooking {
  id: string;
  date: string;
  time: string;
  total: number;
  createdAt: string;
}

export interface TourOperatorState {
  listings: TourListing[];
  reservations: TourReservation[];
}

const emptyState = (): TourOperatorState => ({ listings: [], reservations: [] });
const object = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const numberInRange = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && min <= value && value <= max;
const integer = (value: unknown, min: number, max: number): value is number =>
  numberInRange(value, min, max) && Number.isInteger(value);
const text = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= max && value === value.trim()
  && !/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/u.test(value);
const key = (value: unknown): value is string =>
  typeof value === 'string' && /^[\w-]{1,200}$/.test(value);

function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T12:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const validTime = (value: unknown): value is string =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

export function isUpcomingTourSession(session: Pick<TravelTourSession, 'date' | 'time'>, now = new Date()): boolean {
  return Date.parse(`${session.date}T${session.time}:00+09:00`) > now.getTime();
}

function validPhotoCredit(value: unknown): boolean {
  if (value === undefined) return true;
  if (!object(value) || !text(value.label, 240) || !text(value.url, 2048)) return false;
  try {
    const url = new URL(value.url);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch { return false; }
}

function validTourDetails(value: unknown): boolean {
  if (!object(value) || !object(value.meeting)) return false;
  const { meeting } = value;
  return text(value.title, 80) && text(value.operator, 60) && text(value.description, 1200)
    && text(value.region, 40) && text(value.area, 80) && text(value.category, 40)
    && (value.image === '' || isSafeTogetherImageUrl(value.image)) && validPhotoCredit(value.photoCredit)
    && integer(value.price, 0, 10_000_000) && integer(value.durationMinutes, 1, 1440)
    && text(meeting.name, 80) && text(meeting.address, 180)
    && numberInRange(meeting.lat, -90, 90) && numberInRange(meeting.lng, -180, 180);
}

function validListing(value: unknown): value is TourListing {
  if (!object(value) || !object(value.tour) || typeof value.published !== 'boolean') return false;
  const { tour } = value;
  if (!validTourDetails(tour) || !key(tour.id) || tour.sponsored !== value.published
    || !Array.isArray(tour.sessions) || tour.sessions.length !== 1
    || !object(tour.review) || tour.review.author !== '' || tour.review.score !== 0 || tour.review.text !== '') return false;
  const session: unknown = tour.sessions[0];
  return object(session) && key(session.id) && validDate(session.date) && validTime(session.time) && integer(session.seats, 1, 100);
}

function validReservation(value: unknown): value is TourReservation {
  return object(value) && key(value.id) && key(value.tourId) && key(value.sessionId)
    && validDate(value.date) && validTime(value.time) && integer(value.partySize, 1, 100)
    && integer(value.total, 0, 1_000_000_000)
    && typeof value.createdAt === 'string' && Number.isFinite(Date.parse(value.createdAt));
}

function readStoredState(storage: Pick<Storage, 'getItem'>): TourOperatorState {
  try {
    const previous = storage.getItem(TOUR_OPERATOR_STORAGE_KEY);
    if (previous === null) return emptyState();
    const parsed: unknown = JSON.parse(previous);
    if (object(parsed) && parsed.version === 1 && Array.isArray(parsed.listings) && parsed.listings.every(validListing)
      && Array.isArray(parsed.reservations) && parsed.reservations.every(validReservation)
      && new Set(parsed.listings.map(item => item.tour.id)).size === parsed.listings.length
      && new Set(parsed.reservations.map(item => `${item.tourId}:${item.sessionId}`)).size === parsed.reservations.length) {
      return { listings: parsed.listings, reservations: parsed.reservations };
    }
  } catch {
    // A failed read must not become an empty writable store.
  }
  throw new Error('저장된 투어 시연 자료를 읽지 못했어요.');
}

export function readTourOperatorState(storage: Pick<Storage, 'getItem'> | null): TourOperatorState {
  try { return storage ? readStoredState(storage) : emptyState(); }
  catch { return emptyState(); }
}

export function writeTourOperatorState<T>(
  storage: TourStorage,
  change: (state: TourOperatorState) => { next: TourOperatorState; result: T },
): Promise<T> {
  const update = () => {
    const state = readStoredState(storage);
    const { next, result } = change(state);
    if (next !== state) {
      try { storage.setItem(TOUR_OPERATOR_STORAGE_KEY, JSON.stringify({ version: 1, ...next })); }
      catch { throw new Error('투어 변경사항을 저장하지 못했어요. 다시 시도해 주세요.'); }
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(TOUR_OPERATOR_CHANGE_EVENT));
    }
    return result;
  };
  // The lock encloses both reading and writing so two tabs can't overwrite each other's changes.
  const locks = typeof window !== 'undefined' ? window.navigator.locks : undefined;
  return locks ? locks.request(TOUR_OPERATOR_STORAGE_KEY, update) : Promise.resolve().then(update);
}

export async function registerTourDraft(input: TourDraftInput, storage: TourStorage, at?: Date): Promise<TourOperatorState> {
  const { date, time, seats, ...details } = input;
  const meeting = {
    name: details.meeting.name.trim(), address: details.meeting.address.trim(),
    lat: details.meeting.lat, lng: details.meeting.lng,
  };
  const draft = {
    title: details.title.trim(), operator: details.operator.trim(), region: details.region.trim(), area: details.area.trim(),
    category: details.category.trim(), description: details.description.trim(), image: details.image.trim(),
    price: details.price, durationMinutes: details.durationMinutes, meeting,
    ...(details.photoCredit ? { photoCredit: { label: details.photoCredit.label.trim(), url: details.photoCredit.url.trim() } } : {}),
  };
  if (!validTourDetails(draft)) throw new Error('투어 이름, 업체, 지역, 집결 장소, 소개, 가격과 소요 시간을 확인해 주세요.');
  if (!integer(seats, 1, 100)) throw new Error('참가 정원은 1명부터 100명까지 입력해 주세요.');
  if (!validDate(date) || !validTime(time)) throw new Error('예약 날짜와 시간을 확인해 주세요.');

  return writeTourOperatorState(storage, (state) => {
    if (!isUpcomingTourSession({ date, time }, at)) throw new Error('아직 시작하지 않은 날짜와 시간을 선택해 주세요.');
    const id = 'operator-tour-' + crypto.randomUUID();
    const tour: TravelTour = {
      ...draft, id, sponsored: false, review: { author: '', score: 0, text: '' },
      sessions: [{ id: id + '-session', date, time, seats }],
    };
    const next = { ...state, listings: [{ tour, published: false }, ...state.listings] };
    return { next, result: next };
  });
}

export function publishTourPromotion(tourId: string, storage: TourStorage, at?: Date): Promise<TourOperatorState> {
  return writeTourOperatorState(storage, (state) => {
    const listing = state.listings.find(item => item.tour.id === tourId);
    if (!listing) throw new Error('홍보할 투어를 찾지 못했어요.');
    if (listing.published) return { next: state, result: state };
    if (!listing.tour.sessions.some(session => isUpcomingTourSession(session, at))) throw new Error('예약 날짜가 지난 투어는 게시할 수 없어요.');
    const promoted = { tour: { ...listing.tour, sponsored: true }, published: true };
    const next = { ...state, listings: [promoted, ...state.listings.filter(item => item !== listing)] };
    return { next, result: next };
  });
}

/** Original capacities stay on the offers. Subtract confirmed seats when presenting availability. */
export function selectPublishedTravelTours(state: TourOperatorState, seeds: readonly TravelTour[]): readonly TravelTour[] {
  return [...state.listings.filter(listing => listing.published).map(listing => listing.tour), ...seeds];
}

export function remainingTourSeats(session: TravelTourSession, state: TourOperatorState): number {
  return Math.max(0, session.seats - state.reservations.reduce((used, reservation) =>
    reservation.sessionId === session.id ? used + reservation.partySize : used, 0));
}

export function recordTourReservation(
  request: TravelTourBooking, seeds: readonly TravelTour[], storage: TourStorage, at?: Date,
): Promise<TourReservation> {
  return writeTourOperatorState(storage, (state) => {
    if (!integer(request.partySize, 1, 100)) throw new Error('예약할 인원을 확인해 주세요.');
    const existing = state.reservations.find(item => item.tourId === request.tourId && item.sessionId === request.sessionId);
    if (existing) return { next: state, result: existing };
    const tour = selectPublishedTravelTours(state, seeds).find(item => item.id === request.tourId);
    const session = tour?.sessions.find(item => item.id === request.sessionId);
    const now = at ?? new Date();
    if (!tour || !session || !isUpcomingTourSession(session, now)) throw new Error('지금 예약할 수 있는 날짜를 다시 선택해 주세요.');
    if (request.partySize > remainingTourSeats(session, state)) throw new Error('잔여 좌석보다 많아요. 예약 인원을 줄여 주세요.');
    const reservation: TourReservation = {
      id: crypto.randomUUID(), tourId: tour.id, sessionId: session.id, partySize: request.partySize,
      date: session.date, time: session.time, total: tour.price * request.partySize, createdAt: now.toISOString(),
    };
    const next = { ...state, reservations: [reservation, ...state.reservations] };
    return { next, result: reservation };
  });
}
