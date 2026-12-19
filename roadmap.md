# Roadmap

- [x] Voice assistant in English + 22 Indian languages (speak or type, spoken reply)
- [x] Sign-in with email, account deletion
- [x] Live train status, trains between stations and live connection check (RailCore)
- [x] Web page: trip setup, Green / Amber / Red route card, Demo Simulator, ranked backups, spoken alert player (demo data, labelled)
- [x] AWS DynamoDB: saved trip, preferences and last alerted state per account; the voice assistant can read the saved trip
- [x] Amazon Polly voice for English and Hindi (replies and alerts); other languages keep the existing voice
- [x] SNS topic `raahi-alerts` created with the alert email subscribed (waiting on the user confirming the email)
- [ ] Lambda `raahi-trip-check` + EventBridge 5-minute schedule: code written and tested (`aws/trip-check.ts`, `bun run build:lambda`); creating it in AWS waits on the user attaching AWSLambda_FullAccess to Winter-arc (iam:PassRole and invoke were refused)
- [ ] Save journeys and their legs by voice (database tables)
- [ ] Connection risk engine with tests (safe / at risk / broken / cancelled) driven by saved journeys
- [ ] Delay simulator, clearly labelled as simulated
- [ ] Backup route suggestions (simulated data, labelled) and spoken alerts with history
- [ ] Google sign-in
- [ ] Waiting on the user: Firebase, AWS, RevenueCat, PostHog accounts and keys if they still want those services
