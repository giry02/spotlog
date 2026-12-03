import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

const hooks = registerHooks({ resolve(specifier, context, nextResolve) {
  if (context.parentURL?.endsWith('/tripPlacement.ts') && ['./journeyCreation', './visits'].includes(specifier)) {
    return nextResolve(`${specifier}.ts`, context);
  }
  return nextResolve(specifier, context);
} });
const { placeTravelTourBooking } = await import('../src/community/travelTourPlacement.ts');
hooks.deregister();

const booking = {
  partySize: 2,
  tour: {
    id: 'night', title: '부산 해운대 야경 산책', operator: '해안 산책 가이드',
    region: '부산', area: '부산 해운대', description: '해변을 따라 걷는 투어',
    image: '/haeundae.jpg', price: 39000, durationMinutes: 90,
    meeting: { name: '해운대 안내소', address: '부산 해운대구 해운대해변로', lat: 35.1586, lng: 129.1603 },
  },
  session: { id: '2026-12-06-evening', date: '2026-12-06', time: '18:30', seats: 6 },
};
const day = (number, date) => ({
  day: number, date, title: `${number}일차`, story: '', places: [],
  blocks: [{ id: `memo-${number}`, type: 'TEXT', body: '기존 메모' }],
});
const journey = {
  id: 'busan', title: '기존 부산 여행', isMine: true, purpose: 'PLAN', visibility: 'PRIVATE',
  days: [day(1, '2026-12-05'), day(2, '2026-12-06')],
};

test('a tour starts a private journey on the session date with the exact meeting place and time', () => {
  const result = placeTravelTourBooking([], booking, undefined, '여행자');
  assert.equal(result.ok, true);
  assert.equal(result.targetDay, 1);
  const [plan] = result.journeys;
  assert.equal(plan.visibility, 'PRIVATE');
  assert.equal(plan.purpose, 'PLAN');
  assert.equal(plan.startDate, booking.session.date);
  const [stop] = plan.days[0].places;
  assert.equal(stop.time, booking.session.time);
  assert.equal(stop.address, booking.tour.meeting.address);
  assert.equal(stop.lat, booking.tour.meeting.lat);
  assert.equal(stop.lng, booking.tour.meeting.lng);
  assert.match(stop.note, /시연 예약 2명 · 표시 금액 78,000원/);
  assert.equal(plan.days[0].blocks[0].visitId, stop.visitId);

  const retry = placeTravelTourBooking(result.journeys, booking, undefined, '여행자');
  assert.equal(retry.journeyId, result.journeyId);
  assert.equal(retry.addedCount, 0);
  assert.equal(retry.journeys, result.journeys);
});

test('a tour joins the existing DAY with the matching date and preserves the rest of the itinerary', () => {
  const result = placeTravelTourBooking([journey], booking, journey.id, '여행자');
  assert.equal(result.ok, true);
  assert.equal(result.journeyId, journey.id);
  assert.equal(result.targetDay, 2);
  assert.equal(result.journeys[0].days[0], journey.days[0]);
  assert.deepEqual(result.journeys[0].days[1].blocks[0], journey.days[1].blocks[0]);
  assert.equal(result.journeys[0].days[1].places[0].name, booking.tour.title);
  assert.equal(journey.days[1].places.length, 0);
});

test('a tour cannot be attached to a public, trashed, or wrong-date journey', () => {
  for (const plan of [
    { ...journey, visibility: 'PUBLIC' },
    { ...journey, trash: { deletedAt: '2026-12-03' } },
    { ...journey, days: [journey.days[0]] },
  ]) {
    assert.equal(placeTravelTourBooking([plan], booking, plan.id, '여행자').ok, false);
  }
});

test('an earlier tour is inserted before a later timed stop without moving existing blocks', () => {
  const existing = placeTravelTourBooking([journey], booking, journey.id, '여행자').journeys[0];
  const earlier = { ...booking, session: { ...booking.session, id: 'earlier', time: '14:00' } };
  const result = placeTravelTourBooking([existing], earlier, journey.id, '여행자');
  assert.equal(result.ok, true);
  const savedDay = result.journeys[0].days[1];
  assert.deepEqual(savedDay.places.map(place => place.time), ['14:00', '18:30']);
  assert.equal(savedDay.blocks[0], existing.days[1].blocks[0]);
  assert.deepEqual(savedDay.blocks.slice(1).map(block => block.visitId), savedDay.places.map(place => place.visitId));
});
