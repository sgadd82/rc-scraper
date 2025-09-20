// server/index.js
const express = require('express');
const { getNSWRaces } = require('./scrape-runningcalendar');

const app = express();
const PORT = process.env.PORT || 8787;

// Simple 6h in-memory cache
let cache = { data: null, ts: 0 };
const TTL_MS = 6 * 60 * 60 * 1000;

app.get('/nsw.json', async (_req, res) => {
  try {
    res.set('Access-Control-Allow-Origin', '*'); // allow mobile/web fetches
    const now = Date.now();
    if (cache.data && now - cache.ts < TTL_MS) return res.json(cache.data);

    const data = await getNSWRaces();
    cache = { data, ts: now };
    res.json(data);
  } catch (e) {
    console.error('Scrape error:', e?.message || e);
    res.status(500).json({ error: 'Failed to fetch races' });
  }
});

app.get('/', (_req, res) => res.type('text').send('NSW race scraper ✓ Use /nsw.json'));

app.listen(PORT, () => console.log('Scraper running on :' + PORT));
