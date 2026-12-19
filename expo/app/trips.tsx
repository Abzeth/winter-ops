import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import {
  checkLiveTrains,
  getTripBoard,
  speakTripAlert,
  watchTrip,
  type CheckLiveTrainsOutput,
  type GetTripBoardOutput,
  type WatchTripOutput,
} from "@/lib/api.gen";
import { impact, tick } from "@/lib/haptics";
import { useLanguage } from "@/lib/languages";
import { readable } from "@/lib/layout";
import { useSession } from "@/lib/supabase-auth";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { speakReply, stopSpeaking } from "@/lib/voice";

type DemoTrip = GetTripBoardOutput["trips"][number];

interface Sim {
  tripId: string;
  delayMinutes: number;
  cancelled: boolean;
  changeMinutes: number;
}

const CHANGE_CHOICES = [10, 15, 20, 30];
const DELAY_STEP = 25;
const MAX_DELAY = 600;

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

function modeSymbol(mode: string) {
  return mode === "bus" ? "bus" : mode === "cab" ? "car" : "tram";
}

export default function TripsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const c = useThemeColors();
  const language = useLanguage();
  const { session } = useSession();

  const [board, setBoard] = useState<GetTripBoardOutput | null>(null);
  const [boardFailed, setBoardFailed] = useState(false);
  const [sim, setSim] = useState<Sim | null>(null);
  const [watched, setWatched] = useState<WatchTripOutput | null>(null);
  const [watchFailed, setWatchFailed] = useState(false);
  const [speaking, setSpeaking] = useState<"alert" | "live" | null>(null);
  const [making, setMaking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [arriving, setArriving] = useState("");
  const [station, setStation] = useState("");
  const [departing, setDeparting] = useState("");
  const [checking, setChecking] = useState(false);
  const [live, setLive] = useState<CheckLiveTrainsOutput | null>(null);
  const [liveFailed, setLiveFailed] = useState(false);

  const request = useRef(0);
  const fromAccount = useRef(false);
  const signedIn = Boolean(session);

  useEffect(() => () => stopSpeaking(), []);

  const loadBoard = useCallback(async () => {
    setBoardFailed(false);
    try {
      const next = await getTripBoard();
      setBoard(next);
      if (next.saved && next.trips.some((t) => t.id === next.saved?.tripId)) {
        const saved = next.saved;
        setSim((current) => {
          if (current) return current;
          fromAccount.current = true;
          return { ...saved };
        });
      }
    } catch {
      setBoardFailed(true);
    }
  }, []);

  useEffect(() => {
    if (signedIn) void loadBoard();
  }, [signedIn, loadBoard]);

  const watch = useCallback(
    async (next: Sim) => {
      const id = ++request.current;
      setWatchFailed(false);
      try {
        // The trip just loaded from the account is shown without saving it again.
        const save = !fromAccount.current;
        fromAccount.current = false;
        const result = await watchTrip({ ...next, language: language.code, save });
        if (id === request.current) setWatched(result);
      } catch {
        if (id === request.current) setWatchFailed(true);
      }
    },
    [language.code],
  );

  useEffect(() => {
    if (sim) void watch(sim);
  }, [sim, watch]);

  const change = (patch: Partial<Sim>) => {
    tick();
    stopSpeaking();
    setSpeaking(null);
    setNotice(null);
    setSim((current) => (current ? { ...current, ...patch } : current));
  };

  const pick = (trip: DemoTrip) => {
    tick();
    stopSpeaking();
    setSpeaking(null);
    setNotice(null);
    setWatched(null);
    setSim({ tripId: trip.id, delayMinutes: 0, cancelled: false, changeMinutes: sim?.changeMinutes ?? 20 });
  };

  const hearAlert = async () => {
    if (!sim || making) return;
    if (speaking === "alert") {
      stopSpeaking();
      setSpeaking(null);
      return;
    }
    setMaking(true);
    setNotice(null);
    try {
      const spoken = await speakTripAlert({ ...sim, language: language.code });
      if (spoken.audioBase64) {
        setSpeaking("alert");
        speakReply(spoken.audioBase64, spoken.audioMime, () => setSpeaking(null));
      } else {
        setNotice("A voice couldn't be made for this language. The alert is written above.");
      }
    } catch {
      setNotice("The spoken alert couldn't be made. Try again.");
    } finally {
      setMaking(false);
    }
  };

  const liveReady = /^[0-9A-Za-z]{4,6}$/.test(arriving.trim()) && /^[0-9A-Za-z]{4,6}$/.test(departing.trim()) && station.trim().length >= 2;

  const checkLive = async () => {
    if (!liveReady || checking) return;
    impact();
    stopSpeaking();
    setSpeaking(null);
    setChecking(true);
    setLiveFailed(false);
    setLive(null);
    try {
      const result = await checkLiveTrains({
        arrivingTrain: arriving.trim(),
        departingTrain: departing.trim(),
        station: station.trim(),
        changeMinutes: sim?.changeMinutes ?? 20,
        language: language.code,
      });
      setLive(result);
      // The result is read aloud as soon as it arrives.
      if (result.audioBase64) {
        setSpeaking("live");
        speakReply(result.audioBase64, result.audioMime, () => setSpeaking(null));
      }
    } catch {
      setLiveFailed(true);
    } finally {
      setChecking(false);
    }
  };

  const changeMinutes = sim?.changeMinutes ?? 20;
  const stale = watched && sim && watched.tripId !== sim.tripId;
  const shown = stale ? null : watched;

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
              Sign in to watch a trip and check real trains.
            </Text>
            <Button onPress={() => router.push("/sign-in")}>Sign in</Button>
          </View>
        ) : (
          <>
            <Text className="text-[22px] font-bold text-foreground">Watch a trip</Text>
            <Text className="pt-inline text-[13px] leading-[18px] text-amber-400">
              Demo trips. Their times, prices and delays are made up.
            </Text>

            <View className="pt-item">
              {board ? (
                board.trips.map((trip, i) => {
                  const selected = sim?.tripId === trip.id;
                  return (
                    <View key={trip.id}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => pick(trip)}
                        className="min-h-[64px] flex-row items-center gap-item py-stack active:opacity-70"
                      >
                        <View className="flex-1">
                          <Text className={selected ? "text-[17px] font-bold text-foreground" : "text-[17px] text-foreground"}>
                            {trip.from} to {trip.to}
                          </Text>
                          <Text className="text-[13px] text-muted-foreground">
                            Change at {trip.via}, leaves {trip.leaves}
                          </Text>
                        </View>
                        {selected ? <SymbolView {...symbolProps("checkmark")} size={20} tintColor={c.primary} /> : null}
                      </Pressable>
                      {i < board.trips.length - 1 ? <View className="h-hairline bg-border" /> : null}
                    </View>
                  );
                })
              ) : boardFailed ? (
                <View className="flex-row items-center gap-item">
                  <Text className="flex-1 text-[17px] text-foreground">The trips couldn't be loaded.</Text>
                  <Button variant="tinted" onPress={() => void loadBoard()}>
                    Try again
                  </Button>
                </View>
              ) : (
                <View className="gap-item py-stack">
                  <View className="h-[40px] rounded-control bg-muted" />
                  <View className="h-[40px] rounded-control bg-muted" />
                  <View className="h-[40px] rounded-control bg-muted" />
                </View>
              )}
            </View>

            {sim ? (
              <View className="pt-group">
                {shown ? (
                  <View className="gap-item">
                    <StatusPill colour={shown.colour} />
                    <Text className="text-[22px] leading-[30px] text-foreground">{shown.summary}</Text>
                    <View className="gap-inline">
                      <Text className="text-[15px] leading-[22px] text-muted-foreground">
                        {shown.leg1.name}: leaves {shown.from} {shown.leg1.departs},{" "}
                        {shown.leg1.cancelled
                          ? "cancelled"
                          : `reaches ${shown.via} ${shown.leg1.expectedArrival}${
                              shown.leg1.delayMinutes > 0 ? ` (booked ${shown.leg1.bookedArrival})` : ""
                            }`}
                      </Text>
                      <Text className="text-[15px] leading-[22px] text-muted-foreground">
                        {shown.leg2.name}: leaves {shown.via} {shown.leg2.departs}, reaches {shown.to} {shown.leg2.arrives}
                      </Text>
                    </View>
                    <Text className="text-[13px] text-muted-foreground">
                      {shown.saved
                        ? shown.newAlert
                          ? "Saved to your account. New alert for this change."
                          : "Saved to your account."
                        : "This trip couldn't be saved to your account just now."}
                    </Text>
                  </View>
                ) : watchFailed ? (
                  <View className="flex-row items-center gap-item">
                    <Text className="flex-1 text-[17px] text-foreground">The trip status couldn't be worked out.</Text>
                    <Button variant="tinted" onPress={() => void watch(sim)}>
                      Try again
                    </Button>
                  </View>
                ) : (
                  <View className="gap-item">
                    <View className="h-[30px] w-[96px] rounded-full bg-muted" />
                    <View className="h-[22px] rounded-full bg-muted" />
                    <View className="h-[22px] w-4/5 rounded-full bg-muted" />
                  </View>
                )}

                <View className="pt-inset">
                  <Pressable
                    accessibilityRole="button"
                    disabled={making || !shown}
                    onPress={() => void hearAlert()}
                    className="min-h-[52px] flex-row items-center justify-center gap-stack rounded-control bg-primary px-4 active:opacity-80 disabled:opacity-50"
                  >
                    {making ? (
                      <ActivityIndicator color={c.primaryForeground} />
                    ) : (
                      <SymbolView
                        {...symbolProps(speaking === "alert" ? "stop" : "speaker.wave.2")}
                        size={20}
                        tintColor={c.primaryForeground}
                      />
                    )}
                    <Text className="text-[17px] font-semibold text-primary-foreground">
                      {making ? "Making the alert" : speaking === "alert" ? "Stop" : `Hear this in ${language.english}`}
                    </Text>
                  </Pressable>
                  {notice ? <Text className="pt-stack text-[15px] text-foreground">{notice}</Text> : null}
                </View>

                {shown && shown.backups.length > 0 ? (
                  <View className="pt-group">
                    <Text className="pb-stack text-[13px] font-semibold text-muted-foreground">Backups, best first</Text>
                    {shown.backups.map((b, i) => (
                      <View key={b.id}>
                        <View className="min-h-[64px] flex-row items-center gap-item py-stack">
                          <SymbolView {...symbolProps(modeSymbol(b.mode))} size={22} tintColor={c.mutedForeground} />
                          <View className="flex-1">
                            <Text className="text-[17px] text-foreground">{b.name}</Text>
                            <Text className="text-[13px] leading-[18px] text-muted-foreground">
                              {b.from} {b.departs} to {b.to} {b.arrives}
                              {b.keepsConnection === true
                                ? ", keeps your onward leg"
                                : b.keepsConnection === false
                                  ? ", misses your onward leg"
                                  : ""}
                            </Text>
                          </View>
                          <Text className="text-[17px] font-semibold text-foreground">₹{b.priceRupees}</Text>
                        </View>
                        {i < shown.backups.length - 1 ? <View className="h-hairline bg-border" /> : null}
                      </View>
                    ))}
                  </View>
                ) : null}

                <View className="pt-group">
                  <Text className="pb-stack text-[13px] font-semibold text-muted-foreground">
                    Demo simulator: pretend leg 1 goes wrong
                  </Text>
                  <View className="flex-row flex-wrap gap-stack">
                    <Button className="disabled:opacity-40"
                      variant="tinted"
                      disabled={sim.cancelled || sim.delayMinutes >= MAX_DELAY}
                      onPress={() => change({ delayMinutes: Math.min(MAX_DELAY, sim.delayMinutes + DELAY_STEP) })}
                    >
                      Delay 25 min
                    </Button>
                    <Button className="disabled:opacity-40" variant="tinted" disabled={sim.cancelled} onPress={() => change({ cancelled: true })}>
                      Cancel leg 1
                    </Button>
                    <Button className="disabled:opacity-40"
                      variant="ghost"
                      disabled={!sim.cancelled && sim.delayMinutes === 0}
                      onPress={() => change({ cancelled: false, delayMinutes: 0 })}
                    >
                      Reset
                    </Button>
                  </View>
                  <Text className="pb-stack pt-inset text-[13px] font-semibold text-muted-foreground">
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
                          onPress={() => change({ changeMinutes: minutes })}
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
              </View>
            ) : null}

            <View className="pt-pause">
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
                    {speaking === "live" ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Stop speaking"
                        onPress={() => {
                          stopSpeaking();
                          setSpeaking(null);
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
