import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio";
import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  type TextInputInstance,
  View,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DisplayText } from "@/components/ui/DisplayText";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { ApiError, askAssistant, type AskAssistantInput } from "@/lib/api.gen";
import { impact, tick } from "@/lib/haptics";
import { useLanguage } from "@/lib/languages";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { tempo, useReduceMotion } from "@/lib/motion";
import { useSession } from "@/lib/supabase-auth";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { readRecording, speakReply, stopSpeaking } from "@/lib/voice";

type Phase = "idle" | "listening" | "thinking" | "speaking";
type Said = { audioBase64: string; audioMime: string } | { text: string };

interface Turn {
  id: string;
  heard: string | null;
  reply: string | null;
  audio: string | null;
  failed?: string;
}

const MAX_LISTEN_MS = 25_000;

const STARTERS = [
  "Where is train 12637 right now?",
  "Which trains go from Chennai to Madurai tomorrow?",
  "Can I change from 12637 to 12635 at Tiruchirappalli?",
];

const STATUS: Record<Phase, string> = {
  idle: "Tap and speak",
  listening: "Listening. Tap when you're done",
  thinking: "Working it out",
  speaking: "Tap to stop",
};

export default function AssistantScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const c = useThemeColors();
  const language = useLanguage();
  const { session } = useSession();
  const reduceMotion = useReduceMotion();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const [phase, setPhase] = useState<Phase>("idle");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");

  const list = useRef<FlatList<Turn>>(null);
  const input = useRef<TextInputInstance>(null);
  const listenTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSaid = useRef<Said | null>(null);
  const turnsRef = useRef(turns);
  turnsRef.current = turns;

  const pulse = useSharedValue(0);
  const press = useSharedValue(1);

  useEffect(() => {
    if (phase === "listening" && !reduceMotion) {
      pulse.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) }), -1, false);
    } else {
      cancelAnimation(pulse);
      pulse.value = withTiming(0, { duration: 160 });
    }
  }, [phase, pulse, reduceMotion]);

  useEffect(() => () => stopSpeaking(), []);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: pulse.value === 0 ? 0 : 0.45 * (1 - pulse.value),
    transform: [{ scale: 1 + pulse.value * 0.7 }],
  }));
  const micStyle = useAnimatedStyle(() => ({ transform: [{ scale: press.value }] }));

  const ask = useCallback(
    async (said: Said) => {
      if (!session) {
        router.push("/sign-in");
        return;
      }
      lastSaid.current = said;
      setNotice(null);
      const id = String(Date.now());
      const history: AskAssistantInput["history"] = turnsRef.current
        .filter((t) => t.heard && t.reply)
        .slice(-6)
        .flatMap((t) => [
          { role: "user" as const, text: t.heard!.slice(0, 2000) },
          { role: "assistant" as const, text: t.reply!.slice(0, 2000) },
        ]);
      setTurns((prev) => [
        ...prev.filter((t) => !t.failed),
        { id, heard: "text" in said ? said.text : null, reply: null, audio: null },
      ]);
      setPhase("thinking");
      try {
        const answer = await askAssistant({ language: language.code, history, ...said });
        setTurns((prev) =>
          prev.map((t) =>
            t.id === id ? { ...t, heard: answer.heard, reply: answer.reply, audio: answer.audioBase64 } : t,
          ),
        );
        if (answer.audioBase64) {
          setPhase("speaking");
          speakReply(answer.audioBase64, answer.audioMime, () => setPhase("idle"));
        } else {
          setPhase("idle");
          setNotice("I couldn't speak this answer aloud, so it's written above.");
        }
      } catch (error) {
        setPhase("idle");
        if (error instanceof ApiError && error.status === 401) {
          setTurns((prev) => prev.filter((t) => t.id !== id));
          router.push("/sign-in");
          return;
        }
        let failed = "I couldn't reach the assistant.";
        if (error instanceof BackendUnavailableError) failed = "The assistant can't be reached from here.";
        else if (error instanceof ApiError && error.status === 422) failed = "I didn't catch that.";
        else if (error instanceof ApiError && error.status === 413) failed = "That was too long to send.";
        setTurns((prev) => prev.map((t) => (t.id === id ? { ...t, failed } : t)));
      }
    },
    [language.code, router, session],
  );

  const stopListening = useCallback(async () => {
    if (listenTimer.current) clearTimeout(listenTimer.current);
    listenTimer.current = null;
    setPhase("thinking");
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      const uri = recorder.uri;
      if (!uri) throw new Error("no recording");
      const { base64, mime } = await readRecording(uri);
      if (base64.length < 1400) {
        setPhase("idle");
        setNotice("I didn't hear anything. Tap and speak again.");
        return;
      }
      await ask({ audioBase64: base64, audioMime: mime });
    } catch {
      setPhase("idle");
      setNotice("The recording didn't work. Try again, or type instead.");
    }
  }, [ask, recorder]);

  const startListening = useCallback(async () => {
    if (!session) {
      router.push("/sign-in");
      return;
    }
    stopSpeaking();
    setNotice(null);
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setNotice("The microphone is turned off for Raahi. Allow it in Settings, or type instead.");
        setTyping(true);
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      impact();
      setPhase("listening");
      listenTimer.current = setTimeout(() => void stopListening(), MAX_LISTEN_MS);
    } catch {
      setPhase("idle");
      setNotice("The microphone isn't available here. Type instead.");
      setTyping(true);
    }
  }, [recorder, router, session, stopListening]);

  const onMic = () => {
    if (phase === "idle") void startListening();
    else if (phase === "listening") void stopListening();
    else if (phase === "speaking") {
      stopSpeaking();
      setPhase("idle");
    }
  };

  const sendDraft = () => {
    const text = draft.trim();
    if (!text || phase === "thinking" || phase === "listening") return;
    stopSpeaking();
    setDraft("");
    void ask({ text: text.slice(0, 500) });
  };

  const hearAgain = (turn: Turn) => {
    if (!turn.audio || phase !== "idle") return;
    tick();
    setPhase("speaking");
    speakReply(turn.audio, "audio/wav", () => setPhase("idle"));
  };

  const busy = phase === "thinking";
  const lastId = turns[turns.length - 1]?.id;

  const header = (
    <View className="pb-group">
      <View className="flex-row items-center justify-between">
        <Text className="text-[15px] font-bold tracking-[3px] text-muted-foreground">RAAHI</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={session ? "Account" : "Sign in"}
          onPress={() => router.push(session ? "/account" : "/sign-in")}
          className="min-h-[44px] min-w-[44px] items-center justify-center rounded-full active:bg-secondary"
        >
          <SymbolView {...symbolProps("person.circle")} size={26} tintColor={c.foreground} />
        </Pressable>
      </View>
      <View className="pt-pause">
        <DisplayText size={52} weight="800" fit style={{ color: c.foreground, lineHeight: 76 }}>
          {language.greeting}
        </DisplayText>
      </View>
      <Text className="pt-stack text-[17px] leading-[24px] text-muted-foreground">
        Tell me your journey and where you change. I'll answer aloud in {language.english}.
      </Text>
      <Text className="pt-item text-[13px] leading-[18px] text-muted-foreground">
        I check live Indian Railways trains. I don't have bus timings or fares yet.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push("/trips")}
        className="mt-inset min-h-[52px] flex-row items-center gap-item rounded-control bg-secondary px-4 active:opacity-80"
      >
        <SymbolView {...symbolProps("tram")} size={20} tintColor={c.foreground} />
        <Text className="flex-1 text-[17px] font-semibold text-foreground">Check two real trains</Text>
        <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
      </Pressable>
    </View>
  );

  const starters = (
    <View>
      <Text className="pb-item text-[13px] font-semibold text-muted-foreground">Try saying</Text>
      {STARTERS.map((line, i) => (
        <Pressable
          key={line}
          accessibilityRole="button"
          onPress={() => void ask({ text: line })}
          className="min-h-[52px] justify-center active:opacity-70"
        >
          <Text className="py-item text-[17px] leading-[24px] text-foreground">{line}</Text>
          {i < STARTERS.length - 1 ? <View className="h-hairline bg-border" /> : null}
        </Pressable>
      ))}
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: c.background }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <FlatList
        ref={list}
        data={turns}
        keyExtractor={(t) => t.id}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => {
          if (turns.length) list.current?.scrollToEnd({ animated: true });
        }}
        contentContainerStyle={[readable, { paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 32 }]}
        ListHeaderComponent={header}
        ListEmptyComponent={starters}
        renderItem={({ item }) => (
          <View className="pb-group">
            {item.heard ? (
              <Text className="pb-stack text-[15px] leading-[22px] text-muted-foreground">{item.heard}</Text>
            ) : item.failed ? undefined : (
              <View className="mb-stack h-[14px] w-2/5 rounded-full bg-muted" />
            )}
            {item.failed ? (
              <View className="flex-row items-center gap-item">
                <Text className="flex-1 text-[17px] leading-[24px] text-foreground">{item.failed}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => lastSaid.current && void ask(lastSaid.current)}
                  className="min-h-[44px] justify-center rounded-control bg-primary/20 px-4 active:bg-primary/30"
                >
                  <Text className="font-semibold text-foreground">Try again</Text>
                </Pressable>
              </View>
            ) : item.reply ? (
              <View className="flex-row items-start gap-stack">
                <Text className="flex-1 text-[22px] leading-[32px] text-foreground">{item.reply}</Text>
                {item.audio && item.id === lastId && phase === "idle" ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Hear again"
                    onPress={() => hearAgain(item)}
                    className="min-h-[44px] min-w-[44px] items-center justify-center rounded-full active:bg-secondary"
                  >
                    <SymbolView {...symbolProps("speaker.wave.2")} size={22} tintColor={c.mutedForeground} />
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <View className="gap-stack">
                <View className="h-[20px] w-full rounded-full bg-muted" />
                <View className="h-[20px] w-4/5 rounded-full bg-muted" />
              </View>
            )}
          </View>
        )}
      />

      <View style={{ paddingBottom: insets.bottom + 12, backgroundColor: c.background }} className="px-margin pt-item">
        <View style={readable}>
          {notice ? (
            <Text className="pb-item text-center text-[15px] leading-[20px] text-foreground">{notice}</Text>
          ) : null}

          {typing ? (
            <View className="flex-row items-center gap-stack pb-inset">
              <Input
                ref={input}
                value={draft}
                onChangeText={setDraft}
                placeholder="Type your journey or question"
                returnKeyType="send"
                onSubmitEditing={sendDraft}
                maxLength={500}
                className="flex-1"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Send"
                disabled={!draft.trim() || busy}
                onPress={sendDraft}
                className="min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-primary active:opacity-80 disabled:opacity-40"
              >
                <SymbolView {...symbolProps("arrow.up")} size={22} tintColor={c.primaryForeground} />
              </Pressable>
            </View>
          ) : null}

          <View className="flex-row items-center justify-between">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Language: ${language.english}. Change`}
              onPress={() => router.push("/language")}
              className="min-h-[52px] w-[104px] flex-row items-center gap-inline rounded-full bg-secondary px-4 active:opacity-80"
            >
              <SymbolView {...symbolProps("globe")} size={18} tintColor={c.mutedForeground} />
              <Text numberOfLines={1} className="flex-1 text-[15px] font-semibold text-foreground">
                {language.own}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={STATUS[phase]}
              disabled={busy}
              onPress={onMic}
              onPressIn={() => {
                press.value = withSpring(0.94, { dampingRatio: 1, duration: tempo.press });
              }}
              onPressOut={() => {
                press.value = withSpring(1, { dampingRatio: 1, duration: tempo.press });
              }}
              className="h-[104px] w-[104px] items-center justify-center"
            >
              <Animated.View
                pointerEvents="none"
                style={[
                  { position: "absolute", width: 96, height: 96, borderRadius: 48, backgroundColor: c.primary },
                  ringStyle,
                ]}
              />
              <Animated.View
                style={[
                  {
                    width: 96,
                    height: 96,
                    borderRadius: 48,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: c.primary,
                    borderWidth: 1,
                    borderColor: c.border,
                  },
                  micStyle,
                ]}
              >
                {busy ? (
                  <ActivityIndicator color={c.primaryForeground} />
                ) : (
                  <SymbolView
                    {...symbolProps(phase === "idle" ? "mic" : "stop")}
                    size={phase === "idle" ? 40 : 32}
                    tintColor={c.primaryForeground}
                  />
                )}
              </Animated.View>
            </Pressable>

            <View className="w-[104px] items-end">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={typing ? "Hide keyboard" : "Type instead"}
                onPress={() => {
                  setTyping((on) => !on);
                  if (!typing) setTimeout(() => input.current?.focus(), 50);
                }}
                className={
                  typing
                    ? "min-h-[52px] min-w-[52px] items-center justify-center rounded-full bg-primary/25 active:opacity-80"
                    : "min-h-[52px] min-w-[52px] items-center justify-center rounded-full bg-secondary active:opacity-80"
                }
              >
                <SymbolView {...symbolProps("keyboard")} size={22} tintColor={c.foreground} />
              </Pressable>
            </View>
          </View>

          <Text className="pt-stack text-center text-[15px] text-muted-foreground">
            {session ? STATUS[phase] : "Sign in to start talking"}
          </Text>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
