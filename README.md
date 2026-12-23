# Weather-Aware Truck Routing

A web app that helps a truck driver choose the safest route using forecast weather, load weight and travel time.

**Live app:** add your link here  
**Video walkthrough:** add your Loom link here

## Features
- Up to three route options, with truck speed capped at 65 mph
- Weather checkpoints every 10, 25 or 50 miles, at the estimated arrival time
- Risk level for each checkpoint and a recommended route
- Map with routes, checkpoints and a 0–48 hour weather heatmap

## Tech stack
- Frontend: Next.js, React, TypeScript, Tailwind CSS, Leaflet
- Backend: Django (Python), no database
- APIs: OSRM (routes), Open-Meteo (weather), Nominatim (place search)

## Run locally
Needs Node.js 20.9+, pnpm and Python 3.10+.

Terminal 1 (backend):

    python -m venv .venv
    source .venv/bin/activate        # Windows: .venv\Scripts\activate
    pip install -r requirements.txt
    python backend/manage.py runserver 8000

Terminal 2 (frontend):

    pnpm install
    pnpm dev

Open http://localhost:3000. No API keys are needed.

## Tests

    cd backend
    python manage.py test routing

## Risk rules

| Condition | Low | Moderate | High | Severe | No Travel |
|---|---|---|---|---|---|
| Wind (mph) | <25 | 25 to <35 | 35 to <45 | 45 to <55 | 55+ |
| Rain (in/hr) | <0.10 | 0.10 to <0.25 | 0.25 to <0.50 | 0.50 to 1.00 | >1.00 |
| Snow (in/hr) | <0.5 | 0.5 to <1.0 | 1.0 to <2.0 | 2.0 to 3.0 | >3.0 |

Load rules: 45 to <55 mph wind with over 30,000 lb is No Travel. 35 to <45 mph wind with over 40,000 lb is Severe.

## Route recommendation
Routes are compared in this order: fewest No Travel miles, Severe miles, High miles, lowest average risk, then shortest time.

No Travel is ranked first, in addition to the assignment's order, so a route with impassable weather is not preferred just because it has fewer Severe miles.

## Limitations
- Uses car routing, so bridge heights and truck weight limits are not checked.
- Showers are not yet included in the rain value.
- Sometimes fewer than three distinct routes are found.
- Free public APIs have usage limits. The public Nominatim server does not allow search-as-you-type, so production use needs another geocoder.

## Project structure

    app/, components/, lib/   Frontend
    backend/routing/          Routes, weather, risk and ranking logic
    api/index.py              Vercel entry point for Django
