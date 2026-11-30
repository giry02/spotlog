import assert from 'node:assert/strict';
import test from 'node:test';
import { isSkCRouteDemo, SEOUL_FOREST_ROUTE_DESTINATION } from '../src/directionsDemo.ts';

test('fixed SK-C route requires opt-in and the Seoul Forest destination', () => {
  const demo = '?routeDemo=sk-c';
  assert.equal(isSkCRouteDemo(SEOUL_FOREST_ROUTE_DESTINATION, demo), true);
  assert.equal(isSkCRouteDemo({ name: '서울숲공원', address: '서울특별시 성동구 뚝섬로 273' }, demo), true);
  assert.equal(isSkCRouteDemo(SEOUL_FOREST_ROUTE_DESTINATION, ''), false);
  assert.equal(isSkCRouteDemo({ ...SEOUL_FOREST_ROUTE_DESTINATION, name: '다른 장소' }, demo), false);
  assert.equal(isSkCRouteDemo({ ...SEOUL_FOREST_ROUTE_DESTINATION, locationVerified: false }, demo), false);
  assert.equal(isSkCRouteDemo({ name: '서울숲', lat: 35, lng: 126, address: '서울 성동구 뚝섬로 273' }, demo), false);
  assert.equal(isSkCRouteDemo({ name: '서울숲', area: '서울' }, demo), false);
});
