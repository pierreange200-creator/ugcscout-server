import express from 'express';
import cors from 'cors';
import { config } from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
config({ path: join(__dirname, '../.env') });

const ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:4173',
  'https://pmounbol.info',
  'https://www.pmounbol.info',
  'https://ugcscout-server-production.up.railway.app',
  'https://client-nine-delta-18.vercel.app',
  process.env.CLIENT_URL,
].filter(Boolean);

const app = express();
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) return cb(null, true);
    cb(new Error('Not allowed by CORS'));
  },
}));
app.use(express.json({ limit: '50kb' }));

app.get('/health', (_req, res) => res.json({ ok: true }));

// Simple in-memory rate limiter
const rateMap = new Map();
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 20;

function rateLimit(req, res, next) {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  const hits = (rateMap.get(ip) || []).filter(t => now - t < WINDOW_MS);
  if (hits.length >= MAX_REQUESTS) {
    return res.status(429).json({ error: 'Too many requests — please wait a moment before trying again.' });
  }
  hits.push(now);
  rateMap.set(ip, hits);
  next();
}

app.use('/api', rateLimit);

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';
const MODEL = 'claude-sonnet-4-6';

async function callClaude(prompt, maxTokens = 1024) {
  const response = await fetch(ANTHROPIC_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: maxTokens,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Anthropic API error ${response.status}: ${err}`);
  }

  const data = await response.json();
  const raw = data.content[0].text.trim();
  const cleaned = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

//      Brand intelligence                                                                         
app.post('/api/brand-intel', async (req, res) => {
  const { brandName } = req.body;
  if (!brandName || typeof brandName !== 'string') return res.status(400).json({ error: 'brandName is required' });
  const safeBrand = brandName.slice(0, 100).replace(/[<>"']/g, '');

  const prompt = `Research the brand "${safeBrand}" for a UGC marketing campaign.
Return ONLY valid JSON — no markdown, no code blocks:
{
  "brandHistory": "2-3 sentence factual brand history",
  "coreValues": "Key brand values in one concise sentence",
  "toneOfVoice": "Brand tone and communication style",
  "targetDemographic": "Primary target audience description",
  "ugcFit": "What types of UGC creators and content styles would work best for this brand and why"
}`;

  try {
    res.json(await callClaude(prompt, 1024));
  } catch (err) {
    console.error('Brand intel error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

//      Creator scout                                                                                   
app.post('/api/scout', async (req, res) => {
  const { brief, brandIntel } = req.body;
  if (!brief) return res.status(400).json({ error: 'brief is required' });

  const brandContext = brandIntel ? `
Brand Intelligence:
- History: ${brandIntel.brandHistory}
- Core Values: ${brandIntel.coreValues}
- Tone: ${brandIntel.toneOfVoice}
- Target Demographic: ${brandIntel.targetDemographic}
- UGC Fit: ${brandIntel.ugcFit}` : '';

  const platforms = brief.platforms.join(' and ');

  const prompt = `You are an expert UGC creator talent scout. Use your knowledge of real creators, platform trends, brand campaigns, and influencer marketing data to provide genuinely informed recommendations.

Campaign Brief:
- Brand: ${brief.brandName}
- Goal: ${brief.campaignGoal}
- Target Audience: ${brief.targetAudience}
- Niche: ${brief.niche}
- Budget: ${brief.budget}
- Tone: ${brief.tone}
- Platforms: ${platforms}
- Include Hidden Gems: ${brief.includeHiddenGems}
${brandContext}

Scoring: Engagement 30%, Growth 25%, Authenticity 20%, Brand Deals 15%, Comment Quality 10%.
Tiers: gold = score 80-99, silver = 60-79, bronze = 40-59.
isHiddenGem = true only if under 100K followers with exceptional engagement.

Return ONLY valid JSON — no markdown, no code blocks:
{
  "recommendation": {
    "strategy": "2-3 sentence campaign strategy based on the brief",
    "creatorMixRationale": "Why this mix of tiers, platforms, and niches will work",
    "expectedOutcomes": "Expected results based on similar campaigns in this niche",
    "keyInsight": "One sharp insight about this campaign type that most brands miss"
  },
  "creators": [
    {
      "id": "unique_string",
      "name": "Full Name",
      "handle": "handle_no_at",
      "platform": "IG",
      "niche": "Specific Niche",
      "talentScore": 87,
      "campaignMatch": 92,
      "tier": "gold",
      "isHiddenGem": false,
      "followers": "245K",
      "avgViewsPerVideo": "48K",
      "estimatedCPP": "$800-1,200",
      "contactEmail": null,
      "contentTypes": ["Product Reviews", "Day-in-Life Vlogs", "Tutorial Content"],
      "bio": "2-3 sentence bio",
      "whyFit": "One concise sentence explaining exactly why this creator fits this campaign",
      "brandAlignment": "How they align with brand values",
      "stats": { "ENG": 85, "GRWTH": 78, "AUTH": 90, "BRAND": 72, "CMNT": 88, "MATCH": 92 },
      "audience": {
        "age": "18-24 (45%), 25-34 (35%), 35+ (20%)",
        "gender": "Female 68%, Male 32%",
        "location": "US 60%, UK 15%, CA 10%, Other 15%"
      },
      "strengths": ["Strength one", "Strength two", "Strength three"],
      "weakness": "One main limitation",
      "contentStyle": "Detailed description of content format and storytelling approach",
      "pastBrands": ["Brand1", "Brand2", "Brand3"]
    }
  ]
}

Return exactly ${brief.creatorCount} creators from ${platforms}.
For contactEmail: use the creator's known public business email if available, otherwise null (not the string "null" — actual JSON null).`;

  try {
    const result = await callClaude(prompt, 10000);
    res.json(result);
  } catch (err) {
    console.error('Scout error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`UGCScout server running on http://localhost:${PORT}`));
