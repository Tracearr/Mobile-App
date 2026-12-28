import type { DehydratedState, InfiniteData } from '@tanstack/react-query';

const MINUTE = 60_000;
export const MAX_AGE = 24 * 60 * MINUTE;
/** Older than this, a stream has probably ended, and its card still offers to stop it. */
const STREAMS_MAX_AGE = 5 * MINUTE;

type SavedQuery = DehydratedState['queries'][number];

/**
 * Whether a query is kept on the phone for the next launch: what each tab opens on, and
 * nothing the user searched for or drilled into. History is left out, since its key holds
 * the moment it was asked for and would never match again. So are the server's settings,
 * which carry its Tautulli API key.
 */
export function isRemembered([root, second, third]: readonly unknown[]): boolean {
  switch (root) {
    case 'media-servers':
    case 'dashboard':
    case 'stats':
      return true;
    case 'sessions':
      return second === 'active';
    case 'users':
      return !(third as { search?: string } | undefined)?.search;
    case 'violations':
      return typeof second === 'string' && second !== 'detail';
    default:
      return false;
  }
}

const isInfinite = (data: unknown): data is InfiniteData<unknown> =>
  typeof data === 'object' && data !== null && 'pages' in data && 'pageParams' in data;

/** Lists come back a page long: a query with ten pages refetches all ten. */
export function firstPages(state: DehydratedState): DehydratedState {
  return {
    ...state,
    queries: state.queries.map((query) => {
      const { data } = query.state;
      if (!isInfinite(data)) return query;
      const first = { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) };
      return { ...query, state: { ...query.state, data: first } };
    }),
  };
}

function isCurrent({ queryKey: [root], state }: SavedQuery, now: number): boolean {
  const age = now - state.dataUpdatedAt;
  if (age < 0 || age > MAX_AGE) return false;
  if (root === 'sessions') return age <= STREAMS_MAX_AGE;
  // The dashboard's totals are headed "Today".
  if (root === 'dashboard') {
    return new Date(state.dataUpdatedAt).toDateString() === new Date(now).toDateString();
  }
  return true;
}

export function dropOutdated(state: DehydratedState, now: number): DehydratedState {
  return { ...state, queries: state.queries.filter((query) => isCurrent(query, now)) };
}
