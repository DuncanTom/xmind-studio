# Xmind Studio

A full-featured Xmind Pro & Premium mind mapping web app built with React, TypeScript, Vite, and Vanilla CSS — with zero paywalls or watermarks.

## Features

- **5 Live-Synced Views**:
  - **Mind Map**: Infinite pan/zoom canvas, inline editing, keyboard navigation (`Tab`, `Enter`, `Shift+Enter`, Arrow keys, `F2`), drag-and-drop reparenting with cycle guard, free branch positioning, floating topics, Format Painter, cross-sheet Find & Replace, and MiniMap.
  - **Outliner**: Bidirectional hierarchical editor with `Tab`/`Shift+Tab` indent/outdent, task checkboxes, labels, equations, notes, and Focus-in-Map.
  - **Gantt Chart**: Task scheduling with dates, durations, progress, priority, assignees, milestones, dependency arrows, parent rollups, weekend shading, drag-to-shift/resize handles, and CSV / Excel / `.ics` export.
  - **Pitch Mode**: Unlimited slides across all branches with 5 themes, transitions, aspect ratios (`16:9` / `4:3` / `Fill`), auto-play, per-topic layouts, and Presenter View.
  - **ZEN Mode**: Distraction-free canvas with Pomodoro/stopwatch focus timer, session topic counter, and branch dimming.
- **8 Structures + Per-Branch Overrides**: Balanced Mind Map, Logic Right/Left, Org Chart, Tree, Timeline, Fishbone (Ishikawa), and Matrix — plus Rainbow Branch Colors, hierarchical numbering, and 5 line styles.
- **Pro Inserts & Toolbox**: Boundaries, Summaries, Relationships (with draggable Bezier handles), Callouts, KaTeX LaTeX Equations, Audio Notes (`MediaRecorder` + upload), File Attachments, Images, URLs, Cross-Sheet Topic Links, Markers, SVG Stickers, Labels, and Spotlight Filtering.
- **Themes, History & Security**: Unlimited sheets, 8 built-in themes + Custom Theme Builder, 7 templates, Smart Text/Markdown-to-Map generator, Version History snapshots, Map Shot region capture, and AES-256-GCM `.xmindlock` password encryption.
- **Watermark-Free Import & Export**: Native `.xmind` ZIP round-trip & merge, high-DPI PNG (`1x`/`2x`/`3x`, transparent option), standalone vector SVG, PDF/Print, Markdown (`.md`), OPML 2.0, Word (`.docx`), Excel (`.xlsx`), CSV, Calendar (`.ics`), and encrypted `.xmindlock`.

## Local Development

```bash
npm install
npm run dev
```

## Tests & Production Build

```bash
npm test -- --run
npx tsc --noEmit && npm run build
```

## Free Deployment Options ($0, No Credit Card)

### Cloudflare Pages / Workers Static Assets *(Recommended)*
- Connect this repository in Cloudflare Dashboard → **Workers & Pages** → **Create**.
- Build command: `npm run build`
- Build output directory: `dist`
- Includes `wrangler.jsonc` for CLI deploys (`npx wrangler deploy`).

### GitHub Pages
- Pre-configured via `.github/workflows/deploy-pages.yml`.
- Open **Settings → Pages** and set **Source** to **GitHub Actions**. Every push to `main` deploys automatically to `https://<owner>.github.io/xmind-studio/`.

### Vercel / Netlify
- Import this GitHub repository directly: Vite is auto-detected (`npm run build` → `dist`).
