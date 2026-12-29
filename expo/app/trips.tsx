import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { checkLiveTrains, type CheckLiveTrainsOutput } from "@/lib/api.gen";
import { impact, tick } from "@/lib/haptics";
import { useLanguage } from "@/lib/languages";
import { readable } from "@/lib/layout";
import { useSession } from "@/lib/supabase-auth";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { speakReply, stopSpeaking } from "@/lib/voice";

const CHANGE_CHOICES = [10, 15, 20, 30];

// Status colours are the same three on every Raahi screen; anything newer than this build shows neutral.
const LOOKS: Record<string, { label: string; pill: string; text: string; dot: string }> = {
  green: { label: "Green", pill: "bg-emerald-400/15", text: "text-emerald-400", dot: "bg-emerald-400" },
  amber: { label: "Amber", pill: "bg-amber-400/15", text: "text-amber-400", dot: "bg-amber-400" },
  red: { label: "Red", pill: "bg-red-400/15", text: "text-red-400", dot: "bg-red-400" },
};
const NEUTRAL = { label: "Check", pill: "bg-secondary", text: "text-foreground", dot: "bg-muted-foreground" };

function StatusPill({ colour }: { colour: string | null }) {
  const look = (colour && LOOKS[colour]) || NEUTRAL;
  return (
    <View className={`flex-row items-center gap-stack self-start rounded-full px-3 py-[6px] ${look.pill}`}>
      <View className={`h-[10px] w-[10px] rounded-full ${look.dot}`} />
      <Text className={`text-[15px] font-bold ${look.text}`}>{look.label}</Text>
    </View>
  );
}

export default function TripsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const c = useThemeColors();
  const language = useLanguage();
  const { session } = useSession();

  const [speaking, setSpeaking] = useState(false);
  const [changeMinutes, setChangeMinutes] = useState(20);

  const [arriving, setArriving] = useState("");
  const [station, setStation] = useState("");
  const [departing, setDeparting] = useState("");
  const [checking, setChecking] = useState(false);
  const [live, setLive] = useState<CheckLiveTrainsOutput | null>(null);
  const [liveFailed, setLiveFailed] = useState(false);

  const signedIn = Boolean(session);

  useEffect(() => () => stopSpeaking(), []);

  const liveReady = /^[0-9A-Za-z]{4,6}$/.test(arriving.trim()) && /^[0-9A-Za-z]{4,6}$/.test(departing.trim()) && station.trim().length >= 2;

  const checkLive = async () => {
    if (!liveReady || checking) return;
    impact();
    stopSpeaking();
    setSpeaking(false);
    setChecking(true);
    setLiveFailed(false);
    setLive(null);
    try {
      const result = await checkLiveTrains({
        arrivingTrain: arriving.trim(),
        departingTrain: departing.trim(),
        station: station.trim(),
        changeMinutes,
        language: language.code,
      });
      setLive(result);
      // The result is read aloud as soon as it arrives.
      if (result.audioBase64) {
        setSpeaking(true);
        speakReply(result.audioBase64, result.audioMime, () => setSpeaking(false));
      }
    } catch {
      setLiveFailed(true);
    } finally {
      setChecking(false);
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
        contentContainerStyle={[readable, { paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 32 }]}
      >
        {!signedIn ? (
          <View className="gap-item pt-group">
            <Text className="text-[22px] leading-[30px] text-foreground">
              Sign in to check real trains.
            </Text>
            <Button onPress={() => router.push("/sign-in")}>Sign in</Button>
          </View>
        ) : (
          <>
            <View>
              <Text className="text-[22px] font-bold text-foreground">Check two real trains</Text>
              <Text className="pt-inline text-[13px] leading-[18px] text-muted-foreground">
                Live from RailCore, trains only. The result is read aloud in {language.english}.
              </Text>
              <View className="gap-item pt-item">
                <Input
                  value={arriving}
                  onChangeText={setArriving}
                  placeholder="Train you arrive on, e.g. 12637"
                  keyboardType="number-pad"
                  maxLength={6}
                  accessibilityLabel="Train you arrive on"
                />
                <Input
                  value={station}
                  onChangeText={setStation}
                  placeholder="Station where you change, e.g. TPJ"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={40}
                  accessibilityLabel="Station where you change"
                />
                <Input
                  value={departing}
                  onChangeText={setDeparting}
                  placeholder="Train you want to catch, e.g. 12635"
                  keyboardType="number-pad"
                  maxLength={6}
                  accessibilityLabel="Train you want to catch"
                  returnKeyType="go"
                  onSubmitEditing={() => void checkLive()}
                />
                <View>
                <Text className="pb-stack text-[13px] font-semibold text-muted-foreground">
                  Minutes you need to change
                </Text>
                <View className="flex-row gap-stack">
                  {CHANGE_CHOICES.map((minutes) => {
                    const selected = changeMinutes === minutes;
                    return (
                      <Pressable
                        key={minutes}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        accessibilityLabel={`${minutes} minutes`}
                        onPress={() => {
                          tick();
                          setChangeMinutes(minutes);
                        }}
                        className={
                          selected
                            ? "min-h-[44px] min-w-[56px] items-center justify-center rounded-full bg-primary active:opacity-80"
                            : "min-h-[44px] min-w-[56px] items-center justify-center rounded-full bg-secondary active:opacity-80"
                        }
                      >
                        <Text className={selected ? "font-bold text-primary-foreground" : "text-foreground"}>{minutes}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  disabled={!liveReady || checking}
                  onPress={() => void checkLive()}
                  className="min-h-[52px] flex-row items-center justify-center gap-stack rounded-control bg-primary px-4 active:opacity-80 disabled:opacity-50"
                >
                  {checking ? <ActivityIndicator color={c.primaryForeground} /> : null}
                  <Text className="text-[17px] font-semibold text-primary-foreground">
                    {checking ? "Checking live trains" : "Check live"}
                  </Text>
                </Pressable>
              </View>

              {checking ? (
                <View className="gap-item pt-inset">
                  <View className="h-[30px] w-[96px] rounded-full bg-muted" />
                  <View className="h-[22px] rounded-full bg-muted" />
                  <View className="h-[22px] w-4/5 rounded-full bg-muted" />
                </View>
              ) : liveFailed ? (
                <Text className="pt-inset text-[17px] text-foreground">
                  The live check couldn't run just now. Press Check live to try again.
                </Text>
              ) : live && !live.ok ? (
                <Text className="pt-inset text-[17px] leading-[24px] text-foreground">Couldn't check: {live.problem}.</Text>
              ) : live ? (
                <View className="gap-item pt-inset">
                  <View className="flex-row items-center justify-between">
                    <StatusPill colour={live.colour} />
                    {speaking ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Stop speaking"
                        onPress={() => {
                          stopSpeaking();
                          setSpeaking(false);
                        }}
                        className="min-h-[44px] min-w-[44px] items-center justify-center rounded-full active:bg-secondary"
                      >
                        <SymbolView {...symbolProps("stop")} size={20} tintColor={c.foreground} />
                      </Pressable>
                    ) : null}
                  </View>
                  <Text className="text-[22px] leading-[30px] text-foreground">{live.summary}</Text>
                  {live.spokenText && live.spokenText !== live.summary && language.code !== "en" ? (
                    <Text className="text-[17px] leading-[26px] text-muted-foreground">{live.spokenText}</Text>
                  ) : null}
                  {[live.arriving, live.departing].map((train, i) =>
                    train ? (
                      <View key={i === 0 ? "arriving" : "departing"}>
                        <Text className="text-[17px] text-foreground">{train.title}</Text>
                        <Text className="text-[13px] text-muted-foreground">{train.note}</Text>
                      </View>
                    ) : null,
                  )}
                  {live.arrivalLine ? <Text className="text-[15px] text-muted-foreground">{live.arrivalLine}</Text> : null}
                  {live.departureLine ? <Text className="text-[15px] text-muted-foreground">{live.departureLine}</Text> : null}
                  {!live.audioBase64 ? (
                    <Text className="text-[13px] text-muted-foreground">
                      A voice couldn't be made this time, so the result is written above.
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
