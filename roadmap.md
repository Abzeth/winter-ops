# Roadmap

- [x] Voice assistant in English + 22 Indian languages (speak or type, spoken reply)
- [x] Sign-in with email, account deletion
- [x] Live train status, trains between stations and live connection check (RailCore)
- [x] Web page: trip setup, Green / Amber / Red route card, Demo Simulator, ranked backups, spoken alert player (demo data, labelled)
- [ ] Waiting on the user: AWS permissions for the "Winter-arc" user, then DynamoDB saved trips + last alerted state, Polly alerts
- [ ] After AWS permissions and a go-ahead for each: scheduled trip checks (EventBridge + Lambda), email alerts (SNS)
- [ ] Save journeys and their legs by voice (database tables)
- [ ] Connection risk engine with tests (safe / at risk / broken / cancelled) driven by saved journeys
- [ ] Delay simulator, clearly labelled as simulated
- [ ] Backup route suggestions (simulated data, labelled) and spoken alerts with history
- [ ] Google sign-in
- [ ] Waiting on the user: Firebase, AWS, RevenueCat, PostHog accounts and keys if they still want those services
