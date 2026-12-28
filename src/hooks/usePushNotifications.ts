/**
 * Push notifications hook for violation alerts
 *
 * Handles push notification registration, notification taps (including the one
 * that launched the app), background task registration, and payload decryption.
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform, AppState } from 'react-native';
import axios from 'axios';
import type { Href } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@tracearr/translations/mobile';
import { useSocket } from '../providers/SocketProvider';
import type { ViolationWithDetails } from '@tracearr/shared';
import { registerBackgroundNotificationTask } from '../lib/backgroundTasks';
import { isEncryptionAvailable, ensureDeviceSecret } from '../lib/crypto';
import {
  ACKNOWLEDGE_ACTION,
  STOP_STREAM_ACTION,
  VIOLATION_CATEGORY,
  acknowledgeFromNotification,
  registerNotificationActions,
} from '../lib/notificationActions';
import { readPushData } from '../lib/pushData';
import { queryKeys } from '../lib/queryKeys';
import { api } from '../lib/api';
import {
  describeApiError,
  isNetworkFailure,
  isSessionExpired,
  isTransientReply,
} from '../lib/apiError';
import { useAuthStateStore } from '../lib/authStateStore';
import { ROUTES } from '../lib/routes';
import { ACCENT_COLOR, colors } from '../lib/theme';
import { useOpenInTabs } from './useOpenInTabs';
import { pushDestination, type PushDestination } from '../lib/pushRoute';

// A remote push is shown while the app is open. The socket-driven local
// notification below only exists for devices with no registered push token, so
// the two never fire for the same violation.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

// Routing table lives in lib/pushRoute.ts (tested); unknown types land on the dashboard.
function pushHref(dest: PushDestination): Href {
  switch (dest.screen) {
    case 'alerts':
      return ROUTES.ALERTS;
    case 'violation':
      return ROUTES.VIOLATION(dest.id);
    case 'session':
      return ROUTES.SESSION(dest.id);
    case 'activity':
      return ROUTES.ACTIVITY;
    case 'user':
      return ROUTES.USER(dest.id);
    default:
      return ROUTES.DASHBOARD;
  }
}

// Android notification channels - must be created before requesting push token on Android 13+
async function ensureAndroidChannels(): Promise<void> {
  await Promise.all([
    Notifications.setNotificationChannelAsync('violations', {
      name: 'Violation Alerts',
      description: 'Alerts when rule violations are detected',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: ACCENT_COLOR,
    }),
    Notifications.setNotificationChannelAsync('sessions', {
      name: 'Stream Activity',
      description: 'Notifications for stream start/stop events',
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 100, 100, 100],
      lightColor: colors.success,
    }),
    Notifications.setNotificationChannelAsync('alerts', {
      name: 'Server Alerts',
      description: 'Server online/offline notifications',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 500],
      lightColor: colors.danger,
    }),
  ]);
}

export function usePushNotifications() {
  const { t } = useTranslation(['mobile', 'common', 'pages']);
  const [expoPushToken, setExpoPushToken] = useState<string | null>(null);
  // True once the server holds this device's token, which is when it starts pushing.
  const pushRegistered = useRef(false);
  const handledResponseId = useRef<string | null>(null);
  const openInTabs = useOpenInTabs();
  const queryClient = useQueryClient();
  const { socket } = useSocket();

  // Auth state - needed to know when we can register tokens
  const server = useAuthStateStore((s) => s.server);
  const isInitializing = useAuthStateStore((s) => s.isInitializing);
  // The root layout only mounts the navigator in this state, so a tap is routed no earlier.
  const canNavigate = useAuthStateStore(
    (s) =>
      !s.isInitializing &&
      s.server !== null &&
      s.tokenStatus !== 'revoked' &&
      s.connectionState !== 'unauthenticated'
  );

  // Track app state for permission re-check
  const appState = useRef(AppState.currentState);

  // Register for push notifications
  const registerForPushNotifications = useCallback(async (): Promise<string | null> => {
    if (!Device.isDevice) {
      console.log('Push notifications require a physical device');
      return null;
    }

    // Every call below is native and can reject: iOS documents requestAuthorization
    // as throwing, and both callers fire this without awaiting it.
    try {
      // Android 13+ requires at least one notification channel to exist before
      // the permission prompt will appear and before a push token can be obtained.
      // Create channels first to ensure the permission flow works correctly.
      if (Platform.OS === 'android') {
        await ensureAndroidChannels();
      }

      // Check existing permissions
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      // Request permissions if not granted
      if (existingStatus !== Notifications.PermissionStatus.GRANTED) {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      if (finalStatus !== Notifications.PermissionStatus.GRANTED) {
        console.log('Push notification permission not granted');
        return null;
      }

      // Get Expo push token
      const projectId =
        (Constants.expoConfig?.extra as { eas?: { projectId?: string } })?.eas?.projectId ??
        Constants.easConfig?.projectId;
      if (!projectId) {
        console.error('No EAS project ID found in app config');
        return null;
      }
      const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
      return tokenData.data;
    } catch (error) {
      (isNetworkFailure(error) ? console.warn : console.error)('Failed to get push token:', error);
      return null;
    }
  }, []);

  const showViolationNotification = useCallback(
    async (violation: ViolationWithDetails) => {
      // 2.2 rows carry rule.type null; the automation's name is what identifies them.
      const title = t('mobile:push.violationTitle', {
        defaultValue: '{{severity}} Violation',
        severity: t(`common:severity.${violation.severity}`),
      });
      const name =
        violation.user?.identityName ?? violation.user?.username ?? t('common:labels.unknown');
      const ruleName = violation.rule?.name || t('pages:userDetail.unknownRule');

      await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body: `${name}: ${ruleName}`,
          data: {
            type: 'violation_detected',
            violationId: violation.id,
            serverUserId: violation.serverUserId,
          },
          sound: true,
          categoryIdentifier: VIOLATION_CATEGORY,
        },
        trigger: Platform.OS === 'android' ? { channelId: 'violations' } : null,
      });
    },
    [t]
  );

  // Registration runs from the mount effect and the foreground re-check, so a
  // token the server already holds is sent once per pairing. Nothing listens for
  // token changes: the Expo token is stable, expo-notifications re-points it at a
  // rotated APNs or FCM token on its own, and fetching a token inside such a
  // listener re-fires it. A 400 means the server will keep refusing this token
  // (a malformed token or secret, or an access token without a deviceId), so it
  // is reported once. Proxy, 429 and 5xx replies are not the app's errors.
  const registration = useRef<{ token: string; promise: Promise<void> } | null>(null);
  const rejectedToken = useRef<string | null>(null);
  const registeredToken = useRef<string | null>(null);

  // Register token with server (reusable for initial registration and re-registration)
  const registerTokenWithServer = useCallback(
    (token: string): Promise<void> => {
      if (!server) {
        console.log('Cannot register push token: not authenticated');
        return Promise.resolve();
      }
      if (rejectedToken.current === token) return Promise.resolve();
      if (registeredToken.current === token) return Promise.resolve();
      if (registration.current?.token === token) return registration.current.promise;

      const entry = { token, promise: Promise.resolve() };
      entry.promise = (async () => {
        try {
          // Keystore and keychain reads fail transiently, and the token matters
          // more than encryption: the server sends a plain payload without one.
          const deviceSecret = isEncryptionAvailable()
            ? await ensureDeviceSecret().catch((error: unknown) => {
                console.warn('[Push] Device secret unavailable, registering without it:', error);
                return undefined;
              })
            : undefined;
          await api.registerPushToken(token, deviceSecret);
          pushRegistered.current = true;
          registeredToken.current = token;
          console.log('Push token registered with server');
        } catch (error) {
          pushRegistered.current = false;
          if (axios.isAxiosError(error) && error.response?.status === 400) {
            rejectedToken.current = token;
          }
          (isNetworkFailure(error) || isTransientReply(error) || isSessionExpired(error)
            ? console.warn
            : console.error)(describeApiError('Push token registration failed', error));
        } finally {
          if (registration.current === entry) registration.current = null;
        }
      })();
      registration.current = entry;
      return entry.promise;
    },
    [server]
  );

  // Initialize push notifications - only when authenticated
  useEffect(() => {
    // Don't run while auth is still loading
    if (isInitializing) {
      console.log('Push notifications: waiting for auth initialization');
      return;
    }

    // Don't run if not authenticated
    if (!server) {
      pushRegistered.current = false;
      rejectedToken.current = null;
      registeredToken.current = null;
      console.log('Push notifications: not authenticated, skipping registration');
      return;
    }

    const initializePushNotifications = async () => {
      const token = await registerForPushNotifications();
      if (token) {
        setExpoPushToken(token);
        await registerTokenWithServer(token);
      }
    };

    // A silent push or widget wake launches the whole app in the background, where iOS
    // suspends it mid-request. The foreground check below registers on the first switch
    // to active instead.
    if (AppState.currentState === 'active') void initializePushNotifications();

    // Not unregistered on cleanup: it has to outlive the component to handle background pushes.
    void registerBackgroundNotificationTask();
  }, [isInitializing, server, registerForPushNotifications, registerTokenWithServer]);

  // Notification taps. The response that cold-started the app arrives before
  // auth has hydrated, so it is read from getLastNotificationResponse once the
  // navigator is mounted; later taps come through the listener. Both paths clear
  // the stored response, and the id guard covers a launch tap delivered to both.
  useEffect(() => {
    if (!canNavigate) {
      // A tap on an unpaired device has nowhere to go and must not replay after pairing.
      if (!isInitializing && !server) Notifications.clearLastNotificationResponse();
      return;
    }

    const handleResponse = (response: Notifications.NotificationResponse) => {
      const { identifier, content } = response.notification.request;
      Notifications.clearLastNotificationResponse();

      if (response.actionIdentifier === ACKNOWLEDGE_ACTION) {
        void acknowledgeFromNotification(identifier, content.data).then(() =>
          queryClient.invalidateQueries({ queryKey: queryKeys.violations.all() })
        );
        // Android answers the button in place; iOS had to open the app for it.
        if (Platform.OS === 'android') return;
      }

      // A stream's stop replaces its start under the same identifier, so the date tells them apart.
      const responseId = `${identifier}:${response.notification.date}:${response.actionIdentifier}`;
      if (handledResponseId.current === responseId) return;
      handledResponseId.current = responseId;

      // Notification taps never mutate the server selection; detail screens
      // are id-based and don't need it.
      void readPushData(content.data).then((data) => {
        const destination = pushDestination(data);
        openInTabs(
          response.actionIdentifier === STOP_STREAM_ACTION && destination.screen === 'session'
            ? ROUTES.STOP_SESSION(destination.id)
            : pushHref(destination)
        );
      });
    };

    const launchResponse = Notifications.getLastNotificationResponse();
    if (launchResponse) handleResponse(launchResponse);

    const subscription = Notifications.addNotificationResponseReceivedListener(handleResponse);
    return () => subscription.remove();
  }, [canNavigate, isInitializing, server, openInTabs, queryClient]);

  // Listen for violation events from socket
  useEffect(() => {
    if (!socket) return;

    const handleViolation = (violation: ViolationWithDetails) => {
      if (pushRegistered.current) return;
      void showViolationNotification(violation);
    };

    socket.on('violation:new', handleViolation);

    return () => {
      socket.off('violation:new', handleViolation);
    };
  }, [socket, showViolationNotification]);

  // The system draws the buttons without the app, so a language change registers them again.
  useEffect(() => {
    registerNotificationActions({
      acknowledge: t('common:actions.acknowledge'),
      stopStream: t('pages:terminateStream.title'),
    }).catch((error: unknown) => {
      console.warn('Failed to register notification actions:', error);
    });
  }, [t]);

  // Ensure Android notification channels exist on mount (idempotent)
  useEffect(() => {
    if (Platform.OS === 'android') {
      void ensureAndroidChannels();
    }
  }, []);

  // Re-check permissions when app returns to foreground
  // User may have enabled notifications in device settings
  useEffect(() => {
    if (!server) return; // Only when authenticated

    // The ref only follows events while this listener is attached, so an app left
    // before auth finished would still read 'active' here and skip its registration.
    appState.current = AppState.currentState;

    const subscription = AppState.addEventListener('change', (nextAppState) => {
      // Mirrors the mount effect, which skips every state other than active.
      if (appState.current !== 'active' && nextAppState === 'active') {
        // A token already fetched is posted again in case the last post never landed,
        // such as when the app was left mid-request; registerTokenWithServer skips a
        // token the server holds or refused.
        if (expoPushToken) {
          void registerTokenWithServer(expoPushToken);
        } else {
          void (async () => {
            const token = await registerForPushNotifications();
            if (token) {
              setExpoPushToken(token);
              await registerTokenWithServer(token);
            }
          })();
        }
      }
      appState.current = nextAppState;
    });

    return () => subscription.remove();
  }, [server, expoPushToken, registerForPushNotifications, registerTokenWithServer]);
}
