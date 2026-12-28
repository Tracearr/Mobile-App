import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing } from '@/lib/theme';
import { useResponsive } from './useResponsive';

const TAB_BAR = Platform.OS === 'android' ? 80 : 56;

/** Bottom offset that keeps a floating message clear of the tab bar and the header buttons. */
export function useFloatingBottom(): number {
  const insets = useSafeAreaInsets();
  const { isTablet } = useResponsive();
  // iPhone Duo moves the tab bar to a rail on the right and iPad moves it to the top.
  const tabBarElsewhere = Platform.OS === 'ios' && (isTablet || insets.right > insets.left);
  return insets.bottom + spacing.sm + (tabBarElsewhere ? 0 : TAB_BAR);
}
