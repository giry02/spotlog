import assert from 'node:assert/strict';
import test from 'node:test';
import { googleDirectionsUrl, googleTransitEmbedUrl, kakaoDirectionsUrl, naverDirectionsUrl, placeDirectionsEndpoint } from '../src/placeDirections.ts';

test('Google directions request the selected mode and let Maps resolve the starting location', () => {
  const place = { name: '부산 가족여행', address: '부산 동구', lat: 35.1151, lng: 129.0415 };
  for (const mode of ['walking', 'driving', 'transit']) {
    const url = new URL(googleDirectionsUrl(place, mode));
    assert.equal(url.origin, 'https://www.google.com');
    assert.equal(url.pathname, '/maps/dir/');
    assert.equal(url.searchParams.get('api'), '1');
    assert.equal(url.searchParams.get('destination'), '35.1151,129.0415');
    assert.equal(url.searchParams.get('travelmode'), mode);
    assert.equal(url.searchParams.has('origin'), false);
  }
  assert.equal(new URL(googleDirectionsUrl(place)).searchParams.has('travelmode'), false);
});

test('Unverified, blank or out-of-bounds coordinates fall back to the destination text', () => {
  for (const coords of [{ lat: 0, lng: 0 }, { lat: 91, lng: 4 }, { lat: 35, lng: 129, locationVerified: false }, {}]) {
    const place = { name: '해운대 카페 & 정원', address: '부산 해운대구', ...coords };
    const google = new URL(googleDirectionsUrl(place, 'walking'));
    assert.equal(google.searchParams.get('destination'), '해운대 카페 & 정원 부산 해운대구');
    const naver = new URL(naverDirectionsUrl(place));
    assert.equal(naver.hostname, 'map.naver.com');
    assert.equal(decodeURIComponent(naver.pathname), '/p/search/해운대 카페 & 정원 부산 해운대구');
  }
});

test('Text-only meeting points use their region and empty destinations have no action', () => {
  const url = new URL(googleDirectionsUrl({ name: '부산역 2번 출구', area: '부산' }, 'transit'));
  assert.equal(url.searchParams.get('destination'), '부산역 2번 출구 부산');
  assert.equal(googleDirectionsUrl({ name: ' ' }), null);
  assert.equal(googleDirectionsUrl({ name: '가'.repeat(300) }, 'driving'), null);
});

test('Google directions preserve an explicitly selected origin for each route mode', () => {
  const origin = { name: '시연 출발지', lat: 37.5, lng: 126.9 };
  const destination = { name: '목적지', lat: 37.6, lng: 127 };
  for (const mode of ['walking', 'driving', 'transit']) {
    const { searchParams } = new URL(googleDirectionsUrl(destination, mode, origin));
    assert.equal(searchParams.get('origin'), '37.5,126.9');
    assert.equal(searchParams.get('destination'), '37.6,127');
    assert.equal(searchParams.get('travelmode'), mode);
  }
  const unverified = { name: '시연 출발지', address: '서울 성동구', lat: 1, lng: 2, locationVerified: false };
  assert.equal(new URL(googleDirectionsUrl(destination, 'transit', unverified)).searchParams.get('origin'), '시연 출발지 서울 성동구');
  assert.equal(googleDirectionsUrl(destination, 'transit', { name: ' ' }), null);
  assert.equal(googleDirectionsUrl(destination, 'transit', { name: '가'.repeat(300) }), null);
});

test('Kakao directions use the official mode link and only verified coordinate endpoints', () => {
  const origin = { name: ' 출발 / 입구 ', lat: 37.5, lng: 126.9 };
  const destination = { name: '목적지 & 정문', lat: 37.6, lng: 127 };
  for (const [mode, kakaoMode] of [['driving', 'car'], ['transit', 'traffic'], ['walking', 'walk']]) {
    const url = new URL(kakaoDirectionsUrl(destination, mode, origin));
    assert.equal(url.origin, 'https://map.kakao.com');
    const parts = url.pathname.split('/');
    assert.deepEqual(parts.slice(0, 4), ['', 'link', 'by', kakaoMode]);
    assert.deepEqual(parts.slice(4).map(decodeURIComponent), ['출발 / 입구,37.5,126.9', '목적지 & 정문,37.6,127']);
  }
  assert.equal(kakaoDirectionsUrl(destination, 'driving', { ...origin, locationVerified: false }), null);
  assert.equal(kakaoDirectionsUrl({ ...destination, lat: 91 }, 'driving', origin), null);
  assert.equal(kakaoDirectionsUrl({ ...destination, name: ' ' }, 'driving', origin), null);
});

test('in-app transit includes the measured origin and updates the destination', () => {
  const origin = { lat: 35.16, lng: 129.15 };
  const first = new URL(googleTransitEmbedUrl('restricted-test-key', origin, { name: '해변', lat: 35.17, lng: 129.16 }));
  const second = new URL(googleTransitEmbedUrl('restricted-test-key', origin, { name: '카페', lat: 35.18, lng: 129.17 }));
  assert.equal(first.pathname, '/maps/embed/v1/directions');
  assert.equal(first.searchParams.get('mode'), 'transit');
  assert.equal(first.searchParams.get('origin'), '35.16,129.15');
  assert.equal(second.searchParams.get('origin'), first.searchParams.get('origin'));
  assert.equal(first.searchParams.get('destination'), '35.17,129.16');
  assert.equal(second.searchParams.get('destination'), '35.18,129.17');
});

test('GPS may go to an HTTPS directions gateway or the loopback development proxy', () => {
  const origin = 'https://giry02.github.io';
  const path = '/api/place-directions';
  assert.equal(placeDirectionsEndpoint(`https://directions.example.test${path}`, origin).origin, 'https://directions.example.test');
  assert.equal(placeDirectionsEndpoint(path, 'http://localhost:5173').pathname, path);
  for (const value of [undefined, '//malicious.invalid/api/place-directions', 'http://directions.example.test/api/place-directions',
    '/api/../elsewhere', 'https://example.test/api/place-directions?token=abc', 'https://user@example.test/api/place-directions']) {
    assert.equal(placeDirectionsEndpoint(value, origin), null);
  }
});
