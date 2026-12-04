import { koreaDay, shiftDay } from '../together/discovery';
import { isUpcomingTourSession, readTourOperatorState, TOUR_OPERATOR_STORAGE_KEY, writeTourOperatorState, type TourOperatorState } from './tourOperatorStore';
import { createDemoTravelTours, type TravelTour } from './travelTours';

const reportTourStorageKey = 'spotlog.report-tour-operator.v1';
const reportDraftId = 'report-tour-haeundae-morning';
const reportBookedTourId = 'report-tour-haeundae-evening';

function isReportDraft(tourId: string): boolean {
  return tourId === reportDraftId || tourId.startsWith(reportDraftId + '-repeat-');
}

export function isReportSeedTour(tourId: string): boolean {
  return tourId === reportBookedTourId || isReportDraft(tourId);
}

export function hasUnpublishedReportDraft(state: TourOperatorState): boolean {
  return state.listings.some(({ tour, published }) => !published && isReportDraft(tour.id));
}

export function isTourReportDemo(search = window.location.search): boolean {
  return new URLSearchParams(search).get('demo') === 'tours';
}

export const tourWorkspaceStorageKey = (): string =>
  isTourReportDemo() ? reportTourStorageKey : TOUR_OPERATOR_STORAGE_KEY;

function createReportDraft(source: TravelTour, day: string, id = reportDraftId, round = 1): TravelTour {
  return {
    ...source,
    id,
    title: round === 1 ? '해운대 바다 사진 산책' : `해운대 바다 사진 산책 · ${round}회차`,
    category: '사진·도보',
    description: '해변을 천천히 걸으며 바다와 해안 풍경을 사진으로 남기는 투어입니다.',
    review: { author: '', score: 0, text: '' },
    sponsored: false,
    price: 25000,
    durationMinutes: 90,
    sessions: [{ id: id + '-session', date: shiftDay(day, 3), time: '10:00', seats: 8 }],
  };
}

function reportTourState(now = new Date()): TourOperatorState {
  const source = createDemoTravelTours(now)[0];
  const today = koreaDay(now);
  const bookedSession = { id: reportBookedTourId + '-session', date: shiftDay(today, 4), time: '17:30', seats: 8 };
  const reservedTour: TravelTour = {
    ...source,
    id: reportBookedTourId,
    title: '해운대 저녁 동백섬 산책',
    description: '해운대해수욕장에서 만나 동백섬 산책로와 바닷가 전망을 둘러봅니다.',
    review: { author: '', score: 0, text: '' },
    sessions: [bookedSession],
  };
  const draftTour = createReportDraft(source, today);
  return {
    listings: [{ tour: draftTour, published: false }, { tour: reservedTour, published: true }],
    reservations: [{
      id: 'report-tour-reservation-example',
      tourId: reportBookedTourId,
      sessionId: bookedSession.id,
      date: bookedSession.date,
      time: bookedSession.time,
      partySize: 2,
      total: reservedTour.price * 2,
      createdAt: new Date(`${today}T00:00:00+09:00`).toISOString(),
    }],
  };
}

function readReportWorkspace(saved: string | null, now = new Date()): string {
  if (saved === null) return JSON.stringify({ version: 1, ...reportTourState(now) });
  const state = readTourOperatorState({ getItem: () => saved });
  const nextDate = shiftDay(koreaDay(now), 3);
  let refreshed = false;
  const listings = state.listings.map(listing => {
    const { tour, published } = listing;
    const [session] = tour.sessions;
    if (published || !isReportDraft(tour.id) || !session || isUpcomingTourSession(session, now)
      || state.reservations.some(item => item.tourId === tour.id)) return listing;
    refreshed = true;
    return { ...listing, tour: { ...tour, sessions: [{ ...session, date: nextDate }] } };
  });
  return refreshed ? JSON.stringify({ version: 1, ...state, listings }) : saved;
}

export async function prepareNextReportTourDraft(): Promise<TourOperatorState> {
  if (!isTourReportDemo()) throw new Error('보고서 시연 화면에서 예시 투어를 준비할 수 있어요.');
  return writeTourOperatorState(tourWorkspaceStorage(), state => {
    if (hasUnpublishedReportDraft(state)) return { next: state, result: state };
    const now = new Date();
    const id = reportDraftId + '-repeat-' + crypto.randomUUID();
    const round = state.listings.filter(item => isReportDraft(item.tour.id)).length + 1;
    const tour = createReportDraft(createDemoTravelTours(now)[0], koreaDay(now), id, round);
    const next = { ...state, listings: [{ tour, published: false }, ...state.listings] };
    return { next, result: next };
  });
}

/** The report has its own prefilled tour workspace. Opening it does not write to storage. */
export function tourWorkspaceStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const storage = window.localStorage;
  if (!isTourReportDemo()) return storage;
  return {
    getItem: key => key === TOUR_OPERATOR_STORAGE_KEY
      ? readReportWorkspace(storage.getItem(reportTourStorageKey))
      : storage.getItem(key),
    setItem: (key, value) => storage.setItem(key === TOUR_OPERATOR_STORAGE_KEY ? reportTourStorageKey : key, value),
  };
}
