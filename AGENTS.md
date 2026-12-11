# AGENTS.md — LocalPulse

## 1. Mission and working rules

LocalPulse is a community-powered, hyperlocal service outage monitor built during Supabase Builder Day CDMX 2026. It answers: “¿A alguien más en mi zona le está fallando el servicio?” Build a working MVP from scratch, with real Supabase persistence, aggregated public information and synchronized devices. Community reports are unverified; never present them as official outage confirmations.

- Prioritize a working, secure, deployed vertical slice over visual polish or extra features.
- All user-facing copy is in Spanish (Mexico). Source identifiers and commit messages may be in English.
- Keep scope small. No separate application server, microservices, Docker, GPS, address search, external provider integrations, offline submissions, background sync or push notifications.
- Do not claim work is implemented, deployed or tested without verification. Report blockers immediately.
- Use the repository root `AGENTS.md` as the shared contract. Only the coordinator changes it or shared interfaces after consulting affected agents.

## 2. Stack and deliverables

- React + Vite + TypeScript, Tailwind CSS.
- Material 3 Expressive visual language, Material Symbols Rounded; use stable components and design tokens rather than experimental libraries.
- Supabase PostgreSQL, Anonymous Auth, RLS, database RPCs, triggers and Realtime; Cron optional for retention.
- Leaflet / React Leaflet with OpenStreetMap tiles and attribution.
- Installable PWA with `vite-plugin-pwa` (`generateSW`).
- Public GitHub repository and HTTPS deployment (Cloudflare Pages preferred; Vercel fallback).
- Deliver reproducible migrations, seed data, `.env.example`, concise README, demo instructions and tests. The README starts minimal and reflects actual implementation status.

## 3. Non-negotiable privacy and security contract

### Geography

- A report belongs ONLY to a predefined zone. Never collect, request, infer, store or transmit the reporter's GPS coordinates, address, postal address, exact fault point, device location, or arbitrary map pin.
- Do not use browser geolocation, reverse geocoding, location-by-IP, or location autofill. Do not accept free-text location or incident descriptions in this MVP.
- Public maps and APIs may expose ONLY coarse zone geometry: a predefined approximate center and fixed illustrative radius. Coordinates represent the zone, not an incident, home, device or person. Use coarse approximations of real CDMX colonias on a real base map and clearly explain that circles do not depict official colonia boundaries. Never derive geometry from reports or adjust radius based on report count.
- Do not display individual report markers, reporter paths, exact fault positions, exact timestamps of individual reports, names, email addresses, phones, or reporter identifiers. These data must also be absent from public API responses, Realtime payloads, exported data, client logs and UI state. Do not collect personal contact information at all.
- A count of 1 indicates a single anonymous reporting identity within the whole zone, never a precise point. Use “Reporte aislado”, not a pin at the zone center implying the incident occurred there. Counts and timing can still permit inference in sparsely populated areas; do not claim absolute anonymity.
- OSM tile requests disclose ordinary network metadata and map viewport to the tile provider; never send report identifiers or reporter location. Provide attribution, respect tile policy, do not bulk download or cache tiles for offline use. Map failure must not block reporting or dashboard.

### Access and credentials

- Use Supabase Anonymous Auth silently for reporting. Public aggregate reads should work without sign-in (anon role); authenticated anonymous sessions may submit/resolve reports. Never equate anonymous authentication with verified people.
- Enable RLS on all exposed tables; start with deny-by-default grants and policies. Keep individual `reports` in a non-exposed private schema, with no direct client grants or Realtime publication. No client may list raw reports, including its own; an RPC may return minimal own active state (zone/service only, no raw identifiers or timestamps).
- Explicitly revoke default privileges, including PUBLIC execute on restricted functions. Grant only the required RPC executions to `anon` and/or `authenticated` as specified below. Review exposed schemas and default grants. Do not rely on RLS alone to hide columns.
- For privileged RPCs use narrowly scoped `SECURITY DEFINER` functions only when needed, safe fixed `search_path` (empty preferred), fully qualified objects, appropriate owners, explicit authorization and validated input. No dynamic SQL from user inputs.
- Derive the reporting identity exclusively from `auth.uid()`; never accept it from request payload. Derive timestamps on the server; validate active zone/service IDs server-side. Apply input limits, atomic deduplication and rate limits. Reject arbitrary coordinates or unexpected data; never persist them.
- Public client uses only Supabase URL and publishable/anon key. Never expose service-role keys, DB passwords, personal access tokens or CAPTCHA secrets in frontend variables, commits, logs, examples or screenshots. Gitignore `.env*` except `.env.example` with placeholders. Verify staged changes before every push.
- Use HTTPS, safe error messages, no sensitive logging, and no unnecessary analytics. Infrastructure providers may process IPs for normal transport/security; the app must not explicitly collect or store IPs or promise infrastructure-level anonymity.
- Enable Supabase Auth rate limits; add Turnstile/CAPTCHA if credentials and time permit. Do not make the demo depend on external CAPTCHA if not configured. Document missing anti-abuse controls honestly.

## 4. Domain and service catalog

Seed about 15 real CDMX colonias across several alcaldías as active catalog zones. Deactivate the five former fictional zones without deleting them. Each zone has an ID, name, predefined approximate center, fixed illustrative radius and active flag. Store zone geometry in the catalog only; never in individual reports.

Seed the following eight services. All use the same generalized flow; no provider-specific categorization in MVP.

| Slug | Display name | Active report window (minutes) | Material Symbol |
|---|---|---:|---|
| electricity | Electricidad | 120 | bolt |
| internet | Internet fijo | 120 | wifi |
| mobile | Telefonía móvil | 120 | signal_cellular_alt |
| water | Agua potable | 1440 | water_drop |
| streetlight | Alumbrado público | 2880 | lightbulb |
| gas | Gas natural | 240 | local_fire_department |
| flooding | Inundaciones | 240 | flood |
| garbage | Recolección de basura | 2880 | delete |

Gas means interrupted piped supply, not gas leaks. Flooding means reported area conditions, not a rescue request. Clearly state LocalPulse is not an emergency reporting system; immediate danger requires contacting the relevant emergency service. No precise infrastructure asset locations.

Windows are configurable indications of report recency, not expected outage duration. The catalog drives UI, aggregation and expiration. Use a shared clock on the database side (UTC timestamps).

## 5. Data model and API contract

Use migrations, constraints, foreign keys and indexes. Proposed schemas: `public` for safe catalogs/update signals and API functions; `private` for raw reports. No other exposed schema may expose private data indirectly through views, grants or functions.

| Object | Minimum fields / behavior |
|---|---|
| `public.zones` | id, name, latitude, longitude, radius_meters, is_active; predefined coarse geometry only |
| `public.services` | id, slug, name, icon, color, report_window_minutes, is_active, sort_order |
| `private.reports` | id UUID, zone_id FK, service_id FK, reporter_id UUID FK to auth.users, created_at timestamptz, resolved_at nullable timestamptz |
| `public.zone_updates` | zone_id, service_id (composite PK), revision bigint; only coarse update signals, no raw identity, report ID, exact timestamp or event type |

Pre-seed update rows for all zone/service combinations. Keep `zone_updates` as a notification mechanism, not a source of truth. No client writes to catalogs or update rows. Use indexes for zone/service/time and reporter lookup. Keep report history minimal; use unique (reporter_id, zone_id, service_id) and atomic upsert semantics to maintain one current report per combination, reactivating expired or resolved records when appropriate. Repeated active submission is idempotent and does not extend the active window or inflate counts. If rate limiting requires history, keep minimal private metadata with bounded retention. Do not use a time-dependent partial unique index.

### RPCs

- `get_zone_status()` — public/anonymous aggregate read. Return every active zone/service pair with `zone_id`, `service_id`, `reporter_count`, and `status` (`none`, `isolated`, `multiple`). No individual rows, reporter IDs, report IDs, precise positions, raw timestamps or private metadata.
- `get_dashboard()` — public aggregate read. Return total active zone/service/reporting-identity contributions, per-service counts, monitored zone count and distinct zones with at least one service in `multiple` status. Same eligibility rules as zone status. Do not label total contributions as unique people. Can be computed from one canonical aggregate snapshot to avoid divergence and extra queries.
- `submit_report(p_zone_id, p_service_id)` — authenticated only. Derive identity and time server-side; check active catalogs, enforce atomic deduplication and rate limits, insert/reactivate. Return a minimal outcome (accepted/already active), not the raw report row.
- `get_my_active_reports()` — authenticated only. Return caller's active zone/service pairs, no internal IDs or exact timestamps. Optional if restablishment is postponed.
- `resolve_report(p_zone_id, p_service_id)` — authenticated only, P1. Resolve only the caller's report; idempotent. Return minimal success. Never resolve an entire zone or other users' reports.

Use one canonical aggregation definition: active when unresolved and within the service-specific window; count distinct reporter identities by zone and service. A user reporting two services contributes to each separately. 0 = no recent reports (not proof of availability); 1 = isolated; 2+ = several anonymous reporting identities (not verified neighbors). Expiration naturally changes aggregate results without requiring deletion. If implementing retention, use Cron for private stale reports and carefully scoped cleanup of orphan anonymous accounts; do not delete active sessions indiscriminately. Suggested private report retention: 7 days max for MVP, configurable; document whether cleanup is actually enabled.

## 6. Realtime and data freshness

- Supabase Realtime Postgres Changes listens ONLY to safe `public.zone_updates` UPDATE events. Never publish `private.reports` or send raw report payloads through Broadcast.
- A DB trigger increments the corresponding zone/service revision on a meaningful report insert/reactivation/resolution. Catalog rows have stable keys and no per-report details. Signal payloads contain only zone/service/revision; transport event timing may still be observable, so do not promise exact temporal anonymity.
- Treat events as invalidation hints: re-fetch canonical aggregates, coalesce bursts, avoid overlapping stale requests, and refresh after own successful writes. No optimistic claim before server confirmation.
- Periodic refresh is required for expiry and recovery (e.g. every 30 seconds when healthy; every 5 seconds if Realtime fails, with backoff on errors). Re-query on reconnect, tab focus and visibility return. Avoid unnecessary background polling.
- Show honest states: En vivo / Actualizando periódicamente / Sin conexión / Datos desactualizados. Show last successful client refresh (not individual report time). Do not show offline data as live. Never infer or auto-submit an outage from browser connectivity.
- If Realtime is a blocker, keep aggregate polling on the same schema and proceed. Document fallback use and test real Realtime separately.

## 7. UI, dashboard and map

Material 3 Expressive is required. Use emerald brand seed, tonal surfaces, prominent readable typography, expressive rounded shapes, Material Symbols Rounded, large touch targets, accessible contrast, semantic labels and reduced-motion support. Gray = no recent reports; amber = isolated; red = multiple. Never rely on color alone. Light theme first; dark theme only if time permits.

Build a mobile-first single-page experience (desktop map + panel; mobile stacked):

- Header: LocalPulse, connectivity/freshness state, short community disclaimer.
- Dashboard (required): total deduplicated active contributions, monitored zones, zones with multiple reportants, per-service counts and selected zone/service status. Real data, no fake production counts.
- Map: OSM base layer, fixed coarse colonia circles and zone labels, aggregate count for the selected service, and a legend. Tapping a circle or using the accessible selector sets the report form's zone without geolocation. No individual report pins. Show a clear notice that circles are neither official colonia boundaries nor verified outage boundaries. Preserve the accessible selector and dashboard if the map is unavailable.
- Dynamic catalog-driven service cards/selectors for eight services. Use clear Spanish labels and concise explanations. No forms asking for user details.
- Reporting flow: select zone and service → submit → await success → refresh → confirmation. Disable duplicate clicks while pending. Show already-active state. P1: “Mi servicio ya funciona” / “La situación se resolvió para mí”, with only own report removed from active counts.
- Distinguish loading, empty, error, disconnected and stale states. Keep normal website functional without installing.

## 8. PWA

- Installable only: manifest, `name` and `short_name` LocalPulse, standalone mode, theme/background colors, 192/512 icons and maskable icon, HTTPS, registered service worker, install affordance when browser supports it and brief iOS manual instructions.
- Cache static application shell/assets only; use network for Supabase and OSM. Explicitly exclude Auth/API/RPC responses, tokens, submission requests and map tiles from runtime cache. Do not persist report data in offline storage; SDK-managed session persistence is separate from SW caching.
- When disconnected, show a clear indicator and stale status for any in-memory data. Disable sending while known offline and handle failed requests gracefully. No offline queues, Background Sync, push notifications, map downloads or additional offline functionality.
- Refresh on reconnect. A failed PWA installation must never block browser use or demo.

## 9. Devin Bots orchestration and Git workflow

Coordinator: initialize repo, initial push, shared TypeScript/API contracts and folder layout, dependency management, integration, review, deployment and end-to-end tests. Start parallel sessions only when supported by actual account concurrency and repository access; otherwise prioritize in dependency order.

| Agent | Exclusive ownership | Work |
|---|---|---|
| A — Data/Security | `supabase/` | migrations, seeds, RLS, grants, RPCs, triggers, Realtime publication, security tests |
| B — Core | `src/lib/`, `src/services/`, `src/hooks/` | anonymous auth, aggregate reads, submissions, subscription/polling, freshness, errors |
| C — Maps | `src/components/map/` | Leaflet, coarse zones, service selector, selection, attribution and fallback |
| D — UI | `src/components/dashboard/`, `src/components/reporting/`, `src/components/ui/`, `src/styles/` | Material 3 Expressive, responsive dashboard, reporting interactions and accessibility |
| E — PWA | `public/icons/`, `src/components/pwa/` | icons, install UX, PWA assets and validation; propose build config changes to coordinator |
| Coordinator | root configs, `package.json`, lockfile, `src/App.tsx`, entrypoint, `src/types/`, README, AGENTS.md | contracts, integration, dependency/config changes (including Vite/PWA), deployment and verification |

- Before implementation: coordinator creates a minimal README and AGENTS.md, initializes the project and makes an initial commit/push to the public repo. If remote access is missing, report it and keep local commits; do not claim pushes succeeded.
- Branch per agent (e.g. `feat/supabase`, `feat/core`, `feat/map`, `feat/dashboard`, `feat/pwa`) off a shared baseline. Commit and push immediately after each small, coherent milestone (roughly every 5–10 minutes when there are changes); do not wait for the entire MVP. Push agent branches; coordinator merges reviewed, tested milestones into the default branch frequently. Never force-push, overwrite another agent's changes, commit secrets or fabricate history. Keep default branch deployable where feasible. Follow repository branch protection.
- Use descriptive Conventional Commits, e.g. `chore: initialize LocalPulse`, `feat(db): add private outage reporting`, `feat(map): render aggregated zones`.
- Agree on shared DTOs before branching. UI/map agents may use explicitly labeled temporary fixtures only for isolated development; remove them from deployed flows. Components receive data via shared props/hooks; no competing Supabase clients or independent aggregation logic.
- No cross-ownership edits without coordinator approval. Communicate interface changes, merge conflicts and missing dependencies promptly. Coordinator owns shared package installs and lockfile. Avoid broad refactors. Never blindly merge another agent's work.
- Run relevant tests and a production build before integration. Keep commits small and traceable; report branch, commit, tests and blockers at handoff.

## 10. Execution order

P0: baseline push; secure database and one real report end-to-end; anonymous identity; aggregate privacy tests; service/zone separation; real dashboard; two-device update (Realtime preferred, polling fallback); public deployment and public repo.

P1: Leaflet map, Material 3 Expressive polish, installable PWA, own-report resolution, anti-abuse enhancements, automated retention. Map, Material and PWA are expected deliverables; only downgrade if core/demo is at risk and document omissions.

P2: dark theme, advanced animation and optional refinements. Do not implement out-of-scope features.

Timebox: first 10 minutes baseline/contracts and Supabase setup; next 15–20 minutes secure real reporting; then parallel integration of dashboard/map/PWA; reserve the final portion for deployed testing and pitch. If Realtime takes more than ~10 minutes to unblock, switch to polling. Do not block core integration on secondary features. No time estimate is a guarantee.

## 11. Acceptance and security checks

- From phone A, tap the circle for Roma Norte (Cuauhtémoc) or use the accessible selector, and confirm the report form selects it. Report electricity there. A real row exists in Supabase; both devices show count 1.
- From independent phone B, report same zone/service. Both show count 2, multiple status, dashboard refresh and (if map loaded) amber-to-red transition.
- Repeat submission from A: count remains 2; concurrent duplicate requests do not inflate it or prolong the window.
- Report internet in Del Valle Centro (Benito Juárez): the electricity count in Roma Norte (Cuauhtémoc) is unaffected. Verify all eight service catalog entries and their configured windows.
- Verify expiry without deletion, and own-report resolution if implemented. No user can resolve another user's report or spoof reporter ID/time.
- Fresh anonymous/public client can read aggregate/catalog endpoints but cannot access raw reports, auth users, private schema, unauthorized writes or restricted RPCs. Test direct REST/RPC access with public and authenticated client credentials, not only UI. Inspect responses and Realtime payloads for forbidden fields. Ensure no location permission prompt or arbitrary point input exists. Realtime publication excludes raw reports.
- Verify map fallback, forced Realtime failure, polling, reconnect, stale/offline UI and successful reload. Test PWA manifest/installability and confirm service worker does not cache API/auth data or tiles.
- Verify production build, public URL on two independent phones/browsers, HTTPS, attribution, no secrets in repo/build, and no misleading simulated data. Record what was actually verified.

## 12. Demo and definition of done

Use active CDMX colonias from the catalog, with a real empty or clearly documented starting dataset. Device A taps the circle for Roma Norte (Cuauhtémoc) and reports an electricity interruption; device B reports the same; dashboard and zone color change. B uses the accessible selector to report an internet interruption in Del Valle Centro (Benito Juárez) and the original count stays unchanged. If time allows, install PWA and resolve A's own report. Explain that the circles are coarse colonia approximations, not official boundaries or confirmed outage footprints, and the platform shows recent anonymous community reports. Public API never exposes an exact fault point because no such point is collected or stored.

Deliver a public GitHub URL, deployment URL, migration instructions, short demo steps, security/privacy limitations, and a list of actual tests and remaining blockers. No secret values in documentation. Do not silently expand scope.
