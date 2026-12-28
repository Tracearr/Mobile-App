import { Pressable, TextInput, View } from 'react-native';
import { Search, X } from 'lucide-react-native';
import { useTranslation } from '@tracearr/translations/mobile';
import { colors } from '@/lib/theme';

interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  onClear: () => void;
  placeholder: string;
}

export function SearchField({ value, onChange, onClear, placeholder }: SearchFieldProps) {
  const { t } = useTranslation(['common']);

  return (
    <View className="border-border bg-card min-h-11 flex-1 flex-row items-center rounded-lg border px-2.5">
      <View className="mr-2">
        <Search size={16} color={colors.text.muted.dark} />
      </View>
      <TextInput
        className="text-foreground flex-1 self-stretch py-0 text-sm"
        maxFontSizeMultiplier={1.6}
        placeholder={placeholder}
        placeholderTextColor={colors.text.muted.dark}
        accessibilityLabel={t('common:actions.search')}
        value={value}
        onChangeText={onChange}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />
      {value.length > 0 && (
        <Pressable
          onPress={onClear}
          accessibilityRole="button"
          accessibilityLabel={t('common:filters.clearSearch')}
          hitSlop={11}
          className="p-1"
        >
          <X size={14} color={colors.text.muted.dark} />
        </Pressable>
      )}
    </View>
  );
}
