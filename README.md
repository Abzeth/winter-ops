# Raahi

**A voice-first travel assistant that tells you, out loud and in your own language, whether you will make your train connection — and what to do if you won't.**

🌐 **Live website:** https://pixel-perfect-picturemaker-51.lovable.app
📦 **Source code:** https://github.com/Abzeth/winter-ops
📄 **License:** [MIT](LICENSE)

Built for an AWS hackathon.

---

## The problem

Millions of travellers in India make journeys with a change of train. When the first train runs late, the connection can quietly break, and most travel apps expect you to read English text on a small screen to find out. Raahi lets you simply ask, and it answers aloud.

## What Raahi does

| Section | What you can do |
| --- | --- |
| **Talk** | Tap the mic (or type) and ask about a train's live status, trains between two stations, or whether a connection between two trains is safe. Raahi answers in speech and text. |
| **Live check** | Enter two real train numbers, the station where you change and the minutes you need. Raahi looks up both trains live, shows **Green / Amber / Red** and reads the result aloud. |
| **Accuracy** | Every live check is logged with its verdict; the real arrival and departure times are filled in later, and the page shows accuracy, missed connections caught and the false-alarm rate. |

A free account is needed for the assistant and the live check, so that nobody can run up usage anonymously.

### Languages

Raahi listens and speaks in **English and all 22 official Indian languages**: Assamese, Bengali, Bodo, Dogri, Gujarati, Hindi, Kannada, Kashmiri, Konkani, Maithili, Malayalam, Manipuri, Marathi, Nepali, Odia, Punjabi, Sanskrit, Santali, Sindhi, Tamil, Telugu and Urdu.

### Only real train data

Train status, delays, platforms and the live two-train check come from [RailCore](https://railcore.tech) at the moment you ask. Raahi never states a train time, delay or platform unless a live lookup returned it or the traveller said it. There are no demo or made-up trips in the app.

## How it works

```text
            Website (browser)              Phone app (Expo)
                   \                            /
                    \                          /
                 Raahi backend (TanStack Start server)
                 /          |             |          \
        Speech in/out   Live trains   Check log    Accounts
        AI Gateway +     RailCore      DynamoDB     Lovable Cloud
        Amazon Polly
```

1. **Listen** – your speech is turned into text.
2. **Think** – the assistant decides which live lookups it needs (find a train, live status, trains between stations, check a connection), runs them, and writes a short answer.
3. **Speak** – the answer is turned into speech: Amazon Polly for English and Hindi, and a multilingual voice for the other languages.

The connection rule is one small, tested function: a connection is **safe**, **at risk**, **broken** or **cancelled** depending on the gap between the first train's expected arrival and the second train's departure, compared with the minutes you need to change (20 by default).

## AWS services used

| Service | Role in Raahi |
| --- | --- |
| **Amazon DynamoDB** | Table `raahi-trips`: every live check a traveller runs is stored with its verdict, and later with what the trains really did. |
| **Amazon Polly** | Neural voice for English (India) and Hindi replies and live check results. |
| **AWS Lambda, Amazon EventBridge, Amazon SNS** | Function `raahi-trip-check` (`aws/trip-check.ts`), run every 5 minutes by rule `raahi-trip-check-every-5-min`, emails through topic `raahi-alerts` when a saved trip's connection changes. It was built for the earlier demo trips, which have been removed from the app, so it currently has no new trips to watch. |

Everything is sized for the AWS free tier: on-demand DynamoDB, a short Lambda every 5 minutes, and email instead of SMS.

## Tech stack

- **Website and backend:** TanStack Start (React 19, TypeScript), Tailwind CSS v4, Zod
- **Phone app:** Expo / React Native with NativeWind
- **Accounts:** Lovable Cloud email sign-in
- **Speech recognition, reasoning and multilingual voice:** Lovable AI Gateway
- **Live train data:** RailCore
- **Tests:** Vitest

## Project layout

```text
src/
  routes/              website pages and the public API the phone calls
  components/          Talk (mic), Live check and Accuracy screens
  lib/connection.ts    the connection rule (safe / at risk / broken / cancelled)
  lib/evaluation.ts    scores logged checks against what really happened
  lib/trips.ts, lib/trip-check.ts   earlier demo-trip rules, kept only for the scheduled Lambda and an older phone build
  lib/assistant.server.ts   listen -> think -> speak
  lib/railcore.server.ts    live train lookups
  lib/aws.server.ts         DynamoDB and Polly
  test/                tests for the rules above
expo/                  the phone app
aws/trip-check.ts      the Lambda entry point
```

## Run it locally

You need [Bun](https://bun.sh).

```sh
git clone https://github.com/Abzeth/winter-ops.git
cd winter-ops
bun install
bun run dev        # website and backend
bun run test       # run the tests
```

The phone app:

```sh
cd expo
bun install
bun run dev
```

Build the Lambda bundle:

```sh
bun run build:lambda
```

**Note:** the pages open locally, but voice, live trains and the check log need server-side keys that are deliberately not in this repository (`LOVABLE_API_KEY`, `AWS_API_KEY`, `UDC_RAILCORE_API_KEY`). The easiest way to try everything is the live website above.

## Known limits

- Backup routes (another train, a bus or a cab) are not offered: there is no live source for them yet.
- Speech recognition quality varies by language and has not been verified for every one of the 23.
- RailCore's free plan allows a limited number of lookups per day, so live answers can run out on a busy day.
- The phone app runs from source with Expo; it is not distributed through app stores.

## License

Released under the [MIT License](LICENSE). Copyright (c) 2026 Abzeth.

Built with [Lovable](https://lovable.dev).
