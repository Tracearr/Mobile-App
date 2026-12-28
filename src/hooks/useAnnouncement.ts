import { useEffect } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/**
 * Speaks a message to VoiceOver when it appears. React Native has no live regions on
 * iOS; on Android the view showing the message sets accessibilityLiveRegion instead.
 */
export function useAnnouncement(message: string | null | undefined) {
  useEffect(() => {
    if (message && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
}
