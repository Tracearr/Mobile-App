import { View } from 'react-native';
import { CheckCircle, XCircle, SkipForward } from 'lucide-react-native';
import { useTranslation } from '@tracearr/translations/mobile';
import { Text } from '@/components/ui/text';
import { useTranslate } from '@/components/automations/useTranslate';
import { actionLabel } from '@/lib/automations';
import { colors } from '@/lib/theme';
import type { ActionResult } from '@tracearr/shared';

interface ActionResultsListProps {
  results: ActionResult[];
}

/**
 * Display a list of action execution results from a V2 rule trigger.
 * Shows success/failure/skipped status for each action. The caller supplies the heading.
 */
export function ActionResultsList({ results }: ActionResultsListProps) {
  const { t } = useTranslation(['common', 'mobile']);
  const translate = useTranslate();
  if (results.length === 0) return null;

  const outcome = (result: ActionResult) =>
    result.skipped
      ? t('mobile:a11y.actionSkipped', { defaultValue: 'Skipped' })
      : result.success
        ? t('mobile:a11y.actionSucceeded', { defaultValue: 'Succeeded' })
        : t('mobile:a11y.actionFailed', { defaultValue: 'Failed' });

  return (
    <View className="gap-1.5">
      {results.map((result, index) => (
        <View
          key={index}
          accessible
          accessibilityLabel={[
            actionLabel(result.actionType, translate),
            outcome(result),
            result.skipped ? result.skipReason : result.success ? null : result.errorMessage,
          ]
            .filter(Boolean)
            .join(', ')}
          className="flex-row flex-wrap items-center gap-2"
        >
          {result.skipped ? (
            <SkipForward size={16} color={colors.icon.default} />
          ) : result.success ? (
            <CheckCircle size={16} color={colors.success} />
          ) : (
            <XCircle size={16} color={colors.danger} />
          )}
          <Text className="text-sm">{actionLabel(result.actionType, translate)}</Text>
          {result.skipped && result.skipReason && (
            <Text className="text-muted-foreground text-xs">({result.skipReason})</Text>
          )}
          {!result.success && !result.skipped && result.errorMessage && (
            <Text className="text-danger text-xs">({result.errorMessage})</Text>
          )}
        </View>
      ))}
    </View>
  );
}
