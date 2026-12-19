import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/Text";
import { deleteAccount } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { signOut, useSession } from "@/lib/supabase-auth";
import { useThemeColors } from "@/lib/theme";

export default function AccountScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const { session } = useSession();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const leave = async () => {
    await signOut();
    if (router.canGoBack()) router.back();
  };

  const remove = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await deleteAccount();
      await leave();
    } catch {
      setProblem("Your account couldn't be deleted just now. Try again.");
      setBusy(false);
    }
  };

  return (
    <ScrollView
      style={{ backgroundColor: c.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { padding: 20, paddingBottom: insets.bottom + 20 }]}
    >
      <Text className="text-[13px] text-muted-foreground">Signed in as</Text>
      <Text className="pt-inline text-[22px] leading-[30px] font-bold text-foreground">
        {session?.user.email ?? "Not signed in"}
      </Text>

      <View className="pt-group">
        <Action label="Sign out" onPress={() => void leave()} />
      </View>

      <View className="pt-pause">
        <Text className="text-[17px] font-semibold text-foreground">Your privacy</Text>
        <Text className="pt-stack text-[15px] leading-[22px] text-muted-foreground">
          Raahi keeps your email address so you can sign in. What you say or type is sent to our assistant service to be
          understood and answered. Raahi does not save your recordings or conversations; they are gone when you close
          the app.
        </Text>
      </View>

      <View className="pt-pause">
        <Text className="text-[17px] font-semibold text-foreground">Delete account</Text>
        <Text className="pt-stack text-[15px] leading-[22px] text-muted-foreground">
          This removes your account and sign-in for good. It can't be undone.
        </Text>
        {problem ? <Text className="pt-stack text-[15px] text-destructive">{problem}</Text> : null}
        {confirming ? (
          <View className="gap-item pt-inset">
            <Action label="Keep account" onPress={() => setConfirming(false)} />
            <Action label={busy ? "Deleting" : "Delete for good"} destructive disabled={busy} onPress={() => void remove()} />
          </View>
        ) : (
          <View className="pt-inset">
            <Action label="Delete my account" onPress={() => setConfirming(true)} />
          </View>
        )}
      </View>
    </ScrollView>
  );
}

function Action({
  label,
  onPress,
  destructive = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  destructive?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      className={
        destructive
          ? "min-h-[52px] items-center justify-center rounded-control bg-destructive px-4 active:opacity-80 disabled:opacity-60"
          : "min-h-[52px] items-center justify-center rounded-control bg-secondary px-4 active:opacity-80"
      }
    >
      <Text className={destructive ? "font-semibold text-destructive-foreground" : "font-semibold text-foreground"}>
        {label}
      </Text>
    </Pressable>
  );
}
