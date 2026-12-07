import type { Journey, Place } from '../data';
import { applyTripPlacement, type TripPlacementResult } from '../tripPlacement.ts';
import { isPersonalPlan } from '../tripPlan.ts';
import type { TravelTour, TravelTourSession } from './travelTours';

export function travelTourStopId(tourId: string, sessionId: string): string {
  return `demo-tour-${tourId}-${sessionId}`;
}

export function placeTravelTourBooking(
  journeys: Journey[],
  booking: { tour: TravelTour; session: TravelTourSession; partySize: number },
  journeyId: string | undefined,
  author: string,
): TripPlacementResult {
  const { tour, session, partySize } = booking;
  const privatePlans = journeys.filter(journey => isPersonalPlan(journey) && journey.visibility === 'PRIVATE' && !journey.trash);
  const stopId = travelTourStopId(tour.id, session.id);
  for (const plan of privatePlans) {
    const bookedDay = plan.days.find(day => day.places.some(place => place.id === stopId));
    if (!bookedDay) continue;
    if (bookedDay.date !== session.date || journeyId !== undefined && journeyId !== plan.id) {
      return { ok: false, error: `이미 ‘${plan.title}’ DAY ${bookedDay.day}에 담긴 투어입니다.` };
    }
    return { ok: true, journeys, journeyId: plan.id, targetDay: bookedDay.day, addedCount: 0, duplicateCount: 1 };
  }

  const target = privatePlans.find(journey => journey.id === journeyId);
  const day = target?.days.find(item => item.date === session.date);
  if (journeyId !== undefined && !day) {
    return { ok: false, error: '투어 날짜와 일치하는 내 여행을 다시 선택해 주세요.' };
  }
  const amount = new Intl.NumberFormat('ko-KR').format(tour.price * partySize);
  const place: Place = {
    id: stopId,
    kind: 'LEISURE',
    name: tour.title,
    area: tour.area,
    address: tour.meeting.address,
    lat: tour.meeting.lat,
    lng: tour.meeting.lng,
    image: tour.image,
    time: session.time,
    duration: `${tour.durationMinutes}분`,
    description: tour.description,
    note: `집결 ${tour.meeting.name} · ${tour.operator} · 시연 예약 ${partySize}명 · 표시 금액 ${amount}원`,
  };
  const result = applyTripPlacement(journeys, {
    journeyId: target?.id ?? null,
    title: `${tour.title} 여행`,
    region: tour.region,
    dayCount: 1,
    startDate: session.date,
    targetDay: day?.day ?? 1,
    places: [place],
  }, author);
  if (!result.ok || !day || !result.addedCount) return result;

  // Insert before the next timed stop without changing the order of existing visits.
  const before = day.places.findIndex(stop => stop.time && /^([01]\d|2[0-3]):[0-5]\d$/.test(stop.time) && stop.time > session.time);
  if (before === -1) return result;
  return {
    ...result,
    journeys: result.journeys.map(plan => plan.id !== result.journeyId ? plan : {
      ...plan,
      days: plan.days.map(item => {
        if (item.day !== day.day) return item;
        const insertedPlace = item.places.at(-1)!;
        const insertedBlock = item.blocks.at(-1)!;
        const nextStop = item.places[before];
        const nextBlock = item.blocks.findIndex(block => block.type === 'PLACE'
          && (nextStop.visitId ? block.visitId === nextStop.visitId : block.placeId === nextStop.id));
        return {
          ...item,
          places: [...item.places.slice(0, before), insertedPlace, ...item.places.slice(before, -1)],
          blocks: nextBlock < 0 ? item.blocks : [...item.blocks.slice(0, nextBlock), insertedBlock, ...item.blocks.slice(nextBlock, -1)],
        };
      }),
    }),
  };
}
