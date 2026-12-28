/**
 * Donut chart showing plays by platform (matches web implementation)
 */
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAnimatedReaction } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Pie, PolarChart, usePolarPressState } from 'victory-native';
import { formatNumber, useTranslation } from '@tracearr/translations/mobile';
import { Text } from '@/components/ui/text';
import { haptics } from '../../lib/haptics';
import { colors } from '../../lib/theme';
import { ChartCard } from './ChartCard';

interface PlatformChartProps {
  data: { platform: string; count: number }[];
  height?: number;
  isLoading?: boolean;
}

export function PlatformChart({ data, height, isLoading }: PlatformChartProps) {
  const { t } = useTranslation(['common']);
  const { state } = usePolarPressState();
  const [pressed, setPressed] = useState(-1);

  // Sort by count and take top 5
  const sortedData = [...data]
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map((d, index) => ({
      label: d.platform.replace('Plex for ', '').replace('Jellyfin ', ''),
      value: d.count,
      color: colors.chart[index % colors.chart.length],
    }));

  // Shares are of every play, so the five shown can add up to less than 100%.
  const total = data.reduce((sum, d) => sum + d.count, 0);
  const share = (value: number) => `${Math.round((value / total) * 100)}%`;
  const slice = sortedData[pressed];

  const showSlice = (index: number) => {
    setPressed(index);
    if (index >= 0) haptics.selection();
  };

  useAnimatedReaction(
    () => state.matchedIndex.value,
    (current, previous) => {
      if (previous !== null && current !== previous) scheduleOnRN(showSlice, current);
    }
  );

  return (
    <ChartCard isLoading={isLoading} isEmpty={total === 0}>
      <View style={{ height: height ? height - 60 : 160 }}>
        <PolarChart
          data={sortedData}
          labelKey="label"
          valueKey="value"
          colorKey="color"
          chartPressState={state}
          chartPressConfig={{ tap: true }}
        >
          <Pie.Chart innerRadius="62%" circleSweepDegrees={360} startAngle={0}>
            {({ slice: drawn }) => (
              <Pie.Slice opacity={pressed === -1 || pressed === drawn.index ? 1 : 0.35} />
            )}
          </Pie.Chart>
        </PolarChart>
        <View
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
          className="items-center justify-center"
        >
          <Text className="text-base font-semibold" style={{ fontVariant: ['tabular-nums'] }}>
            {formatNumber(slice?.value ?? total)}
          </Text>
          <Text className="text-muted-foreground text-xs" numberOfLines={1}>
            {slice ? share(slice.value) : t('common:labels.plays')}
          </Text>
        </View>
      </View>

      {/* The pressed platform's name in full; the legend below cuts long ones */}
      <Text
        className="text-secondary-foreground mt-2 min-h-5 text-center text-sm font-medium"
        numberOfLines={1}
      >
        {slice?.label ?? ''}
      </Text>

      {/* Legend with percentages */}
      <View className="border-border mt-1 flex-row flex-wrap justify-center gap-4 border-t pt-2">
        {sortedData.map((item) => (
          <View key={item.label} className="flex-row items-center gap-1">
            <View className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
            <Text className="text-muted-foreground max-w-[60px] text-xs" numberOfLines={1}>
              {item.label}
            </Text>
            <Text className="text-secondary-foreground text-xs font-medium">
              {share(item.value)}
            </Text>
          </View>
        ))}
      </View>
    </ChartCard>
  );
}
