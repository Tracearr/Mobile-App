/**
 * History filters component - compact filter bar with bottom sheet trigger
 * Mobile-optimized design with time range picker, search, and filter button
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Pressable } from 'react-native';
import { SlidersHorizontal } from 'lucide-react-native';
import { SearchField } from '@/components/ui/search-field';
import { Text } from '@/components/ui/text';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SQUARE_BUTTON_HIT_SLOP } from '@/components/users/UserListControls';
import { colors, layout } from '@/lib/theme';
import { haptics } from '@/lib/haptics';
import { useTranslation } from '@tracearr/translations/mobile';

// Web's TimeRangePicker presets, and the values /stats takes as `period`.
export type TimePeriod = 'week' | 'month' | 'year' | 'all';

interface HistoryFiltersProps {
  period: TimePeriod;
  onPeriodChange: (period: TimePeriod) => void;
  search: string;
  onSearchChange: (search: string) => void;
  activeFilterCount: number;
  onFilterPress: () => void;
}

export function TimeRangePicker({
  value,
  onChange,
}: {
  value: TimePeriod;
  onChange: (value: TimePeriod) => void;
}) {
  const { t } = useTranslation(['common']);

  return (
    <SegmentedControl
      accessibilityLabel={t('common:periods.timeRange', { defaultValue: 'Time range' })}
      value={value}
      onChange={(next) => {
        if (next === value) return;
        haptics.selection();
        onChange(next);
      }}
      options={[
        {
          value: 'week',
          label: t('common:periods.short7Days', { defaultValue: '7d' }),
          accessibilityLabel: t('common:periods.last7Days'),
        },
        {
          value: 'month',
          label: t('common:periods.short30Days', { defaultValue: '30d' }),
          accessibilityLabel: t('common:periods.last30Days'),
        },
        {
          value: 'year',
          label: t('common:periods.shortYear', { defaultValue: '1y' }),
          accessibilityLabel: t('common:periods.lastYear'),
        },
        {
          value: 'all',
          label: t('common:periods.shortAll', { defaultValue: 'All' }),
          accessibilityLabel: t('common:time.allTime'),
        },
      ]}
    />
  );
}

export function HistoryFilters({
  period,
  onPeriodChange,
  search,
  onSearchChange,
  activeFilterCount,
  onFilterPress,
}: HistoryFiltersProps) {
  const { t } = useTranslation(['common', 'mobile']);
  const [localSearch, setLocalSearch] = useState(search);

  // Sync with external search value
  const [prevSearch, setPrevSearch] = useState(search);
  if (search !== prevSearch) {
    setPrevSearch(search);
    setLocalSearch(search);
  }

  // Debounced search
  useEffect(() => {
    const timeout = setTimeout(() => {
      if (localSearch !== search) {
        onSearchChange(localSearch);
      }
    }, 300);
    return () => clearTimeout(timeout);
  }, [localSearch, search, onSearchChange]);

  const handleClearSearch = useCallback(() => {
    setLocalSearch('');
    onSearchChange('');
  }, [onSearchChange]);

  return (
    <View
      className="mb-4 gap-2"
      style={{ width: '100%', maxWidth: layout.secondaryMaxWidth, alignSelf: 'flex-start' }}
    >
      <TimeRangePicker value={period} onChange={onPeriodChange} />

      <View className="flex-row gap-2">
        <SearchField
          value={localSearch}
          onChange={setLocalSearch}
          onClear={handleClearSearch}
          placeholder={t('common:search.searchTitles')}
        />

        <Pressable
          onPress={onFilterPress}
          accessibilityRole="button"
          accessibilityLabel={
            activeFilterCount > 0
              ? t('mobile:a11y.filtersActive', {
                  count: activeFilterCount,
                  defaultValue: 'Filters, {{count}} active',
                })
              : t('common:labels.filters')
          }
          hitSlop={SQUARE_BUTTON_HIT_SLOP}
          className="border-border bg-card h-11 w-11 items-center justify-center rounded-lg border"
        >
          <SlidersHorizontal size={18} color={colors.text.primary.dark} />
          {activeFilterCount > 0 && (
            <View className="bg-primary absolute top-1 right-1 min-w-4 items-center justify-center rounded-full px-1">
              <Text className="text-primary-foreground text-[10px] font-bold">
                {activeFilterCount}
              </Text>
            </View>
          )}
        </Pressable>
      </View>
    </View>
  );
}
