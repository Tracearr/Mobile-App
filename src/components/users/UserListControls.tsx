import { View, Pressable } from 'react-native';
import { ArrowDownWideNarrow, ArrowUpNarrowWide } from 'lucide-react-native';
import type { UserSortField } from '@tracearr/shared';
import { useTranslation } from '@tracearr/translations/mobile';
import { SearchField } from '@/components/ui/search-field';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { colors, layout } from '@/lib/theme';
import { haptics } from '@/lib/haptics';

interface UserListControlsProps {
  search: string;
  onSearchChange: (search: string) => void;
  orderBy: UserSortField;
  orderDir: 'asc' | 'desc';
  onOrderByChange: (orderBy: UserSortField) => void;
  onToggleOrderDir: () => void;
}

// h-11 is 38.5 dp (see button.tsx on rem); 6 dp holds 48 dp at every dpi from
// 240 to 640 and stays inside the 7 dp gap to the search field.
export const SQUARE_BUTTON_HIT_SLOP = 6;

/** Same rows and sizes as HistoryFilters: a segmented control, then search beside one button. */
export function UserListControls({
  search,
  onSearchChange,
  orderBy,
  orderDir,
  onOrderByChange,
  onToggleOrderDir,
}: UserListControlsProps) {
  const { t } = useTranslation(['common', 'mobile']);
  const DirectionIcon = orderDir === 'asc' ? ArrowUpNarrowWide : ArrowDownWideNarrow;

  return (
    <View
      className="mb-4 gap-2"
      style={{ width: '100%', maxWidth: layout.secondaryMaxWidth, alignSelf: 'flex-start' }}
    >
      <SegmentedControl
        accessibilityLabel={t('common:actions.sort')}
        value={orderBy}
        onChange={(next) => {
          if (next === orderBy) return;
          haptics.selection();
          onOrderByChange(next);
        }}
        options={[
          { value: 'username', label: t('common:labels.name') },
          {
            value: 'trustScore',
            label: t('mobile:users.sortTrust', { defaultValue: 'Trust' }),
            accessibilityLabel: t('common:labels.trustScore'),
          },
          { value: 'joinedAt', label: t('common:labels.joined') },
          {
            value: 'lastActivityAt',
            label: t('mobile:users.sortActive', { defaultValue: 'Active' }),
            accessibilityLabel: t('common:labels.lastActivity'),
          },
        ]}
      />

      <View className="flex-row gap-2">
        <SearchField
          value={search}
          onChange={onSearchChange}
          onClear={() => onSearchChange('')}
          placeholder={t('common:search.searchUsers')}
        />

        <Pressable
          onPress={() => {
            haptics.selection();
            onToggleOrderDir();
          }}
          accessibilityRole="button"
          accessibilityLabel={
            orderDir === 'asc'
              ? t('mobile:a11y.sortAscending', { defaultValue: 'Sorted ascending, tap to reverse' })
              : t('mobile:a11y.sortDescending', {
                  defaultValue: 'Sorted descending, tap to reverse',
                })
          }
          hitSlop={SQUARE_BUTTON_HIT_SLOP}
          className="border-border bg-card h-11 w-11 items-center justify-center rounded-lg border"
        >
          <DirectionIcon size={18} color={colors.text.primary.dark} />
        </Pressable>
      </View>
    </View>
  );
}
