# Xmind Studio

A full-featured Xmind Pro & Premium mind mapping web app built with React, TypeScript, Vite, and Vanilla CSS — with zero paywalls or watermarks, plus optional **Cloudflare Workers + D1** persistence and authentication.

## Features

- **5 Live-Synced Views**:
  - **Mind Map**: Infinite pan/zoom canvas, inline editing, keyboard navigation (`Tab`, `Enter`, `Shift+Enter`, Arrow keys, `F2`), drag-and-drop reparenting with cycle guard, free branch positioning, floating topics, Format Painter, cross-sheet Find & Replace, and MiniMap.
  - **Outliner**: Bidirectional hierarchical editor with `Tab`/`Shift+Tab` indent/outdent, task checkboxes, labels, equations, notes, and Focus-in-Map.
  - **Gantt Chart**: Task scheduling with dates, durations, progress, priority, assignees, milestones, dependency arrows, parent rollups, weekend shading, drag-to-shift/resize handles, and CSV / Excel / `.ics` export.
  - **Pitch Mode**: Unlimited slides across all branches with 5 themes, transitions, aspect ratios (`16:9` / `4:3` / `Fill`), auto-play, per-topic layouts, and Presenter View.
  - **ZEN Mode**: Distraction-free canvas with Pomodoro/stopwatch focus timer, session topic counter, and branch dimming.
- **8 Structures + Per-Branch Overrides**: Balanced Mind Map, Logic Right/Left, Org Chart, Tree, Timeline, Fishbone (Ishikawa), and Matrix — plus Rainbow Branch Colors, hierarchical numbering, and 5 line styles.
- **Pro Inserts & Toolbox**: Boundaries, Summaries, Relationships (with draggable Bezier handles), Callouts, KaTeX LaTeX Equations, Audio Notes (`MediaRecorder` + upload), File Attachments, Images, URLs, Cross-Sheet Topic Links, Markers, SVG Stickers, Labels, and Spotlight Filtering.
- **Offline-First + Cloud Sync**: Works immediately as a guest in `localStorage`. Sign in via **Email & Password**, **GitHub OAuth**, or **Google OAuth** on Cloudflare Workers + D1 to sync multiple workbooks, named version history snapshots, and UI/onboarding preferences across devices.
- **First-Use Onboarding**: Welcome Modal with quick-start templates, 7-step interactive spotlight tour, and a Getting Started milestone checklist.
- **Watermark-Free Import & Export**: Native `.xmind` ZIP round-trip & merge, high-DPI PNG (`1x`/`2x`/`3x`, transparent option), standalone vector SVG, PDF/Print, Markdown (`.md`), OPML 2.0, Word (`.docx`), Excel (`.xlsx`), CSV, Calendar (`.ics`), and encrypted `.xmindlock`.

## Local Development

### Frontend Only (Guest / Local Mode)

```bash
npm install
npm run dev
```

### Full Stack (Cloudflare Worker + Local D1)

```bash
npm install
npm run build
npm run cf:migrate:local
npm run cf:dev
```

Then open `http://127.0.0.1:8787` (or run `npm run dev` in a second terminal — Vite proxies `/api` to `http://127.0.0.1:8787`).

## Tests & Production Build

```bash
npm test -- --run
npm run build
```

`npm run build` type-checks both the frontend (`tsconfig.json`) and Cloudflare Worker (`tsconfig.worker.json`) before running `vite build`.

## Cloudflare Workers + D1 Persistence & Authentication Setup

1. **Create the D1 database** and copy the returned `database_id` into `wrangler.jsonc`:
   ```bash
   npx wrangler d1 create xmind-studio-db
   ```
2. **Apply database migrations**:
   ```bash
   npm run cf:migrate:remote
   ```
3. **Optional: Enable GitHub & Google OAuth 2.0 (PKCE)**:
   - Register an OAuth app on GitHub with callback URL:
     `https://<your-worker-domain>/api/auth/oauth/github/callback`
   - Register an OAuth client in Google Cloud Console with redirect URI:
     `https://<your-worker-domain>/api/auth/oauth/google/callback`
   - Store secrets securely in Cloudflare:
     ```bash
     npx wrangler secret put GITHUB_CLIENT_ID
     npx wrangler secret put GITHUB_CLIENT_SECRET
     npx wrangler secret put GOOGLE_CLIENT_ID
     npx wrangler secret put GOOGLE_CLIENT_SECRET
     ```
   - *(Optional)* Set `APP_ORIGIN` if serving behind a custom domain.
4. **Deploy**:
   - Manual CLI deploy:
     ```bash
     npm run cf:deploy
     ```
   - Automatic CI/CD via `.github/workflows/deploy-cloudflare.yml`: add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in GitHub **Settings → Secrets and variables → Actions**. Every push to `main` automatically builds, runs remote D1 migrations, and deploys the Worker.

## Free Static Hosting (GitHub Pages Mirror)

- Pre-configured via `.github/workflows/deploy-pages.yml` with `VITE_STATIC_ONLY=true` so GitHub Pages runs purely in local browser mode with zero `/api` 404 console errors.
- Every push to `main` deploys automatically to `https://<owner>.github.io/xmind-studio/`.
