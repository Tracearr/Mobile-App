/**
 * Notification Settings Screen
 * Per-device push notification configuration
 */
import { useEffect, useRef, useState } from 'react';
import {
  View,
  ScrollView,
  Switch,
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import DateTimePicker from '@expo/ui/community/datetime-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  BellOff,
  ShieldAlert,
  Play,
  RefreshCw,
  Square,
  Monitor,
  Smartphone,
  AlertTriangle,
  ServerCrash,
  ServerCog,
  Moon,
  Flame,
  MapPin,
  Users,
  Zap,
  Globe,
  Clock,
  type LucideIcon,
} from 'lucide-react-native';
import { Text } from '@/components/ui/text';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { SectionHeader } from '@/components/ui/section-header';
import { SegmentedControl, type SegmentedOption } from '@/components/ui/segmented-control';
import { cn } from '@/lib/utils';
import { useResponsive } from '@/hooks/useResponsive';
import { haptics } from '@/lib/haptics';
import { queryKeys } from '@/lib/queryKeys';
import { api, type PushEventPreference } from '@/lib/api';
import { useAuthStateStore } from '@/lib/authStateStore';
import { useServerVersion } from '@/hooks/useServerVersion';
import { backgroundRefreshStatus } from '@/lib/widgetBridge';
import { SERVER_2_2 } from '@/lib/serverVersion';
import {
  TIME_OPTIONS,
  dateToTime,
  formatDate,
  getDeviceTimezone,
  is24HourClock,
  timeToDate,
} from '@/lib/dateFormat';
import { useDateConventions } from '@/lib/dateSettings';
import { DEFAULT_QUIET_END, DEFAULT_QUIET_START } from '@/lib/quietHours';
import { colors, ACCENT_COLOR, layout } from '@/lib/theme';
import type { NotificationPreferences } from '@tracearr/shared';
import { useTranslation } from '@tracearr/translations/mobile';

// Legacy rule types, only offered to servers before 2.2
const RULE_TYPES: { value: string; icon: LucideIcon }[] = [
  { value: 'impossible_travel', icon: MapPin },
  { value: 'simultaneous_locations', icon: Users },
  { value: 'device_velocity', icon: Zap },
  { value: 'concurrent_streams', icon: Monitor },
  { value: 'geo_restriction', icon: Globe },
  { value: 'account_inactivity', icon: Clock },
];

interface SettingNote {
  text: string;
  warn?: boolean;
}

function Divider() {
  return <View className="bg-border ml-4 h-px" />;
}

function SettingsSection({
  title,
  footer,
  children,
}: {
  title: string;
  footer?: string;
  children: React.ReactNode;
}) {
  return (
    <View className="mb-6">
      <SectionHeader title={title} className="mb-2" />
      <Card padding="none" className="overflow-hidden">
        {children}
      </Card>
      {footer ? (
        <Text className="text-muted-foreground mt-2 px-1 text-xs leading-4">{footer}</Text>
      ) : null}
    </View>
  );
}

function Notice({
  icon: Icon,
  text,
  warn,
  action,
}: {
  icon: LucideIcon;
  text: string;
  warn?: boolean;
  action?: { label: string; onPress: () => void };
}) {
  const { isLargeText } = useResponsive();
  return (
    <>
      <Divider />
      <View className="flex-row flex-wrap items-center gap-y-2 px-4 py-3">
        <Icon
          size={18}
          color={warn ? colors.warning : colors.text.secondary.dark}
          style={{ marginRight: 10 }}
        />
        <Text className="text-muted-foreground flex-1 text-xs">{text}</Text>
        {action ? (
          <Button
            variant="outline"
            size="sm"
            className={isLargeText ? 'w-full' : 'ml-3'}
            onPress={action.onPress}
          >
            {action.label}
          </Button>
        ) : null}
      </View>
    </>
  );
}

function QuietTime({
  label,
  time,
  onChange,
}: {
  label: string;
  time: string;
  onChange: (time: string) => void;
}) {
  useDateConventions();
  const [value, setValue] = useState(() => timeToDate(time));
  // A save that fails rolls the stored time back; the picker follows it.
  const [stored, setStored] = useState(time);
  if (time !== stored) {
    setStored(time);
    setValue(timeToDate(time));
  }
  const [open, setOpen] = useState(false);
  const pending = useRef<ReturnType<typeof setTimeout>>(undefined);

  // The iOS wheel reports every tick; only the time it settles on is saved.
  const pick = (date: Date) => {
    setValue(date);
    clearTimeout(pending.current);
    pending.current = setTimeout(() => onChange(dateToTime(date)), 500);
  };

  return (
    <View>
      <Text className="text-muted-foreground text-sm">{label}</Text>
      {Platform.OS === 'ios' ? (
        <DateTimePicker
          mode="time"
          display="compact"
          themeVariant="dark"
          accentColor={ACCENT_COLOR}
          value={value}
          onValueChange={(_event, date) => pick(date)}
        />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}, ${formatDate(value, TIME_OPTIONS)}`}
          onPress={() => setOpen(true)}
          className="active:opacity-70"
          style={{ minHeight: 48, justifyContent: 'center' }}
        >
          <Text className="text-primary text-base">{formatDate(value, TIME_OPTIONS)}</Text>
        </Pressable>
      )}
      {open ? (
        <DateTimePicker
          mode="time"
          is24Hour={is24HourClock()}
          accentColor={ACCENT_COLOR}
          value={value}
          onDismiss={() => setOpen(false)}
          onValueChange={(_event, date) => {
            setOpen(false);
            setValue(date);
            onChange(dateToTime(date));
          }}
        />
      ) : null}
    </View>
  );
}

// Lines text up with the label beside an 18 dp icon and its 10 dp gap.
const ICON_INDENT = { marginLeft: 28 };

function SettingRow({
  icon: Icon,
  label,
  description,
  note,
  value,
  onValueChange,
  disabled,
}: {
  icon?: LucideIcon;
  label: string;
  description?: string;
  note?: SettingNote;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View className="min-h-[52px] flex-row items-center justify-between px-4 py-3">
      <View className="mr-4 flex-1">
        <View className="flex-row items-center">
          {Icon && (
            <Icon
              size={18}
              color={disabled ? colors.text.muted.dark : colors.text.secondary.dark}
              style={{ marginRight: 10 }}
            />
          )}
          <Text className={cn('text-base', disabled && 'opacity-50')}>{label}</Text>
        </View>
        {description ? (
          <Text
            className={cn('text-muted-foreground mt-0.5 text-xs', disabled && 'opacity-50')}
            style={Icon && ICON_INDENT}
          >
            {description}
          </Text>
        ) : null}
        {note ? (
          <Text
            className={cn('mt-0.5 text-xs', note.warn ? 'text-warning' : 'text-muted-foreground')}
            style={Icon && ICON_INDENT}
          >
            {note.text}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        accessibilityLabel={label}
        disabled={disabled}
        trackColor={{ false: colors.switch.trackOff, true: colors.switch.trackOn }}
        thumbColor={value ? colors.switch.thumbOn : colors.switch.thumbOff}
      />
    </View>
  );
}

function RateLimitStatus({
  remainingMinute,
  remainingHour,
  maxPerMinute,
  maxPerHour,
}: {
  remainingMinute?: number;
  remainingHour?: number;
  maxPerMinute: number;
  maxPerHour: number;
}) {
  const { t } = useTranslation(['notifications']);
  return (
    <View className="px-4 py-3">
      <Text className="text-muted-foreground mb-2 text-sm">
        {t('notifications:settings.rateLimit')}
      </Text>
      <View className="flex-row gap-4">
        <View className="bg-surface flex-1 rounded-lg p-3">
          <Text className="text-muted-foreground mb-1 text-xs">
            {t('notifications:settings.perMinute')}
          </Text>
          <Text className="text-lg font-semibold">
            {remainingMinute ?? maxPerMinute} / {maxPerMinute}
          </Text>
        </View>
        <View className="bg-surface flex-1 rounded-lg p-3">
          <Text className="text-muted-foreground mb-1 text-xs">
            {t('notifications:settings.perHour')}
          </Text>
          <Text className="text-lg font-semibold">
            {remainingHour ?? maxPerHour} / {maxPerHour}
          </Text>
        </View>
      </View>
    </View>
  );
}

export default function NotificationSettingsScreen() {
  const { t } = useTranslation(['mobile', 'common', 'notifications']);
  const [backgroundRefresh] = useState(backgroundRefreshStatus);
  const queryClient = useQueryClient();
  const server = useAuthStateStore((s) => s.server);
  // 2.2 servers ignore the per-rule-type filter (rule.type is null on automation runs).
  const { supports } = useServerVersion();
  const showRuleTypes = !supports(SERVER_2_2);

  // Fetch current preferences (per-device, not per-server)
  const {
    data: preferences,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.notifications.preferences(),
    queryFn: ({ signal }) => api.notifications.getPreferences(signal),
    enabled: !!server, // Still need auth
  });

  // Refetched on foreground, so a change made in the phone's settings shows on return.
  const { data: permission } = useQuery({
    queryKey: queryKeys.notifications.permission(),
    queryFn: () => Notifications.getPermissionsAsync(),
  });

  // Update mutation with optimistic updates
  const updateMutation = useMutation({
    mutationFn: api.notifications.updatePreferences,
    onMutate: async (newData) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.notifications.preferences() });
      const previousData = queryClient.getQueryData<NotificationPreferences>(
        queryKeys.notifications.preferences()
      );
      queryClient.setQueryData(
        queryKeys.notifications.preferences(),
        (old: NotificationPreferences | undefined) => (old ? { ...old, ...newData } : old)
      );
      return { previousData };
    },
    onError: (error: Error, _newData, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(queryKeys.notifications.preferences(), context.previousData);
      }
      haptics.error();
      Alert.alert(t('common:errors.somethingWentWrong'), error.message);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.preferences() });
    },
  });

  // Test notification mutation
  const testMutation = useMutation({
    mutationFn: api.notifications.sendTest,
    onSuccess: (result) => {
      Alert.alert(
        result.success ? t('mobile:notifications.testSent') : t('mobile:notifications.testFailed'),
        result.message
      );
    },
    onError: (error: Error) => {
      Alert.alert(
        t('common:states.error'),
        error.message || t('mobile:notifications.failedToSendTest')
      );
    },
  });

  const handleUpdate = (
    key: keyof Omit<NotificationPreferences, 'id' | 'mobileSessionId' | 'createdAt' | 'updatedAt'>,
    value: boolean | number | string | string[]
  ) => {
    updateMutation.mutate({ [key]: value });
  };

  // Quiet hours follow the device: a server still holding another zone, or no times, is
  // corrected once per visit. Once only, so a rejected save cannot loop.
  const quietHoursSynced = useRef(false);
  const { mutate: savePreferences } = updateMutation;
  useEffect(() => {
    if (!preferences?.quietHoursEnabled || quietHoursSynced.current) return;
    quietHoursSynced.current = true;
    const timezone = getDeviceTimezone();
    const fix = {
      ...(preferences.quietHoursTimezone !== timezone && { quietHoursTimezone: timezone }),
      ...(!preferences.quietHoursStart && { quietHoursStart: DEFAULT_QUIET_START }),
      ...(!preferences.quietHoursEnd && { quietHoursEnd: DEFAULT_QUIET_END }),
    };
    if (Object.keys(fix).length > 0) savePreferences(fix);
  }, [preferences, savePreferences]);

  if (isLoading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background.dark }} edges={['bottom']}>
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={ACCENT_COLOR} />
          <Text className="text-muted-foreground mt-4">
            {t('mobile:notifications.loadingPreferences')}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!preferences) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background.dark }} edges={['bottom']}>
        <ErrorState
          className="flex-1 justify-center"
          title={t('mobile:notifications.unableToLoadPreferences')}
          message={error?.message ?? t('common:errors.generic')}
          onRetry={() => void refetch()}
        />
      </SafeAreaView>
    );
  }

  const pushEnabled = preferences.pushEnabled;
  const { delivery } = preferences;
  const switches = delivery?.switches;

  const senderNote = (key: PushEventPreference): SettingNote | undefined => {
    if (!delivery) return undefined;
    if (switches) {
      const { others, scoped } = switches[key];
      if (others === 0) return undefined;
      const text = t('mobile:notifications.alsoSentBy', {
        count: others,
        defaultValue_one:
          'Also sent by {{count}} automation from the web dashboard, which this switch does not change',
        defaultValue_other:
          'Also sent by {{count}} automations from the web dashboard, which this switch does not change',
      });
      if (scoped === 0) return { text };
      const scopedText = t('mobile:notifications.scopedSenders', {
        count: scoped,
        defaultValue_one: '{{count}} of them is limited to one server',
        defaultValue_other: '{{count}} of them are limited to one server',
      });
      return { text: `${text}. ${scopedText}` };
    }
    if (key === 'onViolationDetected' && delivery.violationsSubscribed) {
      return {
        text: t('mobile:notifications.everyViolationSent', {
          defaultValue: 'Every violation is sent to Mobile push',
        }),
      };
    }
    const count = delivery.automations[key];
    if (count > 0) {
      return {
        text: t('mobile:notifications.sentByAutomations', {
          count,
          defaultValue: 'Sent by {{count}} automations',
          defaultValue_one: 'Sent by {{count}} automation',
          defaultValue_other: 'Sent by {{count}} automations',
        }),
      };
    }
    return {
      warn: true,
      text:
        key === 'onViolationDetected'
          ? t('mobile:notifications.noViolationSender', {
              defaultValue: 'Receive violations is off for Mobile push',
            })
          : t('mobile:notifications.noAutomationSends', {
              defaultValue: 'No automation sends this to Mobile push',
            }),
    };
  };

  const eventRows: {
    key: PushEventPreference;
    icon: LucideIcon;
    label: string;
    description: string;
  }[] = [
    {
      key: 'onViolationDetected',
      icon: ShieldAlert,
      label: t('notifications:settings.violationDetected'),
      description: t('mobile:notifications.ruleViolationTriggered'),
    },
    {
      key: 'onStreamStarted',
      icon: Play,
      label: t('notifications:settings.streamStarted'),
      description: t('mobile:notifications.newPlaybackBegan'),
    },
    {
      key: 'onStreamStopped',
      icon: Square,
      label: t('notifications:settings.streamStopped'),
      description: t('mobile:notifications.playbackEnded'),
    },
    {
      key: 'onNewDevice',
      icon: Smartphone,
      label: t('notifications:settings.newDevice'),
      description: t('mobile:notifications.newDeviceDetected'),
    },
    {
      key: 'onTrustScoreChanged',
      icon: AlertTriangle,
      label: t('notifications:settings.trustScoreChanged'),
      description: t('mobile:notifications.trustScoreDegraded'),
    },
    {
      key: 'onServerDown',
      icon: ServerCrash,
      label: t('notifications:settings.serverDown'),
      description: t('mobile:notifications.serverUnreachable'),
    },
    {
      key: 'onServerUp',
      icon: ServerCog,
      label: t('notifications:settings.serverUp'),
      description: t('mobile:notifications.serverBackOnline'),
    },
  ];

  const ruleTypeLabels: Record<string, string> = {
    impossible_travel: t('mobile:notifications.ruleTypes.impossibleTravel', {
      defaultValue: 'Impossible Travel',
    }),
    simultaneous_locations: t('mobile:notifications.ruleTypes.simultaneousLocations', {
      defaultValue: 'Simultaneous Locations',
    }),
    device_velocity: t('mobile:notifications.ruleTypes.deviceVelocity', {
      defaultValue: 'Device Velocity',
    }),
    concurrent_streams: t('notifications:settings.concurrentStreams'),
    geo_restriction: t('mobile:notifications.ruleTypes.geoRestriction', {
      defaultValue: 'Geo Restriction',
    }),
    account_inactivity: t('mobile:notifications.ruleTypes.accountInactivity', {
      defaultValue: 'Account Inactivity',
    }),
  };

  const severityOptions: SegmentedOption<string>[] = [
    {
      value: '1',
      label: t('mobile:notifications.severityAll', { defaultValue: 'All' }),
      accessibilityLabel: t('notifications:settings.allSeverity'),
    },
    {
      value: '2',
      label: t('mobile:notifications.severityWarningUp', { defaultValue: 'Warning+' }),
      accessibilityLabel: t('notifications:settings.warningAndHigh'),
    },
    {
      value: '3',
      label: t('mobile:notifications.severityHighOnly', { defaultValue: 'High only' }),
      accessibilityLabel: t('notifications:settings.highOnly'),
    },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background.dark }} edges={['bottom']}>
      <ScrollView style={{ flex: 1 }} contentContainerClassName="p-4">
        {/* Master Toggle */}
        <SettingsSection
          title={t('mobile:notifications.pushNotifications', {
            defaultValue: 'Push Notifications',
          })}
        >
          <SettingRow
            icon={Bell}
            label={t('notifications:settings.enablePushNotifications')}
            description={t('mobile:notifications.receiveAlerts')}
            value={pushEnabled}
            onValueChange={(v) => handleUpdate('pushEnabled', v)}
          />
          {permission && !permission.granted ? (
            <Notice
              warn
              icon={BellOff}
              text={t('mobile:notifications.permissionOff', {
                defaultValue:
                  "Notifications are turned off for Tracearr in this phone's settings, so nothing can be shown.",
              })}
              action={{
                label: t('mobile:notifications.openSettings', { defaultValue: 'Open Settings' }),
                onPress: () => void Linking.openSettings(),
              }}
            />
          ) : delivery && !delivery.tokenRegistered ? (
            <Notice
              warn
              icon={Smartphone}
              text={t('mobile:notifications.tokenMissing', {
                defaultValue:
                  'Your server has no push token for this device yet. The app registers again each time it opens.',
              })}
            />
          ) : null}
          {delivery && !delivery.destinationEnabled ? (
            <Notice
              warn
              icon={AlertTriangle}
              text={t('mobile:notifications.destinationOff', {
                defaultValue:
                  'The Mobile push destination is switched off on your server. Turn it on in the web dashboard under Settings, Notifications, Destinations.',
              })}
            />
          ) : null}
          {backgroundRefresh === 'denied' || backgroundRefresh === 'restricted' ? (
            <Notice
              icon={RefreshCw}
              text={t('mobile:notifications.backgroundRefreshOff', {
                defaultValue:
                  'Background App Refresh is off for Tracearr. Silent pushes cannot update the widget until it is on.',
              })}
            />
          ) : null}
        </SettingsSection>

        {/* Event Toggles */}
        <SettingsSection
          title={t('notifications:settings.notificationEvents')}
          footer={
            switches
              ? t('mobile:notifications.sharedEventsFooter', {
                  defaultValue:
                    'These switches change what your server sends to Mobile push, so they apply to every paired device. Push notifications and quiet hours apply to this device only.',
                })
              : delivery
                ? t('mobile:notifications.eventsFooter', {
                    defaultValue:
                      'Your server pushes an event when an automation sends it to the Mobile push destination. These switches choose which of those this device shows. Automations are set up in the web dashboard.',
                  })
                : undefined
          }
        >
          {eventRows.map((row, index) => (
            <View key={row.key}>
              {index > 0 && <Divider />}
              <SettingRow
                icon={row.icon}
                label={row.label}
                description={row.description}
                note={senderNote(row.key)}
                value={preferences[row.key]}
                onValueChange={(v) => handleUpdate(row.key, v)}
                disabled={!pushEnabled || (!!switches && !delivery?.destinationEnabled)}
              />
            </View>
          ))}
        </SettingsSection>

        {/* Violation filters, while violations reach this device by any sender */}
        {pushEnabled &&
          (preferences.onViolationDetected || !!switches?.onViolationDetected.others) && (
            <>
              {showRuleTypes && (
                <SettingsSection
                  title={t('mobile:notifications.violationTypes', {
                    defaultValue: 'Violation Types',
                  })}
                >
                  <SettingRow
                    icon={ShieldAlert}
                    label={t('mobile:notifications.allViolationTypes')}
                    description={t('mobile:notifications.notifyForEveryRule')}
                    value={preferences.violationRuleTypes.length === 0}
                    onValueChange={(allEnabled) => {
                      if (allEnabled) {
                        handleUpdate('violationRuleTypes', []);
                      } else {
                        // When turning off "All", enable all individual types
                        handleUpdate(
                          'violationRuleTypes',
                          RULE_TYPES.map((r) => r.value)
                        );
                      }
                    }}
                  />
                  {preferences.violationRuleTypes.length > 0 && (
                    <>
                      {RULE_TYPES.map((ruleType) => {
                        const isEnabled = preferences.violationRuleTypes.includes(ruleType.value);
                        return (
                          <View key={ruleType.value}>
                            <Divider />
                            <SettingRow
                              icon={ruleType.icon}
                              label={ruleTypeLabels[ruleType.value] ?? ruleType.value}
                              value={isEnabled}
                              onValueChange={(enabled) => {
                                const current = preferences.violationRuleTypes;
                                if (enabled) {
                                  handleUpdate('violationRuleTypes', [...current, ruleType.value]);
                                } else {
                                  const updated = current.filter((v) => v !== ruleType.value);
                                  // If none left, keep at least one or revert to all
                                  handleUpdate(
                                    'violationRuleTypes',
                                    updated.length === 0 ? [] : updated
                                  );
                                }
                              }}
                            />
                          </View>
                        );
                      })}
                    </>
                  )}
                </SettingsSection>
              )}

              <SettingsSection title={t('notifications:settings.minimumSeverity')}>
                <View className="px-4 py-3">
                  <View
                    style={{
                      width: '100%',
                      maxWidth: layout.secondaryMaxWidth,
                      alignSelf: 'center',
                    }}
                  >
                    <SegmentedControl
                      options={severityOptions}
                      value={String(preferences.violationMinSeverity)}
                      onChange={(value) => {
                        haptics.selection();
                        handleUpdate('violationMinSeverity', Number(value));
                      }}
                      accessibilityLabel={t('notifications:settings.minimumSeverity')}
                    />
                  </View>
                  <Text className="text-muted-foreground mt-2 text-xs">
                    {t('mobile:notifications.severityDescription')}
                  </Text>
                </View>
              </SettingsSection>
            </>
          )}

        {/* Quiet Hours */}
        <SettingsSection title={t('notifications:settings.quietHours')}>
          <SettingRow
            icon={Moon}
            label={t('notifications:settings.enableQuietHours')}
            description={t('mobile:notifications.quietHoursDescription')}
            value={preferences.quietHoursEnabled}
            onValueChange={(v) =>
              updateMutation.mutate({
                quietHoursEnabled: v,
                ...(v && {
                  quietHoursStart: preferences.quietHoursStart ?? DEFAULT_QUIET_START,
                  quietHoursEnd: preferences.quietHoursEnd ?? DEFAULT_QUIET_END,
                  quietHoursTimezone: getDeviceTimezone(),
                }),
              })
            }
            disabled={!pushEnabled}
          />
          {pushEnabled && preferences.quietHoursEnabled && (
            <>
              <Divider />
              <View className="px-4 py-3">
                <View className="flex-row items-center justify-between">
                  <QuietTime
                    label={t('mobile:notifications.startTime')}
                    time={preferences.quietHoursStart ?? DEFAULT_QUIET_START}
                    onChange={(time) => handleUpdate('quietHoursStart', time)}
                  />
                  <Text className="text-muted-foreground mx-4">{t('mobile:notifications.to')}</Text>
                  <QuietTime
                    label={t('mobile:notifications.endTime')}
                    time={preferences.quietHoursEnd ?? DEFAULT_QUIET_END}
                    onChange={(time) => handleUpdate('quietHoursEnd', time)}
                  />
                </View>
                <Text className="text-muted-foreground mt-2 text-xs">
                  {t('mobile:notifications.timezoneLabel', { timezone: getDeviceTimezone() })}
                </Text>
              </View>
              <Divider />
              <SettingRow
                icon={Flame}
                label={t('notifications:settings.overrideForCritical')}
                description={t('mobile:notifications.criticalOverrideDescription')}
                value={preferences.quietHoursOverrideCritical}
                onValueChange={(v) => handleUpdate('quietHoursOverrideCritical', v)}
              />
            </>
          )}
        </SettingsSection>

        {/* Rate Limiting */}
        <SettingsSection title={t('notifications:settings.rateLimiting')}>
          <RateLimitStatus
            remainingMinute={preferences.rateLimitStatus?.remainingMinute}
            remainingHour={preferences.rateLimitStatus?.remainingHour}
            maxPerMinute={preferences.maxPerMinute}
            maxPerHour={preferences.maxPerHour}
          />
          <Divider />
          <View className="px-4 py-2">
            <Text className="text-muted-foreground text-xs leading-4">
              {t('mobile:notifications.rateLimitDescription', {
                perMinute: preferences.maxPerMinute,
                perHour: preferences.maxPerHour,
              })}
            </Text>
          </View>
        </SettingsSection>

        {/* Test Notification */}
        <View
          className="mt-2 mb-4"
          style={{ width: '100%', maxWidth: layout.secondaryMaxWidth, alignSelf: 'center' }}
        >
          <Button
            onPress={() => testMutation.mutate()}
            disabled={!pushEnabled || testMutation.isPending}
            className={cn(!pushEnabled && 'opacity-50')}
          >
            {testMutation.isPending ? (
              <ActivityIndicator size="small" color={colors.background.dark} />
            ) : (
              t('mobile:notifications.sendTestNotification')
            )}
          </Button>
          <Text className="text-muted-foreground mt-2 text-center text-xs">
            {t('mobile:notifications.testReach', {
              defaultValue:
                'Checks that your server can reach this phone. It skips automations, the switches above and quiet hours.',
            })}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
