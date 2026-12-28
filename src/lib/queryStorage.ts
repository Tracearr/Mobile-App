import {
  defaultShouldDehydrateQuery,
  dehydrate,
  hydrate,
  type DehydratedState,
  type QueryClient,
} from '@tanstack/react-query';
import * as Application from 'expo-application';
import { File, Paths } from 'expo-file-system';
import * as Updates from 'expo-updates';
import { dropOutdated, firstPages, isRemembered, MAX_AGE } from './queryCache';

interface SavedQueries {
  build: string | null;
  serverId: string;
  state: DehydratedState;
}

// Another build may expect another shape, so data is only read back by the code that saved it.
const BUILD = Updates.updateId ?? Application.nativeBuildVersion;

// The cache folder is left out of iCloud and Google backups, unlike AsyncStorage on Android.
const savedFile = () => new File(Paths.cache, 'last-seen.json');

export function forgetQueries(): void {
  try {
    const file = savedFile();
    if (file.exists) file.delete();
  } catch (error) {
    console.warn('[Queries] Failed to delete the saved data:', error);
  }
}

/** Synchronous, because the system may suspend the app right after it leaves the screen. */
export function saveQueries(client: QueryClient, serverId: string): void {
  try {
    const state = dehydrate(client, {
      shouldDehydrateQuery: (query) =>
        defaultShouldDehydrateQuery(query) && isRemembered(query.queryKey),
      shouldDehydrateMutation: () => false,
    });
    const saved: SavedQueries = { build: BUILD, serverId, state: firstPages(state) };
    savedFile().writeSync(JSON.stringify(saved));
  } catch (error) {
    console.warn('[Queries] Failed to save the last data:', error);
  }
}

export function restoreQueries(client: QueryClient, serverId: string): void {
  try {
    const file = savedFile();
    if (!file.exists) return;
    const saved = JSON.parse(file.textSync()) as SavedQueries;
    if (saved.build !== BUILD || saved.serverId !== serverId) {
      forgetQueries();
      return;
    }
    hydrate(client, dropOutdated(saved.state, Date.now()), {
      defaultOptions: { queries: { gcTime: MAX_AGE } },
    });
  } catch (error) {
    console.warn('[Queries] Failed to read the saved data:', error);
    forgetQueries();
  }
}
