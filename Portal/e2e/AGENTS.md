# Portal/e2e/AGENTS.md

- Projects use `es-CO`, except `i18n-en` and `i18n-fr` (`tests/i18n/`), which run English and French browsers: marketing redirects and `hreflang`, the login page, and the seeded provider switching language, which an `afterEach` resets to Spanish through the API (every other project signs in as that account).
- Public projects seed `e2e-publica` (and `e2e-aprobacion`, approval mode) via `db:seed-e2e`; the API runs with `ENABLE_SELF_SERVE=false`. Every seeded account gets the Server's `ADMIN_PASSWORD`, which the e2e env supplies as `TEST_USER_PASSWORD`: they must match.
- Both portal providers log in through `openProviderPage` (`support/provider-context.ts`), never the shared SUPER_ADMIN. Shared steps live in `support/portal.ts`.
- Email goes to `support/mock-brevo.mjs` (port 4010, `BREVO_API_BASE_URL=http://localhost:4010`) with provider EMAIL reminders and Cloudflare's test site key. Read `/__test/latest-link?to=` (newest `/book/confirmar/<token>` URL; pass `not` to `latestLink` to wait for a newer one) and `/__test/messages`. Strip Vercel bypass headers from anonymous API calls.
- There is no Twilio mock: specs book by email and only assert that the WhatsApp choice is offered. Specs open the emailed link (`latestLink`) and assert nothing is booked before the click.
- Review data (a deleted patient) is created per run through the provider API, not seeded.
- Approval and review specs run only in the desktop `public` project. A run uses 8 starts (`portal-booking-ip`, 10/IP/15min) and 17 view/confirm/release calls (`booking-confirm-ip`, 20/IP/15min): a spec adds only the starts and clicks it needs. The job sets `PUBLIC_RATE_LIMIT_MAX` high because every request comes from one IP.
- CI builds the Portal with `NODE_ENV=production` and `CSP_ENFORCE=true`, so specs run under the enforced CSP (the job-level `NODE_ENV=test` would add `'unsafe-eval'` and hide what the policy blocks).
