import { koreaDay, shiftDay } from '../together/discovery';
import { TOUR_OPERATOR_STORAGE_KEY, type TourOperatorState } from './tourOperatorStore';
import { createDemoTravelTours, type TravelTour } from './travelTours';

const reportTourStorageKey = 'spotlog.report-tour-operator.v1';

export function isTourReportDemo(search = window.location.search): boolean {
  return new URLSearchParams(search).get('demo') === 'tours';
}

export const tourWorkspaceStorageKey = (): string =>
  isTourReportDemo() ? reportTourStorageKey : TOUR_OPERATOR_STORAGE_KEY;

function reportTourState(now = new Date()): TourOperatorState {
  const source = createDemoTravelTours(now)[0];
  const today = koreaDay(now);
  const bookedTourId = 'report-tour-haeundae-evening';
  const draftTourId = 'report-tour-haeundae-morning';
  const bookedSession = { id: bookedTourId + '-session', date: shiftDay(today, 4), time: '17:30', seats: 8 };
  const reservedTour: TravelTour = {
    ...source,
    id: bookedTourId,
    title: '해운대 저녁 동백섬 산책',
    description: '해운대해수욕장에서 만나 동백섬 산책로와 바닷가 전망을 둘러봅니다.',
    review: { author: '', score: 0, text: '' },
    sessions: [bookedSession],
  };
  const draftTour: TravelTour = {
    ...reservedTour,
    id: draftTourId,
    title: '해운대 바다 사진 산책',
    category: '사진·도보',
    description: '해변을 천천히 걸으며 바다와 해안 풍경을 사진으로 남기는 투어입니다.',
    sponsored: false,
    price: 25000,
    durationMinutes: 90,
    sessions: [{ id: draftTourId + '-session', date: shiftDay(today, 3), time: '10:00', seats: 8 }],
  };
  return {
    listings: [{ tour: draftTour, published: false }, { tour: reservedTour, published: true }],
    reservations: [{
      id: 'report-tour-reservation-example',
      tourId: bookedTourId,
      sessionId: bookedSession.id,
      date: bookedSession.date,
      time: bookedSession.time,
      partySize: 2,
      total: reservedTour.price * 2,
      createdAt: new Date(`${today}T00:00:00+09:00`).toISOString(),
    }],
  };
}

/** The report has its own prefilled tour workspace. Opening it does not write to storage. */
export function tourWorkspaceStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const storage = window.localStorage;
  if (!isTourReportDemo()) return storage;
  return {
    getItem: key => key === TOUR_OPERATOR_STORAGE_KEY
      ? storage.getItem(reportTourStorageKey) ?? JSON.stringify({ version: 1, ...reportTourState() })
      : storage.getItem(key),
    setItem: (key, value) => storage.setItem(key === TOUR_OPERATOR_STORAGE_KEY ? reportTourStorageKey : key, value),
  };
}
