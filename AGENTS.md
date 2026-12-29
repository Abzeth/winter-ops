<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Two products share one backend: the Expo phone app in `expo/` and the web pages in `src/routes/`; both offer the voice assistant and the live two-train check. Why: the user asked for everything in both places.
- The app shows no demo or simulated trips: nothing in `src/routes/index.tsx`, `src/components/`, the assistant or `expo/` may present made-up trains, times or prices. The demo operations `getTripBoard`, `watchTrip` and `speakTripAlert` (and `src/lib/trips.ts`, `trip-store.server.ts`) stay on the backend only because an uploaded Android 1.0.0 build and the deployed Lambda still use them; remove them once the user agrees to drop that build. Why: the user asked for all demos to be removed, and a publish must not break an uploaded build unasked.
- AWS is reached only server-side through the `aws` connector gateway (`src/lib/aws.server.ts`). New, changed or removed AWS resources need the user's go-ahead first. Why: the user chose AWS on a free-tier budget.
- The phone reaches the backend only through zod-declared operations under `src/routes/api/public/` and the generated `expo/lib/api.gen.ts`. Why: installed builds depend on that contract.
- Accounts are Lovable Cloud email accounts; every assistant operation requires sign-in. Why: AI calls bill the workspace and must not be callable anonymously.
- Speech pipeline lives in `src/lib/assistant.server.ts` (listen, think, speak) on the Lovable AI Gateway, except that `speak` uses Amazon Polly for the languages Polly has and falls back to the Gateway voice; languages are listed in `src/lib/api-schemas/assistant.ts` and mirrored in `expo/lib/languages.ts`. Why: one place per side to add or change a language.
- Live train data comes only from RailCore through the `udc_railcore` connector gateway, as lookups in `src/lib/railcore.server.ts` that the assistant and the web page's signed-in, press-to-check live section call; the connection rule is `src/lib/connection.ts`. Why: the user chose RailCore, and its plan counts every lookup, so they stay few and trimmed.
- The assistant states a train time, delay or platform only when a RailCore lookup returned it or the traveller said it, and never states bus timings, fares or saved/monitored journeys until those features exist. Why: the brief forbids presenting simulated or missing data as real.
- The scheduled AWS trip check is `aws/trip-check.ts` (Lambda entry, built with `bun run build:lambda`), and its alert rule is the pure `src/lib/trip-check.ts`; it tracks emails in `lastEmailedState`, separate from the web page's `lastAlertedState`. Why: the rule stays tested with the app, and the page's own alert must not suppress the email.
- The assistant pipeline is one `converse` in `src/lib/assistant.server.ts`, used by the phone operation and the web server function; the Live check on both is computed by `liveTrainCheck` in `src/lib/trip-screens.server.ts`. Why: one behaviour on both products.
- The web home page is voice-first: the `view` search field picks Talk (default), Live check or Accuracy. Why: the user asked for the app to look like the phone voice assistant.
- Every signed-in Live check is logged as a `CHECK#` item under the user's key in `raahi-trips` (`src/lib/check-log.server.ts`); real outcomes are filled from RailCore only when the web Accuracy section is opened, a few per pass, and the scoring rule is the pure `src/lib/evaluation.ts`. Why: research figures need one tested rule, and RailCore counts every lookup.
