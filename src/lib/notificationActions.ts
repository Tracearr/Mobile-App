import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { api } from './api';
import { describeApiError } from './apiError';
import { readPushData } from './pushData';
import { pushDestination } from './pushRoute';

// Servers from 2.4 on put this on every violation push (PUSH_CATEGORY in the
// server's pushNotification.ts).
export const VIOLATION_CATEGORY = 'violation';
export const ACKNOWLEDGE_ACTION = 'acknowledge';

// Servers before this category existed send 'stream' for starts and stops alike, which
// gets no button: there is nothing to stop on a stream that has ended.
const STREAM_STARTED_CATEGORY = 'stream_started';
export const STOP_STREAM_ACTION = 'stop_stream';

export function registerNotificationActions(titles: {
  acknowledge: string;
  stopStream: string;
}): Promise<void> {
  return Notifications.setNotificationCategoriesAsync([
    {
      identifier: VIOLATION_CATEGORY,
      actions: [
        {
          identifier: ACKNOWLEDGE_ACTION,
          buttonTitle: titles.acknowledge,
          // iOS drops a background action when the app is not running, so there the
          // button opens the app. Android hands it to the notification task.
          options: { opensAppToForeground: Platform.OS === 'ios' },
        },
      ],
    },
    {
      identifier: STREAM_STARTED_CATEGORY,
      actions: [
        {
          identifier: STOP_STREAM_ACTION,
          buttonTitle: titles.stopStream,
          // Opens the app to its stop confirmation, so a stray press on a lock screen
          // cannot end someone's playback.
          options: { opensAppToForeground: true, isDestructive: true },
        },
      ],
    },
  ]);
}

const acknowledged = new Set<string>();

/**
 * Acknowledges the violation a notification is about. A backgrounded Android app gets
 * the press through both the task and the listener, so each notification is sent once.
 * On failure the notification stays up and the button works again.
 */
export async function acknowledgeFromNotification(
  notificationId: string,
  data: Record<string, unknown> | null | undefined
): Promise<void> {
  if (acknowledged.has(notificationId)) return;
  acknowledged.add(notificationId);
  try {
    const destination = pushDestination(await readPushData(data));
    if (destination.screen !== 'violation') throw new Error('The push names no violation');
    await api.violations.acknowledge(destination.id);
    await Notifications.dismissNotificationAsync(notificationId);
  } catch (error) {
    acknowledged.delete(notificationId);
    console.warn(describeApiError('Acknowledge from a notification failed', error));
  }
}
