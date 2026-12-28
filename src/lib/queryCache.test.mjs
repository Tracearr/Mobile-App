import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_SERVERS as ALL } from '@tracearr/shared';
import { dropOutdated, firstPages, isRemembered } from './queryCache.ts';
import { queryKeys } from './queryKeys.ts';

const NOON = new Date(2026, 11, 28, 12).getTime();
const MINUTE = 60_000;
const saved = (queryKey, minutesAgo, data = {}) => ({
  queryKey,
  queryHash: JSON.stringify(queryKey),
  state: { data, dataUpdatedAt: NOON - minutesAgo * MINUTE },
});
const kept = (...queries) =>
  dropOutdated({ mutations: [], queries }, NOON).queries.map((query) => query.queryKey[0]);

test('keeps what the tabs open on', () => {
  assert.ok(isRemembered(queryKeys.mediaServers('b')));
  assert.ok(isRemembered(queryKeys.dashboard.stats(ALL)));
  assert.ok(isRemembered(queryKeys.sessions.active(ALL)));
  assert.ok(isRemembered(queryKeys.stats.plays('month', ALL)));
  assert.ok(isRemembered(queryKeys.users.list(ALL, { orderBy: 'name' })));
  assert.ok(isRemembered(queryKeys.violations.list(ALL, 'all', 'all')));
});

test('leaves out searches, detail screens and history', () => {
  assert.ok(!isRemembered(queryKeys.users.list(ALL, { search: 'alex' })));
  assert.ok(!isRemembered(queryKeys.users.full('u', 'identity')));
  assert.ok(!isRemembered(queryKeys.sessions.detail('s', 'b')));
  assert.ok(!isRemembered(queryKeys.sessions.history(ALL, {})));
  assert.ok(!isRemembered(queryKeys.violations.detail('v')));
  assert.ok(!isRemembered(queryKeys.violations.byUser({ userId: 'u' })));
});

test('leaves out the settings, which hold an API key', () => {
  assert.ok(!isRemembered(queryKeys.settings()));
});

test('streams last minutes, today lasts the day, the rest a day', () => {
  const streams = queryKeys.sessions.active(ALL);
  const today = queryKeys.dashboard.stats(ALL);
  const users = queryKeys.users.list(ALL);
  assert.deepEqual(kept(saved(streams, 4), saved(today, 4)), ['sessions', 'dashboard']);
  assert.deepEqual(kept(saved(streams, 6), saved(today, 11 * 60)), ['dashboard']);
  assert.deepEqual(kept(saved(today, 13 * 60), saved(users, 13 * 60)), ['users']);
  assert.deepEqual(kept(saved(users, 25 * 60)), []);
});

test('a list comes back with its first page only', () => {
  const pages = { pages: ['a', 'b', 'c'], pageParams: [1, 2, 3] };
  const { queries } = firstPages({
    mutations: [],
    queries: [
      saved(queryKeys.users.list(ALL), 0, pages),
      saved(queryKeys.mediaServers('b'), 0, { x: 1 }),
    ],
  });
  assert.deepEqual(queries[0].state.data, { pages: ['a'], pageParams: [1] });
  assert.deepEqual(queries[1].state.data, { x: 1 });
});
