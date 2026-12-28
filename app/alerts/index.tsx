/**
 * Alerts screen - violations with infinite scroll, filters and acknowledge all
 * Opened from the bell in the tab headers
 * Query keys are scoped by the global ServerScope selection for cache isolation
 *
 * Responsive layout:
 * - Phone: Single column, compact cards
 * - Tablet (md+): 2-column grid, larger avatars
 */
import { useState, useMemo, useCallback, useRef } from 'react';
import { View, RefreshControl, Pressable, ActivityIndicator, Alert, Platform } from 'react-native';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery, useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { Stack, useRouter, useFocusEffect } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { Check, CheckCheck, Filter, ChevronRight, Workflow } from 'lucide-react-native';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';
import { haptics } from '@/lib/haptics';
import { safeFormatDistanceToNow } from '@/lib/dateFormat';
import { ruleIcon, violationDescription } from '@/lib/violations';
import { ROUTES } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { nextPageOf, pageMetaOf } from '@/lib/listPage';
import { keyById } from '@/lib/listKeys';
import { useMediaServer } from '@/providers/MediaServerProvider';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import { useResponsive } from '@/hooks/useResponsive';
import { useSplitSelection } from '@/hooks/useSplitSelection';
import { useReturnToTabs } from '@/hooks/useOpenInTabs';
import { ICON_BUTTON } from '@/components/navigation/TabHeaderButtons';
import {
  useBulkAcknowledgeViolations,
  useServerVersion,
  useUnacknowledgedAlertsCount,
  SERVER_2_2,
} from '@/hooks';
import { Text } from '@/components/ui/text';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SplitPane } from '@/components/ui/split-pane';
import { ViolationDetail } from '@/screens/ViolationDetail';
import { SegmentedControl, type SegmentedOption } from '@/components/ui/segmented-control';
import { UserAvatar } from '@/components/ui/user-avatar';
import { SeverityBadge } from '@/components/violations/SeverityBadge';
import { colors, spacing, ACCENT_COLOR, layout } from '@/lib/theme';
import type { ViolationWithDetails, ViolationSeverity, UnitSystem } from '@tracearr/shared';
import { ALL_SERVERS } from '@tracearr/shared';
import { useTranslation } from '@tracearr/translations/mobile';

const PAGE_SIZE = 50;

type SeverityFilter = ViolationSeverity | 'all';
type StatusFilter = 'all' | 'pending' | 'acknowledged';

// min-h-9 is 31.5 dp (see button.tsx on rem and the dpi sweep).
const ACKNOWLEDGE_HIT_SLOP = { top: 10, bottom: 10 };
// Letting go past this acknowledges at once: the card already has a button to tap.
const SWIPE_TO_ACKNOWLEDGE = 96;

export function ViolationCard({
  violation,
  onAcknowledge,
  isAcknowledging,
  onPress,
  unitSystem,
  isTablet,
  selected = false,
}: {
  violation: ViolationWithDetails;
  onAcknowledge: () => void;
  isAcknowledging: boolean;
  onPress: () => void;
  unitSystem: UnitSystem;
  isTablet?: boolean;
  selected?: boolean;
}) {
  const { t } = useTranslation(['common']);
  const displayName = violation.user.identityName ?? violation.user.username;
  const ruleName = violation.rule.name || t('common:labels.unknown');
  const timeAgo = safeFormatDistanceToNow(violation.createdAt, t('common:labels.unknown'));
  const description = violationDescription(violation, unitSystem);
  const severity = t(`common:severity.${violation.severity}`);
  const RuleIcon = ruleIcon(violation.rule.type);
  const acknowledgeLabel = t('common:actions.acknowledge');
  const canAcknowledge = !violation.acknowledgedAt && !isAcknowledging;
  const swipeable = useRef<SwipeableMethods>(null);

  return (
    <ReanimatedSwipeable
      ref={swipeable}
      enabled={canAcknowledge}
      rightThreshold={SWIPE_TO_ACKNOWLEDGE}
      overshootFriction={4}
      containerStyle={{ marginBottom: spacing.sm + spacing.xs }}
      renderRightActions={() => (
        <View
          className="items-center justify-center gap-1"
          style={{ width: SWIPE_TO_ACKNOWLEDGE }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Check size={22} color={ACCENT_COLOR} />
          <Text
            className="text-primary text-xs font-semibold"
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.2}
          >
            {acknowledgeLabel}
          </Text>
        </View>
      )}
      onSwipeableWillOpen={() => {
        swipeable.current?.close();
        onAcknowledge();
      }}
    >
      <Card padding="compact" className={cn(selected && 'border-primary bg-primary/10')}>
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityState={{ selected }}
          accessibilityLabel={[displayName, ruleName, description, severity, timeAgo].join(', ')}
          accessibilityActions={
            canAcknowledge ? [{ name: 'acknowledge', label: acknowledgeLabel }] : undefined
          }
          onAccessibilityAction={onAcknowledge}
          className="active:opacity-80"
        >
          <View className="flex-row items-center gap-2.5">
            <UserAvatar
              thumbUrl={violation.user.thumbUrl}
              serverId={violation.user.serverId}
              name={displayName}
              size={isTablet ? 40 : 36}
            />
            <View className="flex-1">
              <Text className="text-base font-semibold" numberOfLines={1}>
                {displayName}
              </Text>
              <Text className="text-muted-foreground text-xs">{timeAgo}</Text>
            </View>
            <SeverityBadge severity={violation.severity} />
            <ChevronRight size={16} color={colors.icon.default} />
          </View>

          <View className="mt-2.5 flex-row items-center gap-1.5">
            <RuleIcon size={14} color={ACCENT_COLOR} />
            <Text className="text-primary flex-1 text-sm font-medium" numberOfLines={1}>
              {ruleName}
            </Text>
          </View>
          <Text className="text-muted-foreground mt-0.5 text-sm" numberOfLines={2}>
            {description}
          </Text>
        </Pressable>

        {!violation.acknowledgedAt ? (
          <Pressable
            className="bg-primary/15 mt-2.5 min-h-9 flex-row items-center justify-center gap-2 rounded-lg active:opacity-70"
            hitSlop={ACKNOWLEDGE_HIT_SLOP}
            onPress={onAcknowledge}
            disabled={isAcknowledging}
            accessibilityRole="button"
            accessibilityLabel={`${acknowledgeLabel}, ${displayName}, ${ruleName}`}
            accessibilityState={{ disabled: isAcknowledging, busy: isAcknowledging }}
          >
            {isAcknowledging ? (
              <ActivityIndicator size="small" color={ACCENT_COLOR} />
            ) : (
              <Check size={16} color={ACCENT_COLOR} />
            )}
            <Text className="text-primary text-sm font-semibold">{acknowledgeLabel}</Text>
          </Pressable>
        ) : (
          <View className="mt-2 flex-row items-center gap-1.5">
            <Check size={14} color={colors.success} />
            <Text className="text-success text-xs font-medium">
              {t('common:states.acknowledged')}
            </Text>
          </View>
        )}
      </Card>
    </ReanimatedSwipeable>
  );
}

export default function AlertsScreen() {
  const { t } = useTranslation(['mobile', 'common', 'pages', 'nav']);
  const router = useRouter();
  const returnToTabs = useReturnToTabs();
  const queryClient = useQueryClient();
  const { scope, servers, selectedServers, isAllServersSelected } = useMediaServer();
  const { isTablet, isSplit } = useResponsive();
  const { supports } = useServerVersion();
  const showAutomations = supports(SERVER_2_2);

  // "All Severities" truncates in a quarter-width phone segment, so it is the spoken label only.
  const allLabel = t('mobile:alerts.all', { defaultValue: 'All' });
  const severityOptions: SegmentedOption<SeverityFilter>[] = [
    { value: 'all', label: allLabel, accessibilityLabel: t('pages:violations.allSeverities') },
    { value: 'high', label: t('common:severity.high') },
    { value: 'warning', label: t('common:severity.warning') },
    { value: 'low', label: t('common:severity.low') },
  ];

  const statusOptions: SegmentedOption<StatusFilter>[] = [
    { value: 'all', label: allLabel, accessibilityLabel: t('pages:violations.allStatuses') },
    { value: 'pending', label: t('common:states.pending') },
    { value: 'acknowledged', label: t('common:states.acknowledged') },
  ];

  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [isCountingPending, setIsCountingPending] = useState(false);
  const severity = severityFilter === 'all' ? undefined : severityFilter;

  // Regular width shows the violation beside the list instead of pushing it.
  const {
    selection,
    open: openViolation,
    clear,
  } = useSplitSelection({
    isSplit,
    detail: 'violation',
    push: (id, mem) => router.push({ pathname: '/alerts/violation/[id]', params: { id, mem } }),
  });
  const selectedId = selection?.id ?? null;

  const { data: settings } = useQuery({
    queryKey: queryKeys.settings(),
    queryFn: ({ signal }) => api.settings.get(signal),
    staleTime: 1000 * 60 * 5,
  });
  const unitSystem = settings?.unitSystem ?? 'metric';

  // Clear iOS app icon badge when viewing alerts screen
  // This matches standard iOS UX where viewing notifications clears the badge
  // The badge syncs with actual count on foreground and after acknowledging
  useFocusEffect(
    useCallback(() => {
      void Notifications.setBadgeCountAsync(0);
    }, [])
  );

  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, refetch, isLoading, error } =
    useInfiniteQuery({
      queryKey: queryKeys.violations.list(scope, severityFilter, statusFilter),
      queryFn: ({ pageParam, signal }) =>
        api.violations.list(
          {
            pageSize: PAGE_SIZE,
            severity,
            acknowledged: statusFilter === 'all' ? undefined : statusFilter === 'acknowledged',
            scope,
            page: pageParam,
          },
          signal
        ),
      initialPageParam: 1,
      getNextPageParam: (lastPage) => nextPageOf(lastPage),
    });

  const { count: pendingCount, isLoaded: pendingLoaded } = useUnacknowledgedAlertsCount(severity);

  const { controlKey, refreshControlProps } = usePullToRefresh(() =>
    Promise.all([
      refetch(),
      queryClient.invalidateQueries({
        queryKey: queryKeys.violations.unacknowledgedCount(scope, severity),
      }),
    ])
  );

  const showMutationError = (mutationError: Error) => {
    haptics.error();
    Alert.alert(t('common:errors.somethingWentWrong'), mutationError.message);
  };

  const acknowledgeMutation = useMutation({
    mutationFn: api.violations.acknowledge,
    onSuccess: () => {
      haptics.success();
      void queryClient.invalidateQueries({ queryKey: queryKeys.violations.all() });
      void api.violations
        .unacknowledgedCount({ scope: ALL_SERVERS })
        .then((count) => Notifications.setBadgeCountAsync(count))
        .catch(() => {});
    },
    onError: showMutationError,
  });
  const acknowledgingId = acknowledgeMutation.isPending ? acknowledgeMutation.variables : null;

  const bulkAcknowledge = useBulkAcknowledgeViolations();

  const violations = data?.pages.flatMap((page) => page.data) ?? [];
  const total = data?.pages[0] ? pageMetaOf(data.pages[0]).total : null;

  const hasActiveFilters = severityFilter !== 'all' || statusFilter !== 'all';

  // A 2.1 server drops `acknowledged: true` from the bulk filter and would acknowledge
  // everything, so the action does not exist on that tab.
  const canAcknowledgeAll = statusFilter !== 'acknowledged' && pendingLoaded && pendingCount > 0;

  const scopeLabel =
    (isAllServersSelected && servers.length > 1) || selectedServers.length === 0
      ? t('mobile:alerts.allServers', { defaultValue: 'all servers' })
      : selectedServers.map((server) => server.name).join(', ');

  const confirmAcknowledgeAll = (count: number) => {
    if (count === 0) return;
    haptics.warning();
    Alert.alert(
      t('mobile:alerts.acknowledgeAllTitle', {
        count,
        defaultValue: 'Acknowledge {{count}} alerts?',
        defaultValue_one: 'Acknowledge {{count}} alert?',
        defaultValue_other: 'Acknowledge {{count}} alerts?',
      }),
      severity
        ? t('mobile:alerts.acknowledgeAllBodySeverity', {
            severity: t(`common:severity.${severity}`),
            servers: scopeLabel,
            defaultValue:
              'Every pending alert with {{severity}} severity on {{servers}} will be marked as acknowledged. This cannot be undone.',
          })
        : t('mobile:alerts.acknowledgeAllBody', {
            servers: scopeLabel,
            defaultValue:
              'Every pending alert on {{servers}} will be marked as acknowledged. This cannot be undone.',
          }),
      [
        { text: t('common:actions.cancel'), style: 'cancel' },
        {
          text: t('common:actions.acknowledge'),
          onPress: () =>
            // `acknowledged: false` on every tab: left undefined, the server re-stamps
            // alerts that were already acknowledged and counts them in its result.
            bulkAcknowledge.mutate(
              { selectAll: true, filters: { scope, severity, acknowledged: false } },
              { onSuccess: () => haptics.success(), onError: showMutationError }
            ),
        },
      ]
    );
  };

  // The confirm states a count read at the moment of the tap, not the cached one.
  const handleAcknowledgeAll = () => {
    if (!canAcknowledgeAll) return;
    setIsCountingPending(true);
    queryClient
      .fetchQuery({
        queryKey: queryKeys.violations.unacknowledgedCount(scope, severity),
        queryFn: ({ signal }) => api.violations.unacknowledgedCount({ scope, severity }, signal),
        staleTime: 0,
      })
      .then(confirmAcknowledgeAll, showMutationError)
      .finally(() => setIsCountingPending(false));
  };

  const handleEndReached = () => {
    if (hasNextPage && !isFetchingNextPage) {
      void fetchNextPage();
    }
  };

  const extraData = useMemo(
    () => ({ unitSystem, isTablet, isSplit, acknowledgingId, selectedId }),
    [unitSystem, isTablet, isSplit, acknowledgingId, selectedId]
  );

  const openAutomations = () => router.push(ROUTES.AUTOMATIONS);
  const isBulkBusy = isCountingPending || bulkAcknowledge.isPending;

  const list = (
    <FlashList
      data={violations}
      keyExtractor={keyById}
      extraData={extraData}
      renderItem={({ item }) => (
        <ViolationCard
          violation={item}
          onAcknowledge={() => acknowledgeMutation.mutate(item.id)}
          isAcknowledging={acknowledgingId === item.id}
          onPress={() => openViolation(item.id)}
          unitSystem={unitSystem}
          isTablet={isTablet}
          selected={isSplit && selectedId === item.id}
        />
      )}
      contentContainerStyle={{
        paddingHorizontal: spacing.md,
        paddingTop: spacing.sm,
        paddingBottom: spacing.xl,
      }}
      onEndReached={handleEndReached}
      onEndReachedThreshold={0.5}
      refreshControl={<RefreshControl key={controlKey} {...refreshControlProps} />}
      ListHeaderComponent={
        <View
          className="mb-3 gap-2"
          style={{ width: '100%', maxWidth: layout.secondaryMaxWidth, alignSelf: 'flex-start' }}
        >
          <View className="min-h-9 flex-row flex-wrap items-center justify-between gap-2">
            <View className="flex-shrink flex-row flex-wrap items-center gap-2">
              {total !== null && (
                <Text className="text-muted-foreground text-sm">
                  {t('common:count.alert', { count: total })}
                </Text>
              )}
              {pendingLoaded && pendingCount > 0 && statusFilter !== 'acknowledged' && (
                <Badge variant="warning">
                  {t('mobile:alerts.pendingCount', {
                    count: pendingCount,
                    defaultValue: '{{count}} pending',
                  })}
                </Badge>
              )}
            </View>
            {canAcknowledgeAll && (
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={isBulkBusy}
                onPress={handleAcknowledgeAll}
              >
                {isBulkBusy ? (
                  <ActivityIndicator size="small" color={ACCENT_COLOR} />
                ) : (
                  <CheckCheck size={14} color={ACCENT_COLOR} />
                )}
                <Text className="text-xs font-medium">
                  {t('mobile:alerts.acknowledgeAll', { defaultValue: 'Acknowledge all' })}
                </Text>
              </Button>
            )}
          </View>

          <SegmentedControl
            options={severityOptions}
            value={severityFilter}
            onChange={(value) => {
              haptics.selection();
              setSeverityFilter(value);
            }}
            accessibilityLabel={t('common:labels.severity')}
          />
          <SegmentedControl
            options={statusOptions}
            value={statusFilter}
            onChange={(value) => {
              haptics.selection();
              setStatusFilter(value);
            }}
            accessibilityLabel={t('common:labels.status')}
          />
        </View>
      }
      ListFooterComponent={
        isFetchingNextPage ? (
          <View className="items-center py-4">
            <ActivityIndicator size="small" color={ACCENT_COLOR} />
          </View>
        ) : undefined
      }
      ListEmptyComponent={
        isLoading ? (
          <View className="items-center py-12">
            <ActivityIndicator size="large" color={ACCENT_COLOR} />
          </View>
        ) : error && !data ? (
          <ErrorState message={error.message} onRetry={() => void refetch()} />
        ) : hasActiveFilters ? (
          <EmptyState
            icon={Filter}
            title={t('mobile:alerts.noMatches', { defaultValue: 'No matching alerts' })}
            description={t('pages:violations.tryAdjustingFilters')}
            action={{
              label: t('mobile:alerts.clearFilters'),
              onPress: () => {
                setSeverityFilter('all');
                setStatusFilter('all');
              },
            }}
          />
        ) : (
          <EmptyState
            icon={Check}
            tone="success"
            title={t('mobile:alerts.allClear', { defaultValue: 'All clear' })}
            description={t('mobile:alerts.noAlertsRecorded', {
              defaultValue: 'No alerts have been recorded yet.',
            })}
          />
        )
      }
    />
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background.dark }} edges={['bottom']}>
      <ScreenHeader
        title={t('nav:alerts')}
        onBack={returnToTabs}
        right={
          showAutomations && Platform.OS !== 'ios'
            ? () => (
                <Pressable
                  onPress={openAutomations}
                  accessibilityRole="button"
                  accessibilityLabel={t('nav:automations')}
                  style={ICON_BUTTON}
                >
                  <Workflow size={22} color={colors.text.primary.dark} />
                </Pressable>
              )
            : undefined
        }
      />
      {showAutomations && Platform.OS === 'ios' ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            icon="point.3.connected.trianglepath.dotted"
            accessibilityLabel={t('nav:automations')}
            onPress={openAutomations}
          />
        </Stack.Toolbar>
      ) : null}

      <SplitPane
        split={isSplit}
        list={list}
        detail={
          selection ? (
            <ViolationDetail
              key={selection.mem}
              id={selection.id}
              mem={selection.mem}
              embedded
              onBack={clear}
            />
          ) : null
        }
        placeholder={{
          icon: Filter,
          title: t('mobile:alerts.selectAlert', { defaultValue: 'Select an alert' }),
        }}
      />
    </SafeAreaView>
  );
}
