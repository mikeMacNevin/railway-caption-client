# caption.news client

A Create React App frontend (React 19, react-router 7, react-bootstrap, SCSS) served in production by a small Express server. The branch is **`master`**. Every push deploys to Railway, so ask before pushing.

## How it's served

- `npm run dev` is the CRA dev server, for local work. `npm run build`, then `npm start`, runs the production setup: `server.js` serves `build/`.
- `server.js` is **not SSR**. It rewrites the `<head>` (title, description, OG/Twitter tags, canonical) per route, so link unfurlers and crawlers see real meta. Route meta lives in `src/seoMeta.js`, which is shared with react-helmet-async on the client so the two can't drift apart.
- `server.js` also builds these server-side: `/sitemap.xml`, `/briefing/feed.xml` (RSS), `/og/briefing/:date.png` (OG images rendered with resvg; see `ogImage.js`), and briefing and category page bodies for crawlers (`briefingPage.js`, `categoryPage.js`). It also 301-redirects the apex domain to `www`.
- Env vars `REACT_APP_API_URL` and `REACT_APP_GA_MEASUREMENT_ID` are **baked in at build time**. Changing them needs a rebuild.

## Routes (`src/view/routes/RouterView.js`)

`/` and `/:page` (category pages, via `Home`), `/briefing`, `/briefing/:date`, `/briefing/archive`, `/search`, `/privacy`, `/terms`.

## Layout and styling

- `src/view/`: `Home`, `CategoryOverview`, `briefing/`, `headlines/` (with `finance/` and `sports/` widgets), `header/` (with `ThemeToggle`), `footer/`, `search/`, `legal/`, `routes/` (navbar and mobile bottom nav).
- SCSS sits beside each component. Shared variables are in `src/styles/_variables.scss`, and Bootstrap overrides are in `custom-bootstrap.scss`. Light and dark themes come from `src/theme.js`.
- Check layout changes at phone, tablet and desktop widths. Recent work tuned headline sizing and truncation per breakpoint, so watch for regressions there.

## Things in `public/` that must stay

- `d1ec29a1aa9d9a68c1353668005d4862.txt`: the IndexNow key. It must match `server/seo/indexNow.js`.
- `google1dcebbf700ca39a0.html`: Search Console verification.
- `ads.txt`: still holds the AdSense publisher line, harmless while ads are paused.

## Analytics

GA4 via `src/analytics.js`. Pageviews are sent manually on each route change. It does nothing when the measurement ID isn't set, so local dev stays out of real analytics.
