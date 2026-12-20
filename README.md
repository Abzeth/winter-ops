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
| **Trips** | Pick a two-leg demo trip and see a **Green / Amber / Red** connection status, ranked backup options, and a spoken alert. A Demo Simulator lets you delay or cancel the first leg to watch Raahi react. |
| **Live check** | Enter two real train numbers and the station where you change. Raahi looks up both trains live and reads the result aloud. |
| **Email alerts** | A saved trip is checked every 5 minutes on AWS; when its connection becomes at risk, an alert email is sent once per change. |

A free account is needed for the assistant and the live check, so that nobody can run up usage anonymously.

### Languages

Raahi listens and speaks in **English and all 22 official Indian languages**: Assamese, Bengali, Bodo, Dogri, Gujarati, Hindi, Kannada, Kashmiri, Konkani, Maithili, Malayalam, Manipuri, Marathi, Nepali, Odia, Punjabi, Sanskrit, Santali, Sindhi, Tamil, Telugu and Urdu.

### What is real and what is demo

- **Real:** train status, delays, platforms and the live two-train check come from [RailCore](https://railcore.tech) at the moment you ask.
- **Demo:** the three trips in the Trips section (Chennai → Madurai, Mumbai → Kolhapur, Bengaluru → Ooty), their timings, and their bus and cab backups are seeded demo data. They are labelled as demo data everywhere they appear, including in the alert emails.
- Raahi never states a train time, delay or platform unless a live lookup returned it or the traveller said it.

## How it works

```text
            Website (browser)              Phone app (Expo)
                   \                            /
                    \                          /
                 Raahi backend (TanStack Start server)
                 /          |             |          \
        Speech in/out   Live trains   Saved trips   Accounts
        AI Gateway +     RailCore      DynamoDB     Lovable Cloud
        Amazon Polly

   Amazon EventBridge (every 5 min) -> AWS Lambda -> reads DynamoDB
                                           |
                                      Amazon SNS -> alert email
```

1. **Listen** – your speech is turned into text.
2. **Think** – the assistant decides which live lookups it needs (find a train, live status, trains between stations, check a connection, read the saved trip), runs them, and writes a short answer.
3. **Speak** – the answer is turned into speech: Amazon Polly for English and Hindi, and a multilingual voice for the other languages.

The connection rule is one small, tested function: a connection is **safe**, **at risk**, **broken** or **cancelled** depending on the gap between the first train's expected arrival and the second train's departure, compared with the minutes you need to change (20 by default).

## AWS services used

| Service | Role in Raahi |
| --- | --- |
| **Amazon DynamoDB** | Table `raahi-trips`: one item per traveller with the saved trip, preferences and the last state already alerted. |
| **AWS Lambda** | Function `raahi-trip-check` (`aws/trip-check.ts`): scans saved trips, applies the connection rule, ranks backups. |
| **Amazon EventBridge** | Rule `raahi-trip-check-every-5-min` runs the Lambda on a schedule. |
| **Amazon SNS** | Topic `raahi-alerts` emails the alert with the ranked backup summary. |
| **Amazon Polly** | Neural voice for English (India) and Hindi replies and alerts. |

Everything is sized for the AWS free tier: on-demand DynamoDB, a short Lambda every 5 minutes, email instead of SMS, and each alert sent only once per change.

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
  components/          Talk (mic) and Live check screens
  lib/connection.ts    the connection rule (safe / at risk / broken / cancelled)
  lib/trips.ts         demo trips, status, backup ranking, alert wording
  lib/trip-check.ts    decides when an alert email is due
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

**Note:** the pages open locally, but voice, live trains and saved trips need server-side keys that are deliberately not in this repository (`LOVABLE_API_KEY`, `AWS_API_KEY`, `UDC_RAILCORE_API_KEY`). The easiest way to try everything is the live website above.

## Known limits

- Backups for real trains are not offered yet; ranked backups exist only for the demo trips.
- Speech recognition quality varies by language and has not been verified for every one of the 23.
- RailCore's free plan allows a limited number of lookups per day, so live answers can run out on a busy day.
- The phone app runs from source with Expo; it is not distributed through app stores.

## License

Released under the [MIT License](LICENSE). Copyright (c) 2026 Abzeth.

Built with [Lovable](https://lovable.dev).
