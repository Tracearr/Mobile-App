import { View, Pressable } from 'react-native';
import { Crown } from 'lucide-react-native';
import type { ServerUserWithIdentity } from '@tracearr/shared';
import { useTranslation } from '@tracearr/translations/mobile';
import { Text } from '@/components/ui/text';
import { Card } from '@/components/ui/card';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useResponsive } from '@/hooks/useResponsive';
import { colors } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { safeFormatDistanceToNow, safeParseDate } from '@/lib/dateFormat';
import { TrustScoreBadge } from './TrustScoreBadge';
import { ServerPills } from './ServerPills';
import { getIdentityServers } from './identity';

interface UserListItemProps {
  user: ServerUserWithIdentity;
  onPress: () => void;
  isTablet: boolean;
  showServers: boolean;
  /** Highlighted as the row shown in the detail pane beside the list. */
  selected?: boolean;
}

export function UserListItem({
  user,
  onPress,
  isTablet,
  showServers,
  selected = false,
}: UserListItemProps) {
  const { t } = useTranslation(['common', 'pages', 'mobile']);
  const displayName = user.identityName ?? user.username;
  const joinedAt = safeParseDate(user.identityJoinedAt ?? user.joinedAt);
  const lastActivityAt = safeParseDate(user.identityLastActivityAt ?? user.lastActivityAt);

  const activity = lastActivityAt
    ? t('pages:users.mergeLastActive', {
        relative: safeFormatDistanceToNow(lastActivityAt),
      })
    : t('pages:users.mergeNeverActive');
  const { isLargeText } = useResponsive();
  const joined =
    isTablet && joinedAt
      ? t('mobile:users.joinedRelative', {
          relative: safeFormatDistanceToNow(joinedAt),
          defaultValue: 'Joined {{relative}}',
        })
      : null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className="active:opacity-70"
    >
      <Card
        padding="compact"
        className={cn(
          'mb-2 flex-row items-center gap-3',
          selected && 'border-primary bg-primary/10'
        )}
      >
        <UserAvatar
          thumbUrl={user.thumbUrl}
          serverId={user.thumbServerId === undefined ? user.serverId : user.thumbServerId}
          name={displayName}
          size={isTablet ? 56 : 48}
        />
        <View className="flex-1 gap-0.5">
          <View className="flex-row items-center gap-1.5">
            <Text className="flex-shrink text-base font-semibold" numberOfLines={1}>
              {displayName}
            </Text>
            {user.role === 'owner' && (
              <View accessible accessibilityLabel={t('common:labels.serverOwner')}>
                <Crown size={14} color={colors.warning} />
              </View>
            )}
          </View>
          <Text className="text-muted-foreground text-xs" numberOfLines={isLargeText ? 2 : 1}>
            {joined ? `${activity} · ${joined}` : activity}
          </Text>
          {showServers && (
            <ServerPills
              className="mt-0.5"
              servers={getIdentityServers(user.identityServers, {
                id: user.serverId,
                name: user.serverName,
              })}
            />
          )}
        </View>
        <TrustScoreBadge score={user.identityTrustScore ?? user.trustScore} />
      </Card>
    </Pressable>
  );
}
