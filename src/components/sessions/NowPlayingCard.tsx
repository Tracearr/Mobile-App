/**
 * Compact card showing an active streaming session
 * Displays poster, title, user, playback badge, progress bar and play/pause
 * status, plus a terminate button when the session allows it.
 *
 * Responsive enhancements for tablets:
 * - Larger poster (65x95 vs 50x70)
 * - Device icon
 * - Location footer
 */
import { useState } from 'react';
import {
  ActionSheetIOS,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { Image } from 'expo-image';
import {
  ChevronRight,
  Cpu,
  Film,
  MapPin,
  Monitor,
  Pause,
  Smartphone,
  Tablet,
  Tv,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useTranslation } from '@tracearr/translations/mobile';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { UserAvatar } from '@/components/ui/user-avatar';
import { AvatarWithProfile } from '@/components/ui/avatar-with-profile';
import { ServerEdge } from '@/components/server/ServerEdge';
import { ServerTag } from '@/components/server/ServerTag';
import { useImageUrl } from '@/hooks/useImageUrl';
import { useEstimatedProgress } from '@/hooks/useEstimatedProgress';
import { useResponsive } from '@/hooks/useResponsive';
import { useAuthStateStore } from '@/lib/authStateStore';
import { useMediaServer } from '@/providers/MediaServerProvider';
import { haptics } from '@/lib/haptics';
import { ACCENT_COLOR, colors, spacing } from '@/lib/theme';
import { formatDuration } from '@/lib/dateFormat';
import { getMediaDisplay } from '@/lib/mediaDisplay';
import { countryName } from '@/lib/regionNames';
import { cn, getBufferedPercent } from '@/lib/utils';
import type { ActiveSession } from '@tracearr/shared';
import { QualityBadge } from './QualityBadge';
import { TerminateSessionDialog } from './TerminateSessionDialog';

const TERMINATE_BUTTON_SIZE = 24;

interface NowPlayingCardProps {
  session: ActiveSession;
  /** False while another tab or screen covers the card, which stops its clock. */
  isVisible?: boolean;
  onPress?: (session: ActiveSession) => void;
  onViewUser: () => void;
  isMultiServer?: boolean;
  serverColor?: string | null;
}

/**
 * Get device icon based on device/product/platform info
 */
function getDeviceIcon(session: ActiveSession): LucideIcon {
  const device = session.device?.toLowerCase() || '';
  const product = session.product?.toLowerCase() || '';
  const platform = session.platform?.toLowerCase() || '';

  // TV devices
  if (
    device.includes('tv') ||
    product.includes('tv') ||
    platform.includes('tv') ||
    product.includes('roku') ||
    product.includes('firetv') ||
    product.includes('fire tv') ||
    product.includes('chromecast') ||
    product.includes('apple tv') ||
    product.includes('android tv')
  ) {
    return Tv;
  }
  // Tablets
  if (device.includes('ipad') || device.includes('tablet')) {
    return Tablet;
  }
  // Phones
  if (
    device.includes('iphone') ||
    device.includes('phone') ||
    device.includes('android') ||
    platform.includes('ios') ||
    platform.includes('android')
  ) {
    return Smartphone;
  }
  // Desktop/Web
  if (
    product.includes('web') ||
    product.includes('plex for windows') ||
    product.includes('plex for mac') ||
    product.includes('plex for linux') ||
    platform.includes('windows') ||
    platform.includes('macos') ||
    platform.includes('linux')
  ) {
    return Monitor;
  }
  // Default
  return Cpu;
}

/**
 * Get location string from session
 */
function getLocationString(session: ActiveSession): string | null {
  if (session.geoCity && session.geoCountry) {
    return `${session.geoCity}, ${countryName(session.geoCountry)}`;
  }
  if (session.geoCountry) {
    return countryName(session.geoCountry);
  }
  if (session.geoCity) {
    return session.geoCity;
  }
  return null;
}

/** Progress bar with time labels - like web. Apart from the card, so a second passing redraws only this. */
function PlaybackProgress({ session, isVisible }: { session: ActiveSession; isVisible: boolean }) {
  const { t } = useTranslation(['common']);
  // Use estimated progress for smooth updates between SSE/poll events
  const { estimatedProgressMs, progressPercent } = useEstimatedProgress(session, isVisible);
  const isLive = session.mediaType === 'live';
  const bufferedPercent = getBufferedPercent(session);

  return (
    <View className="px-2.5 pb-2">
      <View className="bg-surface h-1 overflow-hidden rounded-full">
        {bufferedPercent != null && bufferedPercent > progressPercent && (
          <View
            className="absolute inset-y-0 left-0"
            style={{
              width: `${bufferedPercent}%`,
              backgroundColor: ACCENT_COLOR,
              opacity: 0.4,
            }}
          />
        )}
        <View
          className="rounded-full"
          style={{
            height: '100%',
            width: `${isLive ? 100 : progressPercent}%`,
            backgroundColor: ACCENT_COLOR,
          }}
        />
      </View>
      <View className="mt-0.5 flex-row justify-between">
        <Text className="text-muted-foreground text-[10px]">
          {isLive
            ? t('common:media.liveTV')
            : formatDuration(estimatedProgressMs, { style: 'clock' })}
        </Text>
        {session.state === 'paused' || session.buffering ? (
          <Text className="text-warning text-[10px] font-medium">
            {t(session.buffering ? 'common:playback.buffering' : 'common:playback.paused')}
          </Text>
        ) : isLive ? null : (
          <Text className="text-muted-foreground text-[10px]">
            {session.totalDurationMs && estimatedProgressMs
              ? `-${formatDuration(session.totalDurationMs - estimatedProgressMs, { style: 'clock' })}`
              : formatDuration(session.totalDurationMs, { style: 'clock' })}
          </Text>
        )}
      </View>
    </View>
  );
}

export function NowPlayingCard({
  session,
  isVisible = true,
  onPress,
  onViewUser,
  isMultiServer,
  serverColor,
}: NowPlayingCardProps) {
  const { t } = useTranslation(['common', 'pages', 'settings']);
  const getImageUrl = useImageUrl();
  const { isTablet, isLargeText, select } = useResponsive();
  const { title, subtitle: mediaSubtitle } = getMediaDisplay(session);
  const subtitle =
    session.mediaType === 'trailer'
      ? [t('pages:automations.options.trailer'), mediaSubtitle].filter(Boolean).join(' · ')
      : mediaSubtitle;
  const [terminateOpen, setTerminateOpen] = useState(false);
  const isOffline = useAuthStateStore((s) => s.connectionState !== 'connected');
  const { servers } = useMediaServer();
  const stopRefused =
    servers.find((server) => server.id === session.serverId)?.canStopStreams === false;

  // Responsive sizing
  const posterWidth = select({ compact: 50, medium: 65 });
  const posterHeight = select({ compact: 70, medium: 95 });
  const avatarSize = select({ compact: 16, medium: 20 });

  const posterUrl = getImageUrl({
    serverId: session.serverId,
    path: session.thumbPath,
    width: posterWidth,
    height: posterHeight,
  });

  const isPaused = session.state === 'paused';
  const displayName =
    session.user?.identityName ?? session.user?.username ?? t('common:labels.unknown');
  const userThumbUrl = session.user?.thumbUrl || null;

  const DeviceIcon = getDeviceIcon(session);
  const location = getLocationString(session);

  const viewUserLabel = t('common:actions.viewProfile');
  const stopLabel = t('pages:terminateStream.title');
  const canStop = session.canTerminate && !isOffline && !stopRefused;

  const openMenu = (event: GestureResponderEvent) => {
    haptics.selection();
    const actions = [
      { label: viewUserLabel, run: onViewUser },
      ...(canStop ? [{ label: stopLabel, run: () => setTerminateOpen(true) }] : []),
    ];
    const cancel = t('common:actions.cancel');
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: displayName,
          message: title,
          options: [...actions.map((action) => action.label), cancel],
          cancelButtonIndex: actions.length,
          destructiveButtonIndex: canStop ? actions.length - 1 : undefined,
          anchor: Number(event.nativeEvent.target) || undefined,
          userInterfaceStyle: 'dark',
        },
        (index) => actions[index]?.run()
      );
    } else {
      Alert.alert(
        displayName,
        title,
        [
          { text: cancel, style: 'cancel' },
          ...actions.map((action) => ({ text: action.label, onPress: action.run })),
        ],
        { cancelable: true }
      );
    }
  };

  return (
    <Card padding="none" className="mb-2 overflow-hidden">
      {/* Background with poster blur - matches web's blur-xl */}
      {posterUrl && (
        <Image
          source={{ uri: posterUrl }}
          style={[StyleSheet.absoluteFill, { opacity: 0.25 }]}
          blurRadius={40}
          contentFit="cover"
        />
      )}

      <Pressable
        accessibilityRole="button"
        style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
        onPress={() => onPress?.(session)}
        onLongPress={openMenu}
        accessibilityActions={[{ name: 'viewUser', label: viewUserLabel }]}
        onAccessibilityAction={onViewUser}
      >
        {/* Main content row */}
        <View className="flex-row p-2.5" style={{ gap: isTablet ? spacing.md : spacing.sm }}>
          {/* Poster */}
          <View className="relative self-start">
            {posterUrl ? (
              <Image
                source={{ uri: posterUrl }}
                className="bg-card rounded-lg"
                style={{ width: posterWidth, height: posterHeight }}
                contentFit="cover"
              />
            ) : (
              <View
                className="bg-surface items-center justify-center rounded-lg"
                style={{ width: posterWidth, height: posterHeight }}
              >
                <Film size={isTablet ? 28 : 24} color={colors.icon.default} />
              </View>
            )}
            {/* Play/Pause overlay on poster - like web */}
            {isPaused && (
              <View
                style={StyleSheet.absoluteFill}
                className="items-center justify-center rounded-lg bg-black/60"
              >
                <Pause size={isTablet ? 24 : 20} color={colors.text.primary.dark} />
              </View>
            )}
          </View>

          {/* Info section: groups spaced apart, tight within */}
          <View className="flex-1" style={{ gap: isTablet ? 10 : 6 }}>
            {/* Title block */}
            <View>
              <View
                className="flex-row items-center gap-1.5"
                style={{
                  paddingRight: session.canTerminate ? TERMINATE_BUTTON_SIZE + 6 : 0,
                }}
              >
                <Text
                  className={`flex-1 font-semibold ${isTablet ? 'text-base leading-5' : 'text-sm leading-4'}`}
                  numberOfLines={1}
                >
                  {title}
                </Text>
                <QualityBadge session={session} iconOnly />
                {isTablet && (
                  <View className="h-6 w-6 items-center justify-center">
                    <DeviceIcon size={16} color={colors.text.muted.dark} />
                  </View>
                )}
              </View>
              {subtitle && (
                <Text
                  className={`text-muted-foreground mt-px ${isTablet ? 'text-sm' : 'text-xs'}`}
                  numberOfLines={1}
                >
                  {subtitle}
                </Text>
              )}
            </View>

            {/* User row */}
            <View className="flex-row items-center gap-1">
              <AvatarWithProfile
                serverId={session.serverId}
                profile={session.nonMainProfile}
                avatarSize={avatarSize}
                initials="two"
              >
                <UserAvatar
                  thumbUrl={userThumbUrl}
                  serverId={session.serverId}
                  name={displayName}
                  size={avatarSize}
                />
              </AvatarWithProfile>
              <Text className="text-secondary-foreground flex-1 text-xs" numberOfLines={1}>
                {displayName}
              </Text>
              <ChevronRight
                size={isTablet ? 16 : 14}
                color={colors.icon.default}
                style={{ opacity: 0.4 }}
              />
            </View>

            {/* Footer - server name (multi-server) and/or location */}
            {(isMultiServer || location) && (
              <View className={cn('flex-row items-center gap-1', isLargeText && 'flex-wrap')}>
                {isMultiServer && location && <ServerTag name={session.server.name} />}
                {isMultiServer && !location && (
                  // Alone in the row the tag keeps the cut it was drawn with mid-fold on an
                  // iPhone Duo, so here the name gets the full width.
                  <Text className="text-muted-foreground flex-1 text-[10px]" numberOfLines={1}>
                    {session.server.name}
                  </Text>
                )}
                {isMultiServer && location && !isLargeText && (
                  <Text className="text-muted-foreground text-[10px]">·</Text>
                )}
                {location && (
                  <View className="flex-row items-center gap-0.5" style={{ flexShrink: 1 }}>
                    <MapPin size={9} color={colors.text.muted.dark} />
                    <Text
                      className="text-muted-foreground flex-shrink text-[10px]"
                      numberOfLines={1}
                    >
                      {location}
                    </Text>
                  </View>
                )}
              </View>
            )}
          </View>
        </View>

        <PlaybackProgress session={session} isVisible={isVisible} />
      </Pressable>

      {isMultiServer && <ServerEdge color={serverColor} />}

      {/* A sibling of the card's Pressable: VoiceOver cannot reach a button nested in another. */}
      {session.canTerminate && (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              stopRefused ? t('settings:servers.cannotStopStreams') : `${stopLabel}, ${displayName}`
            }
            accessibilityState={{ disabled: isOffline || stopRefused }}
            disabled={isOffline || stopRefused}
            hitSlop={10}
            onPress={() => {
              haptics.warning();
              setTerminateOpen(true);
            }}
            className={`absolute top-2.5 right-2.5 items-center justify-center ${isOffline ? 'opacity-50' : ''}`}
            style={{
              width: TERMINATE_BUTTON_SIZE,
              height: TERMINATE_BUTTON_SIZE,
            }}
          >
            <X size={16} color={stopRefused ? colors.text.muted.dark : colors.error} />
          </Pressable>
          <TerminateSessionDialog
            visible={terminateOpen}
            onClose={() => setTerminateOpen(false)}
            sessionId={session.id}
            mediaTitle={title}
            name={displayName}
          />
        </>
      )}
    </Card>
  );
}
