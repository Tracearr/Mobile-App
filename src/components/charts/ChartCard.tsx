import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { formatNumber, useTranslation } from '@tracearr/translations/mobile';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { ACCENT_COLOR } from '../../lib/theme';

interface ChartCardProps {
  height?: number;
  isLoading?: boolean;
  isEmpty: boolean;
  /** What a screen reader says for the drawing: its total and its high point. */
  summary?: string;
  className?: string;
  children: React.ReactNode;
}

export function ChartCard({
  height,
  isLoading,
  isEmpty,
  summary,
  className,
  children,
}: ChartCardProps) {
  const { t } = useTranslation(['common']);
  const showChart = !isLoading && !isEmpty;

  return (
    <Card
      padding="chart"
      className={cn(
        !showChart && 'items-center justify-center',
        !showChart && height === undefined && 'min-h-[150px]',
        className
      )}
      style={{ height }}
      accessible={showChart && !!summary}
      accessibilityLabel={showChart ? summary : undefined}
    >
      {isLoading ? (
        <ActivityIndicator color={ACCENT_COLOR} accessibilityLabel={t('common:states.loading')} />
      ) : isEmpty ? (
        <Text className="text-muted-foreground text-sm">{t('common:empty.noData')}</Text>
      ) : (
        children
      )}
    </Card>
  );
}

/** Reads a plays chart aloud, for example "10,001 plays. Highest 1,510, Saturday". */
export function usePlaysSummary(counts: number[], labelAt: (index: number) => string): string {
  const { t } = useTranslation(['common', 'mobile']);
  const peak = Math.max(0, ...counts);
  return t('mobile:a11y.playsSummary', {
    total: t('common:count.play', { count: counts.reduce((sum, count) => sum + count, 0) }),
    peak: formatNumber(peak),
    when: labelAt(counts.indexOf(peak)),
    defaultValue: '{{total}}. Highest {{peak}}, {{when}}',
  });
}

interface PlaysReadoutProps {
  active: { count: number; label: string } | null;
  color: string;
}

export function PlaysReadout({ active, color }: PlaysReadoutProps) {
  const { t } = useTranslation(['common']);

  return (
    <View className="mb-1 min-h-5 flex-row items-center justify-between px-1">
      {active ? (
        <>
          <Text className="text-sm font-semibold" style={{ color }}>
            {t('common:count.play', {
              count: active.count,
              defaultValue: '{{count}} plays',
              defaultValue_one: '{{count}} play',
              defaultValue_other: '{{count}} plays',
            })}
          </Text>
          <Text className="text-muted-foreground text-xs">{active.label}</Text>
        </>
      ) : null}
    </View>
  );
}
