# LibraryLookup – Library Book Lookup (Progressive Web App)

A fast, installable, offline-capable PWA for searching a library catalogue, checking live availability and reserving books for pickup.

**Domain:** Education / Library Management  **Stack:** HTML5, CSS3, vanilla JavaScript (ES2020), Service Worker, Web App Manifest, LocalStorage

## Features
| Area | Details |
|---|---|
| Search | Instant multi-keyword search across title, author, ISBN, category, publisher and year |
| Filters | Category, "Available now" toggle, sort by relevance / title / author / newest / availability |
| Book details | Shelf location, copies available, ISBN, publisher, pages, description |
| Reserve | Hold a copy for 3 days; cancel anytime; expired holds auto-clear |
| My Shelf | Bookmark books; view active reservations |
| Online fallback | If a title is not in the catalogue, search Open Library (online only) |
| UX | Responsive, dark mode, keyboard accessible (`/` focuses search), ARIA labels, reduced-motion support |

## PWA requirements covered
- **Web App Manifest** – name, icons (192, 512, maskable), `display: standalone`, theme colour, shortcuts
- **Service Worker** (`sw.js`) – precaches the app shell (cache-first), catalogue JSON uses stale-while-revalidate, offline navigation fallback, versioned caches with cleanup on activate
- **Installable** – custom "Install app" button via `beforeinstallprompt`
- **Offline** – full search, filtering, reserving and bookmarks work with no network; online/offline indicator in the header
- **HTTPS-ready** – service workers need HTTPS or `localhost`

## Run locally
```bash
cd library-pwa
python3 -m http.server 8000      # or: npx serve .
```
Open http://localhost:8000 in Chrome/Edge.

## Test the PWA features
1. **Install:** click *Install app* in the header, or the install icon in the address bar.
2. **Offline:** DevTools → Application → Service Workers → tick *Offline*, then reload. The catalogue still works.
3. **Audit:** DevTools → Lighthouse → *Progressive Web App* / *Best practices*.
4. **Phone:** deploy to any HTTPS static host (GitHub Pages, Netlify, Vercel) and open on mobile → *Add to Home Screen*.

## Project structure
```
library-pwa/
├── index.html              App shell & semantic markup
├── manifest.webmanifest    PWA manifest
├── sw.js                   Service worker (caching strategies)
├── css/styles.css          Responsive design, light/dark themes
├── js/app.js               Search, filters, reservations, dialog, install, SW registration
├── data/books.json         Sample catalogue (37 books)
└── icons/                  PNG app icons (192, 512, maskable, apple-touch)
```

## Data model (`data/books.json`)
`id, title, author, isbn, category, year, publisher, pages, copies, available, shelf, dueInDays, description`

> The catalogue is sample data for demonstration. To connect a real backend, replace the `fetch('data/books.json')` call in `js/app.js` with your API (e.g. Spring Boot `/api/books`); the service worker's stale-while-revalidate rule can be pointed at that URL.

## Possible enhancements
Barcode (ISBN) scanning with the Barcode Detector API, push notifications for due dates, member login, IndexedDB for larger catalogues.
