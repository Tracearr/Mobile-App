/**
 * Toast notification component
 * Animated toast for showing brief feedback messages like "Reconnected"
 */
import React, { useEffect, useState, useCallback } from 'react';
import { Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, AlertCircle, Info } from 'lucide-react-native';
import { Text } from '@/components/ui/text';
import { useAnnouncement } from '@/hooks/useAnnouncement';
import { useFloatingBottom } from '@/hooks/useFloatingBottom';
import { colors, spacing } from '../lib/theme';

interface ToastProps {
  message: string;
  visible: boolean;
  onHide: () => void;
  duration?: number;
  type?: 'success' | 'error' | 'info';
}

export function Toast({ message, visible, onHide, duration = 2000, type = 'success' }: ToastProps) {
  const insets = useSafeAreaInsets();
  const bottom = useFloatingBottom();
  const [fadeAnim] = useState(() => new Animated.Value(0));
  useAnnouncement(visible ? message : null);

  const hideCallback = useCallback(() => {
    onHide();
  }, [onHide]);

  useEffect(() => {
    if (visible) {
      Animated.sequence([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.delay(duration),
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start(() => {
        hideCallback();
      });
    }
  }, [visible, fadeAnim, duration, hideCallback]);

  if (!visible) return null;

  const backgroundColor =
    type === 'success' ? colors.success : type === 'error' ? colors.error : colors.info;

  const IconComponent = type === 'success' ? Check : type === 'error' ? AlertCircle : Info;

  return (
    <Animated.View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        left: insets.left + spacing.md,
        right: insets.right + spacing.md,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderRadius: 6,
        zIndex: 1000,
        backgroundColor,
        opacity: fadeAnim,
        bottom,
      }}
    >
      <IconComponent size={16} color={colors.background.dark} />
      <Text className="text-background text-sm font-medium" style={{ flexShrink: 1 }}>
        {message}
      </Text>
    </Animated.View>
  );
}
