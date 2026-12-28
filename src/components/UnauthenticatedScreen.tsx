/**
 * Unauthenticated screen component
 * Full-screen replacement when token is revoked or invalid
 * Provides QR scan and manual entry options for re-pairing
 */
import React from 'react';
import { View, Pressable } from 'react-native';
import { Text } from '@/components/ui/text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Unlink } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { ErrorCodes } from '@tracearr/shared';
import { useAuthStateStore } from '../lib/authStateStore';
import { colors } from '../lib/theme';
import { instanceHost } from '../lib/utils';
import { useTranslation } from '@tracearr/translations/mobile';

export function UnauthenticatedScreen() {
  const { t } = useTranslation(['mobile']);
  const router = useRouter();
  const cachedServerUrl = useAuthStateStore((s) => s._cachedServerUrl);
  const revokedReason = useAuthStateStore((s) => s.revokedReason);
  const unpairServer = useAuthStateStore((s) => s.unpairServer);

  // Unpairing drops the revoked server; dismissAll drops its tab tree, so the
  // next pairing starts on fresh tabs instead of popping to the old screens.
  const handleScanQR = async () => {
    await unpairServer();
    router.dismissAll();
    router.replace('/(auth)/pair');
  };

  const handleManualEntry = async () => {
    await unpairServer();
    router.dismissAll();
    router.replace({
      pathname: '/(auth)/pair',
      params: { prefillUrl: cachedServerUrl ?? '' },
    });
  };

  const serverDisplay = cachedServerUrl ? instanceHost(cachedServerUrl) : 'your server';
  const reasonKey =
    revokedReason === ErrorCodes.DEVICE_REVOKED
      ? 'deviceRemoved'
      : revokedReason === ErrorCodes.TOKEN_EXPIRED
        ? 'expired'
        : 'accessRevoked';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background.dark }}>
      <View className="flex-1 items-center justify-center px-8">
        <View className="bg-card border-border mb-6 h-24 w-24 items-center justify-center rounded-full border">
          <Unlink size={48} color={colors.text.muted.dark} />
        </View>

        <Text className="text-foreground mb-4 text-2xl font-semibold">
          {t('mobile:unauthenticated.connectionLost')}
        </Text>

        <Text className="text-secondary-foreground mb-8 text-center text-base leading-6">
          {t(`mobile:unauthenticated.${reasonKey}`, { serverName: serverDisplay })}
        </Text>

        <Pressable
          accessibilityRole="button"
          className="bg-primary mb-4 w-full items-center rounded-md px-8 py-4 active:opacity-70"
          onPress={() => void handleScanQR()}
        >
          <Text className="text-primary-foreground text-base font-semibold">
            {t('mobile:unauthenticated.scanQrCode')}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          className="py-4 active:opacity-70"
          onPress={() => void handleManualEntry()}
        >
          <Text className="text-muted-foreground text-base">{t('mobile:pair.enterManually')}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
