import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { signIn, signUp, useSession } from "@/lib/supabase-auth";
import { useThemeColors } from "@/lib/theme";

type Mode = "in" | "up";

function explain(error: unknown, mode: Mode): string {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  if (message.includes("invalid login")) return "That email and password don't match an account.";
  if (message.includes("not confirmed")) return "Open the link we emailed you first, then sign in.";
  if (message.includes("already registered")) return "There's already an account with this email. Sign in instead.";
  if (message.includes("password")) return "Choose a longer, less common password.";
  if (message.includes("email")) return "That email address doesn't look right.";
  return mode === "in" ? "Couldn't sign you in. Check your connection and try again." : "Couldn't create the account. Try again.";
}

export default function SignInScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const { session } = useSession();
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (session && router.canGoBack()) router.back();
  }, [router, session]);

  const submit = async () => {
    const address = email.trim().toLowerCase();
    if (!address.includes("@")) return setProblem("Enter your email address.");
    if (password.length < 8) return setProblem("Use a password of at least 8 characters.");
    setBusy(true);
    setProblem(null);
    try {
      if (mode === "in") await signIn(address, password);
      else {
        await signUp(address, password);
        setSent(true);
        setMode("in");
      }
    } catch (error) {
      setProblem(explain(error, mode));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: c.background }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { padding: 20, paddingBottom: insets.bottom + 20 }]}
      >
        <Text className="text-[22px] leading-[30px] font-bold text-foreground">
          {mode === "in" ? "Sign in to talk to Raahi" : "Create your account"}
        </Text>
        <Text className="pt-stack text-[15px] leading-[22px] text-muted-foreground">
          An account keeps the assistant yours alone.
        </Text>

        {sent ? (
          <Text className="pt-inset text-[15px] leading-[22px] text-foreground">
            We emailed you a link. Open it to confirm your address, then sign in here.
          </Text>
        ) : null}

        <View className="gap-item pt-group">
          <Input
            value={email}
            onChangeText={setEmail}
            placeholder="Email"
            keyboardType="email-address"
            textContentType="emailAddress"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Email"
          />
          <Input
            value={password}
            onChangeText={setPassword}
            placeholder="Password"
            secureTextEntry
            textContentType={mode === "in" ? "password" : "newPassword"}
            autoComplete={mode === "in" ? "current-password" : "new-password"}
            accessibilityLabel="Password"
            returnKeyType="go"
            onSubmitEditing={() => void submit()}
          />
          {problem ? <Text className="text-[15px] leading-[20px] text-destructive">{problem}</Text> : null}
          <Button disabled={busy} onPress={() => void submit()} className="min-h-[52px] disabled:opacity-60">
            {busy ? "One moment" : mode === "in" ? "Sign in" : "Create account"}
          </Button>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setMode(mode === "in" ? "up" : "in");
            setProblem(null);
          }}
          className="mt-inset min-h-[44px] items-center justify-center active:opacity-70"
        >
          <Text className="text-[15px] font-semibold text-foreground">
            {mode === "in" ? "New here? Create an account" : "Have an account? Sign in"}
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
