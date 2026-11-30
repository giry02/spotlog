import assert from 'node:assert/strict';
import test from 'node:test';
import { createRouteMotion, playRouteMotion } from '../src/routeMotion.ts';

test('route playback follows the road shape and pauses in first, second, and third stop order', () => {
  const stops = [[0, 0], [2, 1], [3, 2]];
  const road = [[0, 0], [0, 1], [2, 1], [3, 1], [3, 2]];
  const preview = createRouteMotion(road, stops, [3, 2]);
  assert.equal(preview.frameAt(0).stopIndex, 0);
  const leg1 = preview.frameAt(1250);
  assert.equal(leg1.stopIndex, null);
  assert.equal(leg1.coordinate[0], 0, 'the initial road goes north before approaching stop 2');
  assert.ok(leg1.coordinate[1] > 0);
  assert.deepEqual(preview.frameAt(4300).coordinate, stops[1]);
  assert.equal(preview.frameAt(4300).stopIndex, 1);
  assert.equal(preview.frameAt(6600).stopIndex, null);
  assert.deepEqual(preview.frameAt(preview.duration).coordinate, stops[2]);
  assert.equal(preview.frameAt(preview.duration - 30).stopIndex, 2);
});

test('a repeated road crossing does not move the stop to an earlier pass', () => {
  const crossing = [1, 0];
  const stops = [[0, 0], crossing, [2, 0]];
  const road = [[0, 0], crossing, [1, 1], crossing, [2, 0]];
  const preview = createRouteMotion(road, stops, [3, 1]);
  const beforeSecond = preview.frameAt(2900).coordinate;
  assert.equal(beforeSecond[0], 1);
  assert.ok(beforeSecond[1] > 0, 'playback moves through the loop before the intended crossing');
  assert.deepEqual(preview.frameAt(4300).coordinate, crossing);
});

test('a single position does not start motion and duplicate stops preserve the itinerary order', () => {
  assert.equal(createRouteMotion([[0, 0], [0, 0]], [[0, 0], [0, 0]], [0]), null);
  const stops = [[0, 0], [0, 0], [1, 0]];
  const preview = createRouteMotion(stops, stops, [0, 1]);
  assert.equal(preview.frameAt(0).stopIndex, 0);
  assert.equal(preview.frameAt(675).stopIndex, 1);
  assert.equal(preview.frameAt(preview.duration).stopIndex, 2);
});

test('pausing stops animation frames and resuming continues from the same point', () => {
  const originalWindow = globalThis.window;
  const callbacks = new Map();
  let next = 0;
  globalThis.window = {
    requestAnimationFrame: callback => { callbacks.set(++next, callback); return next; },
    cancelAnimationFrame: id => callbacks.delete(id),
  };
  try {
    const drawTimes = [];
    const play = playRouteMotion({ duration: 1000, frameAt: time => time }, time => drawTimes.push(time));
    const advance = time => {
      const [id, draw] = callbacks.entries().next().value;
      callbacks.delete(id);
      draw(time);
    };
    assert.deepEqual(drawTimes, [0]);
    assert.equal(callbacks.size, 0);
    play(true);
    advance(1000);
    advance(1020);
    play(false);
    assert.equal(callbacks.size, 0);
    play(true);
    advance(9000);
    assert.deepEqual(drawTimes, [0, 0, 20, 20]);
    play(false);
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});
