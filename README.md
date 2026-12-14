# UGCScout API

Server for UGCScout, a tool that helps brands find content creators. It takes a brand and a campaign brief, asks Claude for an analysis, and returns structured JSON to the web app.

## Endpoints

| Route | What it does |
|---|---|
| `GET /health` | Health check |
| `POST /api/brand-intel` | Researches a brand and suggests a campaign direction |
| `POST /api/scout` | Suggests creator profiles that fit the brief |

Requests to `/api` are limited to 20 per minute per IP, accept only known origins, and have a 50 KB body limit.

## Run it

```bash
npm install
echo "ANTHROPIC_API_KEY=your-key" > .env
npm start
```

## Built with

Node.js, Express, Claude API. Configured for Railway (`railway.json`).
