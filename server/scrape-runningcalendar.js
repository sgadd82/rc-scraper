// server/scrape-runningcalendar.js
const axios = require('axios');
const cheerio = require('cheerio');

const BASE = 'https://www.runningcalendar.com.au';
const NSW_URLS = [
  `${BASE}/calendar/running/nsw/`,
  `${BASE}/calendar/running/nsw/?page=2`,
];

// Polite HTTP client
const http = axios.create({
  timeout: 15000,
  headers: {
    'User-Agent':
      'UniActiveRunnerBot/1.0 (+https://uniactive.uow.edu.au) polite; caching; contact AOM',
  },
});

// Parse: single date OR "X to Y" range (remove "(Date TBC)" etc.)
function parseDateRange(raw) {
  const clean = (raw || '').replace(/\(.*?\)/g, '').trim();
  if (!clean) return { start: null, end: null };
  const range = clean.split(/\s+to\s+/i);
  const parseOne = (s) => {
    const withoutWeekday = s.replace(/^[A-Za-z]+,\s*/, '');
    const d = new Date(withoutWeekday);
    return isNaN(d.getTime()) ? null : d.toISOString();
  };
  if (range.length === 2) return { start: parseOne(range[0]), end: parseOne(range[1]) };
  const single = parseOne(clean);
  return { start: single, end: single };
}

// Scrape one listing page for titles/dates/locations/links
async function scrapeListing(url) {
  const { data: html } = await http.get(url);
  const $ = cheerio.load(html);
  const items = [];

  $('h3').each((_, h3) => {
    const $h3 = $(h3);
    const $a = $h3.find('a');
    const title = $a.text().trim();
    const href = $a.attr('href') || '';
    if (!title || !href || !href.includes('/event/')) return; // skip non-event H3s

    // Walk nearby siblings to find date & location lines
    let dateLine = '';
    let locationLine = '';
    let sib = $h3.next();
    let safety = 0;
    while (sib.length && safety < 8 && (!dateLine || !locationLine)) {
      const txt = sib.text().trim();
      if (!dateLine && /[0-9]{4}/.test(txt) && /January|February|March|April|May|June|July|August|September|October|November|December/i.test(txt)) {
        dateLine = txt;
      } else if (!locationLine && /NSW/i.test(txt)) {
        locationLine = txt;
      }
      sib = sib.next();
      safety++;
    }

    const when = parseDateRange(dateLine);

    items.push({
      title,
      url: href.startsWith('http') ? href : BASE + href,
      start: when.start,
      end: when.end,
      dateText: dateLine || null,
      location: locationLine || null,
      type: 'Race',
      source: url,
    });
  });

  return items;
}

async function getNSWRaces() {
  const all = [];
  for (const u of NSW_URLS) {
    const pageItems = await scrapeListing(u);
    all.push(...pageItems);
  }

  // De-dupe by URL and normalize to app shape
  const map = new Map();
  all.forEach((e) => map.set(e.url, e));

  return Array.from(map.values())
    .map((e) => ({
      id: e.url,
      title: e.title,
      date: e.start || null,
      endDate: e.end || null,
      type: 'Race',
      location: e.location || undefined,
      distanceKm: undefined,
      link: e.url,
      notes: e.dateText || undefined,
      meta: { source: e.source },
    }))
    .sort((a, b) => (new Date(a.date || 0) - new Date(b.date || 0)));
}

module.exports = { getNSWRaces };
