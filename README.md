# Raahi

**Live website: https://pixel-perfect-picturemaker-51.lovable.app**

Raahi is a voice travel assistant for two-leg train trips in India. Speak or type in English or any of the 22 official Indian languages and it answers aloud.

- **Talk**: ask about a train's live status or whether a connection between two trains is safe (live data from RailCore).
- **Trips**: demo two-leg trips with a Green / Amber / Red connection status, ranked backups, a spoken alert and a Demo Simulator. These trips are demo data and are labelled as such.
- **Live check**: enter two real train numbers and the station where you change, and hear the result.

A free account is needed to use the assistant and the live check.

## Built with AWS

- **Amazon DynamoDB** stores each traveller's saved trip.
- **AWS Lambda + Amazon EventBridge** check saved trips every 5 minutes.
- **Amazon SNS** emails an alert when a connection is at risk.
- **Amazon Polly** speaks English and Hindi.

The website, the phone app's backend, sign-in, speech recognition and the other languages' voices run on Lovable Cloud.

## Code layout

- `src/` is the website and the backend.
- `expo/` is the phone app (Expo / React Native).
- `aws/` is the scheduled trip check that runs on AWS Lambda.

## License

[MIT](LICENSE)

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/aa8163dd-dca3-470d-a52a-69d067a880af).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
