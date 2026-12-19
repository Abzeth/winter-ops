import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";

import { base64ToBytes, bytesToBase64 } from "./base64";

/** Reads a finished recording as base64, with the kind of audio it is. */
export async function readRecording(uri: string): Promise<{ base64: string; mime: string }> {
  if (Platform.OS === "web") {
    const response = await fetch(uri);
    const mime = response.headers.get("Content-Type") ?? "audio/webm";
    return { base64: bytesToBase64(new Uint8Array(await response.arrayBuffer())), mime };
  }
  const buffer = await new File(uri).arrayBuffer();
  return { base64: bytesToBase64(new Uint8Array(buffer)), mime: uri.endsWith(".wav") ? "audio/wav" : "audio/m4a" };
}

let player: AudioPlayer | null = null;
let replyCount = 0;

export function stopSpeaking() {
  if (!player) return;
  try {
    player.pause();
    player.remove();
  } catch {
    // Already released.
  }
  player = null;
}

/** Plays a spoken reply; `onEnd` runs once, when it finishes or cannot play. */
export function speakReply(base64: string, mime: string, onEnd: () => void) {
  stopSpeaking();
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    onEnd();
  };
  try {
    let source: string;
    if (Platform.OS === "web") {
      source = `data:${mime};base64,${base64}`;
    } else {
      // The phone's player needs a file; two names alternate so a playing file is never overwritten.
      const extension = mime.includes("mpeg") || mime.includes("mp3") ? "mp3" : "wav";
      const file = new File(Paths.cache, `reply-${replyCount++ % 2}.${extension}`);
      if (file.exists) file.delete();
      file.create();
      file.write(base64ToBytes(base64));
      source = file.uri;
    }
    const next = createAudioPlayer(source);
    player = next;
    next.addListener("playbackStatusUpdate", (status) => {
      if (status.didJustFinish && player === next) {
        stopSpeaking();
        end();
      }
    });
    next.play();
  } catch {
    stopSpeaking();
    end();
  }
}
