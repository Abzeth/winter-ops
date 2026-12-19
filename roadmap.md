# Roadmap

- [x] Voice assistant in English + 22 Indian languages (speak or type, spoken reply)
- [x] Sign-in with email, account deletion
- [x] Live train status, trains between stations and live connection check (RailCore)
- [x] Web page: trip setup, Green / Amber / Red route card, Demo Simulator, ranked backups, spoken alert player (demo data, labelled)
- [x] AWS DynamoDB: saved trip, preferences and last alerted state per account; the voice assistant can read the saved trip
- [x] Amazon Polly voice for English and Hindi (replies and alerts); other languages keep the existing voice
- [x] SNS topic `raahi-alerts` with abzethmohammed@gmail.com subscribed (waiting on the user confirming the email)
- [x] Lambda `raahi-trip-check` (`aws/trip-check.ts`, `bun run build:lambda`) run every 5 minutes by EventBridge rule `raahi-trip-check-every-5-min`; disable the rule when the demo ends
- [x] Web page: "Check two real trains" live section through RailCore (signed-in, checked only on button press; trains only)
- [x] Web page: live check result read aloud in the chosen alert language right after Check live
- [ ] Web page: mic to talk to Raahi in the browser (same assistant as the phone app)
- [ ] Phone app: trip screens (demo trips, Green / Amber / Red card, Demo Simulator, backups, spoken alert) and the live two-train check
- [ ] Save journeys and their legs by voice (database tables)
- [ ] Connection risk engine with tests (safe / at risk / broken / cancelled) driven by saved journeys
- [ ] Delay simulator, clearly labelled as simulated
- [ ] Backup route suggestions (simulated data, labelled) and spoken alerts with history
- [ ] Google sign-in
- [ ] Waiting on the user: Firebase, AWS, RevenueCat, PostHog accounts and keys if they still want those services
