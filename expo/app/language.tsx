import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/Text";
import { tick } from "@/lib/haptics";
import { LANGUAGES, setLanguage, useLanguage } from "@/lib/languages";
import { readable } from "@/lib/layout";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

export default function LanguageScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const current = useLanguage();

  return (
    <FlatList
      data={LANGUAGES}
      keyExtractor={(l) => l.code}
      style={{ backgroundColor: c.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { paddingHorizontal: 20, paddingBottom: insets.bottom + 20 }]}
      ItemSeparatorComponent={() => <View className="h-hairline bg-border" />}
      renderItem={({ item }) => {
        const selected = item.code === current.code;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={item.english}
            onPress={() => {
              tick();
              setLanguage(item.code);
              router.back();
            }}
            className="min-h-[64px] flex-row items-center gap-item py-stack active:opacity-70"
          >
            <View className="flex-1">
              <Text className={selected ? "text-[22px] leading-[34px] font-bold text-foreground" : "text-[22px] leading-[34px] text-foreground"}>
                {item.own}
              </Text>
              <Text className="text-[13px] text-muted-foreground">{item.english}</Text>
            </View>
            {selected ? <SymbolView {...symbolProps("checkmark")} size={22} tintColor={c.primary} /> : null}
          </Pressable>
        );
      }}
    />
  );
}
