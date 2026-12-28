import { Platform, useWindowDimensions } from 'react-native';
import { useMemo } from 'react';
import { breakpoints, heightBreakpoints, spacing } from '@/lib/theme';
import { isSplitWidth } from '@/lib/splitLayout';

// Narrower than this, a Now Playing card's icons leave no room for its title.
const MIN_CARD_WIDTH = 400;

export function cardColumns(width: number) {
  return Math.min(3, Math.max(1, Math.floor(width / MIN_CARD_WIDTH)));
}

// Past this text size, columns that sit side by side no longer hold their words.
const LARGE_TEXT = 1.3;

export function useResponsive() {
  const { width, height, fontScale } = useWindowDimensions();

  return useMemo(() => {
    const isMedium = width >= breakpoints.medium;
    const isExpanded = width >= breakpoints.expanded;
    const isExtraLarge = width >= breakpoints.extraLarge;

    return {
      isTablet: isMedium,
      isSplit: isSplitWidth(width, Platform.OS),
      isCompactHeight: height < heightBreakpoints.medium,
      isLargeText: fontScale > LARGE_TEXT,
      horizontalPadding: isExpanded ? spacing.xl : isMedium ? spacing.lg : spacing.md,
      select: <T>(options: { compact: T; medium?: T; expanded?: T; extraLarge?: T }): T => {
        if (isExtraLarge && options.extraLarge !== undefined) return options.extraLarge;
        if (isExpanded && options.expanded !== undefined) return options.expanded;
        if (isMedium && options.medium !== undefined) return options.medium;
        return options.compact;
      },
    };
  }, [width, height, fontScale]);
}
