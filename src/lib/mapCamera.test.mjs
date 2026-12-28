import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitCamera } from './mapCamera.ts';

const PHONE = { width: 350, height: 200 };
const TABLET = { width: 900, height: 420 };
const at = (lat, lon, weight = 1) => ({ lat, lon, weight });
const MAINE = at(43.7, -70.4);
const LONDON = at(51.5, -0.1);
const KUALA_LUMPUR = at(3.1, 101.7);

const y = (lat) => {
  const sin = Math.sin((lat * Math.PI) / 180);
  return 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI);
};
const inView = (point, camera, view) => {
  const dx = Math.abs(((point.lon - camera.longitude + 540) % 360) - 180) / 360;
  const dy = Math.abs(y(point.lat) - y(camera.latitude));
  return dx * camera.world <= view.width / 2 && dy * camera.world <= view.height / 2;
};

test('a wide map shows streams on three continents at once', () => {
  const points = [MAINE, LONDON, KUALA_LUMPUR];
  const camera = fitCamera(points, TABLET);
  assert.ok(points.every((point) => inView(point, camera, TABLET)));
  assert.equal(camera.outside, 0);
});

test('a map too narrow for all of them shows the busiest part and counts the rest', () => {
  const camera = fitCamera([MAINE, LONDON, at(3.1, 101.7, 1)], PHONE);
  assert.ok(inView(MAINE, camera, PHONE) && inView(LONDON, camera, PHONE));
  assert.equal(camera.outside, 1);

  const busyEast = fitCamera([MAINE, LONDON, at(3.1, 101.7, 5)], PHONE);
  assert.ok(inView(KUALA_LUMPUR, busyEast, PHONE));
  assert.equal(busyEast.outside, 2);
});

test('streams either side of the date line are framed across it', () => {
  const points = [at(35.7, 139.7), at(37.8, -122.4)];
  const camera = fitCamera(points, PHONE);
  assert.ok(points.every((point) => inView(point, camera, PHONE)));
  assert.equal(camera.outside, 0);
});

test('one stream is shown with its surroundings, not at street level', () => {
  const camera = fitCamera([LONDON], PHONE);
  assert.equal(Math.round(camera.latitude * 10) / 10, 51.5);
  assert.equal(camera.world, 150_000);
});
