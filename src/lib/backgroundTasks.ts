/**
 * Tasks the OS runs while the app is in the background or not running.
 * Both are defined at module scope because expo-task-manager loads the bundle
 * headless and only finds tasks that exist once the modules have evaluated.
 */
import * as TaskManager from 'expo-task-manager';
import * as Notifications from 'expo-notifications';
import * as BackgroundTask from 'expo-background-task';
import { widgetsSupported } from './nowPlayingPublisher';
import { ACKNOWLEDGE_ACTION, acknowledgeFromNotification } from './notificationActions';
import { authReady, refreshNowPlayingWidget } from './nowPlayingSnapshot';
import { isEncrypted } from './pushData';

export const BACKGROUND_NOTIFICATION_TASK = 'BACKGROUND_NOTIFICATION_TASK';
export const WIDGET_REFRESH_TASK = 'WIDGET_REFRESH_TASK';

// The OS treats this as a floor. iOS usually runs the worker far less often.
const WIDGET_REFRESH_MINUTES = 15;

const WIDGET_PUSH_TYPES = new Set([
  'stream_started',
  'stream_stopped',
  'server_down',
  'server_up',
  'data_sync',
]);

// Both platforms deliver the Expo `data` object as a JSON string in data.dataString.
function pushTypeOf(payload: { data?: { dataString?: string } }): unknown {
  const raw = payload.data?.dataString;
  if (typeof raw !== 'string') return undefined;
  const data: unknown = JSON.parse(raw);
  // The keychain read a decrypt needs is unavailable on a locked device, which
  // is where these arrive, and every encrypted push is a refresh signal anyway.
  if (isEncrypted(data)) return 'data_sync';
  return typeof data === 'object' && data !== null && 'type' in data ? data.type : undefined;
}

// Android only: a button pressed on a notification while the app is not in front. The task
// gets the native response, where a push's data is still the JSON string the listener parses.
async function handleAction({
  actionIdentifier,
  notification,
}: Notifications.NotificationResponse) {
  if (actionIdentifier !== ACKNOWLEDGE_ACTION) return;
  const { identifier, content } = notification.request;
  const raw = 'dataString' in content ? content.dataString : undefined;
  const data =
    typeof raw === 'string' ? (JSON.parse(raw) as Record<string, unknown>) : content.data;
  await authReady();
  await acknowledgeFromNotification(identifier, data);
}

TaskManager.defineTask<Notifications.NotificationTaskPayload>(
  BACKGROUND_NOTIFICATION_TASK,
  async ({ data, error }) => {
    if (error || !data) return Notifications.BackgroundNotificationTaskResult.NoData;
    if ('actionIdentifier' in data) {
      await handleAction(data);
      return Notifications.BackgroundNotificationTaskResult.NoData;
    }
    // The widget is the only consumer of a background push.
    if (!widgetsSupported) return Notifications.BackgroundNotificationTaskResult.NoData;
    try {
      const type = pushTypeOf(data);
      // The foreground feeds the widget only from the dashboard on all servers,
      // and the server spends the device's window on this push either way.
      if (
        typeof type === 'string' &&
        WIDGET_PUSH_TYPES.has(type) &&
        (await refreshNowPlayingWidget())
      ) {
        return Notifications.BackgroundNotificationTaskResult.NewData;
      }
    } catch (err) {
      console.error('[BackgroundTask] Push handling failed:', err);
      return Notifications.BackgroundNotificationTaskResult.Failed;
    }
    return Notifications.BackgroundNotificationTaskResult.NoData;
  }
);

TaskManager.defineTask(WIDGET_REFRESH_TASK, async () =>
  (await refreshNowPlayingWidget())
    ? BackgroundTask.BackgroundTaskResult.Success
    : BackgroundTask.BackgroundTaskResult.Failed
);

export async function registerBackgroundNotificationTask(): Promise<void> {
  try {
    if (!(await TaskManager.isTaskRegisteredAsync(BACKGROUND_NOTIFICATION_TASK))) {
      await Notifications.registerTaskAsync(BACKGROUND_NOTIFICATION_TASK);
    }
  } catch (error) {
    console.error('[BackgroundTask] Failed to register task:', error);
  }
}

export async function unregisterBackgroundNotificationTask(): Promise<void> {
  try {
    if (await TaskManager.isTaskRegisteredAsync(BACKGROUND_NOTIFICATION_TASK)) {
      await Notifications.unregisterTaskAsync(BACKGROUND_NOTIFICATION_TASK);
    }
  } catch (error) {
    console.error('[BackgroundTask] Failed to unregister task:', error);
  }
}

// registerTaskAsync is a no-op when already registered and on the iOS simulator.
export async function registerWidgetRefreshTask(): Promise<void> {
  try {
    await BackgroundTask.registerTaskAsync(WIDGET_REFRESH_TASK, {
      minimumInterval: WIDGET_REFRESH_MINUTES,
    });
  } catch (error) {
    console.error('[BackgroundTask] Failed to register widget refresh:', error);
  }
}

export async function unregisterWidgetRefreshTask(): Promise<void> {
  try {
    if (await TaskManager.isTaskRegisteredAsync(WIDGET_REFRESH_TASK)) {
      await BackgroundTask.unregisterTaskAsync(WIDGET_REFRESH_TASK);
    }
  } catch (error) {
    // Android's scheduler can lose the task while TaskManager still lists it, leaving nothing to remove.
    (String(error).includes('TaskNotFound') ? console.warn : console.error)(
      '[BackgroundTask] Failed to unregister widget refresh:',
      error
    );
  }
}
