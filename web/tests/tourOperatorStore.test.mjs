import assert from 'node:assert/strict';
import test from 'node:test';
import {
  publishTourPromotion, readTourOperatorState, recordTourReservation, registerTourDraft,
  remainingTourSeats, selectPublishedTravelTours, TOUR_OPERATOR_STORAGE_KEY,
} from '../src/community/tourOperatorStore.ts';

const before = new Date('2026-12-03T12:00:00+09:00');
const after = new Date('2026-12-05T18:31:00+09:00');
const sameDay = new Date('2026-12-05T18:29:00+09:00');
const input = {
  title: ' 부산 해안 산책 ', operator: ' 파도빛 투어 ', region: '부산', area: '해운대구',
  category: '산책', description: '저녁에 해변을 걷는 코스입니다.', image: '/tour.jpg',
  photoCredit: { label: '시연 자료', url: 'https://example.test/photo' },
  price: 25_000, durationMinutes: 90, seats: 5, date: '2026-12-05', time: '18:30',
  meeting: { name: '해운대해수욕장', address: '부산 해운대구 해운대해변로 226', lat: 35.159, lng: 129.16 },
};

function fixture() {
  const values = new Map([['spotlog.unrelated', 'keep']]);
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  return { storage, values };
}

test('only an explicitly posted draft is shown as an ad and it roundtrips its authored details', async () => {
  const { storage, values } = fixture();
  const [listing] = (await registerTourDraft(input, storage, before)).listings;
  assert.equal(listing.published, false);
  assert.equal(listing.tour.sponsored, false);
  assert.equal(listing.tour.title, '부산 해안 산책');
  assert.equal(listing.tour.operator, '파도빛 투어');
  assert.deepEqual(selectPublishedTravelTours(readTourOperatorState(storage), []), []);

  const published = await publishTourPromotion(listing.tour.id, storage, before);
  assert.deepEqual(readTourOperatorState(storage), published);
  const [offer] = selectPublishedTravelTours(published, []);
  assert.equal(offer.id, listing.tour.id);
  assert.equal(offer.sponsored, true);
  assert.deepEqual(offer.photoCredit, input.photoCredit);
  assert.deepEqual(offer.meeting, input.meeting);
  assert.equal(values.get('spotlog.unrelated'), 'keep');
});

test('a posted reservation reduces seats once and duplicate saves preserve the original party and price', async () => {
  const { storage } = fixture();
  const [listing] = (await registerTourDraft(input, storage, before)).listings;
  const { tour } = listing;
  const [session] = tour.sessions;
  const request = { tourId: tour.id, sessionId: session.id, partySize: 2 };

  await assert.rejects(recordTourReservation(request, [], storage, before), /지금 예약할 수 있는/);
  await publishTourPromotion(tour.id, storage, before);
  await assert.rejects(recordTourReservation({ ...request, partySize: 6 }, [], storage, before), /잔여 좌석/);

  const receipts = await Promise.all([
    recordTourReservation(request, [], storage, sameDay),
    recordTourReservation({ ...request, partySize: 4 }, [], storage, sameDay),
  ]);
  const [receipt] = receipts;
  assert.deepEqual(receipts[1], receipt);
  assert.equal(receipt.partySize, 2);
  assert.equal(receipt.total, 50_000);
  assert.equal(receipt.date, input.date);
  assert.equal(receipt.time, input.time);
  const current = readTourOperatorState(storage);
  assert.deepEqual(current.reservations, [receipt]);
  assert.equal(remainingTourSeats(session, current), 3);
  assert.equal(selectPublishedTravelTours(current, [])[0].sessions[0].seats, 5);
});

test('publishing and booking respect the local schedule and retain a corrupt store on write', async () => {
  const { storage, values } = fixture();
  await assert.rejects(registerTourDraft({ ...input, date: '2026-02-31' }, storage, before), /날짜와 시간을 확인/);
  await assert.rejects(registerTourDraft({ ...input, seats: 0 }, storage, before), /참가 정원/);
  await assert.rejects(registerTourDraft(input, storage, after), /아직 시작하지 않은/);
  const [{ tour }] = (await registerTourDraft(input, storage, before)).listings;
  await assert.rejects(publishTourPromotion(tour.id, storage, after), /날짜가 지난/);
  await publishTourPromotion(tour.id, storage, sameDay);
  await assert.rejects(recordTourReservation({ tourId: tour.id, sessionId: tour.sessions[0].id, partySize: 2 }, [], storage, after), /지금 예약할 수 있는/);

  const corrupt = '{"version":1,"listings":[null],"reservations":[]}';
  values.set(TOUR_OPERATOR_STORAGE_KEY, corrupt);
  assert.deepEqual(readTourOperatorState(storage).listings, []);
  await assert.rejects(registerTourDraft(input, storage, before), /저장된 투어 시연 자료를 읽지 못했어요/);
  assert.equal(values.get(TOUR_OPERATOR_STORAGE_KEY), corrupt);
});

test('a legitimate offer in the seeded catalog can receive a reservation without duplicating the offer', async () => {
  const { storage } = fixture();
  const [original] = (await registerTourDraft(input, fixture().storage, before)).listings;
  const seeds = [{ ...original.tour, id: 'seed-guide', sessions: [{ ...original.tour.sessions[0], id: 'seed-session' }] }];
  const receipt = await recordTourReservation({ tourId: 'seed-guide', sessionId: 'seed-session', partySize: 5 }, seeds, storage, before);
  const snapshot = readTourOperatorState(storage);
  assert.deepEqual(snapshot.reservations, [receipt]);
  assert.equal(remainingTourSeats(seeds[0].sessions[0], snapshot), 0);
  assert.deepEqual(snapshot.listings, []);
  assert.deepEqual(selectPublishedTravelTours(snapshot, seeds), seeds);
});
