/**
 * Type-safe route constants for expo-router navigation
 * Eliminates 'as never' type assertions throughout the app
 */
import type { Href } from 'expo-router';

export const ROUTES = {
  // Auth
  PAIR: '/(auth)/pair',

  // The generated route table has no bare '/(tabs)', only group-qualified paths.
  TABS: '/(tabs)/(dashboard)',
  DASHBOARD: '/',
  ACTIVITY: '/activity',
  USERS: '/users',
  HISTORY: '/history',

  // Detail screens
  // Dynamic segments widen to `string`, which the route table's
  // SingleRoutePart will not accept, so these stay cast.
  USER: (id: string) => `/user/${id}` as Href,
  SESSION: (id: string) => `/session/${id}` as Href,
  // Opens the stream with the stop confirmation already up.
  STOP_SESSION: (id: string) => `/session/${id}?stop=1` as Href,
  VIOLATION: (id: string) => `/violation/${id}` as Href,
  ALERTS_USER: (id: string) => `/alerts/user/${id}` as Href,
  ALERTS_SESSION: (id: string) => `/alerts/session/${id}` as Href,

  // Other
  SETTINGS: '/settings',
  ALERTS: '/alerts',
  AUTOMATIONS: '/automations',
  SERVER_SELECT: '/server-select',
} as const;
