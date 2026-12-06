# Video analytics page (frontend)

**Approved on:** YYYY-MM-DD
**Approved by:** <team members / PR link>
**Used for:** Adding a per-video analytics page, opened from the three-dot actions menu of the user's own videos, that shows daily charts for views, likes and comments plus a video overview.

## Prompt

Original prompts (as written by the user):

> diseña una pagina de analytics similar a youtube pero para nuestro protube, la idea es que cuando le des a los 3 botones de editar tu video, haya una nueva opción de "View analytics", esta opción abrirá una pagina aparte donde se veran las views, likes y comentarios que hayan ganado un video en una grafica con las views por default, luego si le das al boton de comentarios por ejemplo, se cambia a la aba de comentarios y el grafico cambia de color. abajo de estas graficas principales, deberia haber un overview del video con info como la thumbnail, titulo, data de upload y status

> hazla mas parecida a la UI del protube actual

> hola, revisa el codigo ahora y mira si puedes implementar el apartado de analytics con los nuevos endpoints que hay

## Refined prompt

_Later reformulation of the original prompts, written to make the context explicit._

- **Entry point:** add a "View analytics" item to `VideoActionsMenu` (between "Edit details" and "Delete video"), on the profile page and on the video page for the owner. It opens `/videos/:id/analytics`.
- **Page:** three tabs (Views by default, Likes, Comments) with lifetime totals; the selected tab drives a daily chart whose color changes per metric. A period selector (7/28/90 days). Below, a video overview with thumbnail, title, upload date and status.
- **Data:** use only existing endpoints. Totals and overview from `GET /api/users/me/video-analytics`; daily views from `GET /api/users/me/video-analytics/{videoId}/views?from&to&timezone` (show a note when `trackingStartedAt` falls inside the period); daily comments derived from `createdAt` in `GET /api/videos/{videoId}/comments` (replies included). There is no daily likes endpoint, so the Likes tab shows the total and says daily data is not available yet. Do not invent APIs.
- **Look:** match the current ProTube UI (navbar, CSS variables, light/dark mode, profile page widths and buttons). All UI text in English.
- **Stack/conventions:** React 19 + TypeScript + Vite, no chart library (plain SVG), Jest + Testing Library with `jest.mock('axios')`, code comments in Catalan.

## Output

AI-generated (Claude), reviewed before committing.

| File | Change |
| --- | --- |
| `frontend/src/pages/AnalyticsPage.tsx` / `.css` | New analytics page (tabs, chart panel, period selector, overview) |
| `frontend/src/components/AnalyticsChart.tsx` / `.css` | SVG area chart; color comes from the `--metric-color` CSS variable |
| `frontend/src/types/analytics.ts`, `frontend/src/utils/chartDate.ts` | Response types and date label helper |
| `frontend/src/components/VideoActionsMenu.tsx` | Optional `onViewAnalytics` → "View analytics" item |
| `frontend/src/pages/ProfilePage.tsx`, `frontend/src/pages/VideoPage.tsx`, `frontend/src/App.tsx` | Wire the menu item and the `/videos/:id/analytics` route |
| Tests | New `AnalyticsPage.test.tsx`; new cases in `VideoActionsMenu`, `ProfilePage` and `VideoPage` tests |

## Notes

- Daily likes need a backend endpoint (`VideoLike` already stores `createdAt`); once it exists, the Likes tab can reuse `AnalyticsChart`.
- Comments are bucketed in the browser's timezone, the same one sent to the views endpoint.
