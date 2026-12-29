import { dayKey, formatTime, formatWeekday, hourIndexAt, wallNow } from './time.js';
import { t } from './translations.js';
import { formatPercent, formatTemp, formatWind } from './units.js';
import { describeWeather } from './weatherCodes.js';

/**
 * Weather Story: a short text about the coming hours, built only from the hourly forecast.
 * analyseHours() reduces the numbers to facts, tellStory() words them. Forecasts are uncertain, so
 * the wording always says "expected" or "may", and rain comes with its probability.
 */
const PARTS = ['night', 'morning', 'afternoon', 'evening']; // six hours each, from midnight
const partOf = (wall) => Math.floor(new Date(wall).getUTCHours() / 6);

const known = (list) => list.filter((v) => typeof v === 'number' && Number.isFinite(v));
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

/** What the sky mostly does in a group of hours. Falling weather needs a third of the hours. */
function character(hours) {
  const kinds = hours.map((h) => describeWeather(h.code, true).kind);
  const share = (kind) => kinds.filter((k) => k === kind).length / kinds.length;
  if (kinds.includes('storm')) return 'storm';
  if (share('snow') >= 0.34) return 'snow';
  if (share('rain') >= 0.34) return 'rain';
  if (share('fog') >= 0.5) return 'fog';
  const cloud = mean(known(hours.map((h) => h.cloud)));
  if (cloud === null) return share('clear') > 0.5 ? 'clear' : share('partly') > 0.5 ? 'partly' : 'cloudy';
  return cloud < 20 ? 'clear' : cloud < 45 ? 'mostlyClear' : cloud < 75 ? 'partly' : 'cloudy';
}

const WET = ['rain', 'snow', 'storm'];

/**
 * @param {object} weather normalized forecast
 * @param {string|null} selectedDay "YYYY-MM-DD", or null for the hours ahead
 * @returns {null | { day: string|null, parts: object[], low: object, high: object, wind: object|null }}
 */
export function analyseHours(weather, selectedDay = null, now = Date.now()) {
  if (!weather) return null;
  const usable = weather.hours.filter((h) => h.temp !== null && h.code !== null);
  let hours;
  if (selectedDay) hours = usable.filter((h) => dayKey(h.time) === selectedDay);
  else {
    const start = hourIndexAt(usable.map((h) => h.time), wallNow(weather.offset, now));
    hours = start < 0 ? [] : usable.slice(start, start + 24);
  }
  if (hours.length < 4) return null;

  const groups = [];
  for (const h of hours) {
    const id = `${dayKey(h.time)}|${partOf(h.time)}`;
    if (groups.at(-1)?.id !== id) groups.push({ id, part: PARTS[partOf(h.time)], day: dayKey(h.time), hours: [] });
    groups.at(-1).hours.push(h);
  }
  // A part of the day with a single hour left says nothing about that part.
  const parts = groups
    .filter((g) => g.hours.length >= 2)
    .slice(0, selectedDay ? 4 : 3)
    .map((g) => {
      const wettest = g.hours.reduce((a, b) => ((b.pop ?? -1) > (a.pop ?? -1) ? b : a));
      return { part: g.part, day: g.day, sky: character(g.hours), cloud: mean(known(g.hours.map((h) => h.cloud))), pop: wettest.pop, popTime: wettest.time, hours: g.hours };
    });
  if (!parts.length) return null;
  const covered = parts.flatMap((p) => p.hours);
  const by = (key, better) => covered.filter((h) => h[key] !== null && h[key] !== undefined).reduce((a, b) => (a === null || better(b[key], a[key]) ? b : a), null);
  return { day: selectedDay, parts, low: by('temp', (a, b) => a < b), high: by('temp', (a, b) => a > b), wind: by('wind', (a, b) => a > b) };
}

/** Turkish locative ("İstanbul'da", "Paris'te"); null when the name does not end in a letter we can judge. */
export function turkishLocative(name) {
  const word = name.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300\u0301\u0302\u0303\u030a\u0304]/g, '').normalize('NFC');
  const vowel = [...word].reverse().find((c) => 'aıoueiöü'.includes(c));
  const last = word.at(-1);
  if (!vowel || !/[a-zçğıöşü]/.test(last)) return null;
  const hard = 'fstkçşhp'.includes(last) ? 't' : 'd';
  return `${name}'${hard}${'aıou'.includes(vowel) ? 'a' : 'e'}`;
}

function placePhrase(city, label, lang) {
  if (city?.kind === 'me') return t('story.here');
  if (city?.kind === 'point' || !city?.name) return t('story.point');
  if (lang === 'tr') return turkishLocative(label) ?? `${label} için`;
  return `In ${label}`;
}

const capital = (text, lang) => text.charAt(0).toLocaleUpperCase(lang) + text.slice(1);

/**
 * @returns {string[]} two to four sentences, or an empty list when there is too little data
 */
export function tellStory({ weather, city, label, prefs, selectedDay = null }, now = Date.now()) {
  const facts = analyseHours(weather, selectedDay, now);
  if (!facts) return [];
  const { lang } = prefs;
  const { parts, low, high, wind } = facts;
  const today = dayKey(wallNow(weather.offset, now));
  const when = (p, first) => {
    if (selectedDay) return t(`story.part.${p.part}`);
    if (p.part === 'night') return t('story.night');
    return t(p.day === today ? (first ? `story.this.${p.part}` : `story.part.${p.part}`) : `story.tomorrow.${p.part}`);
  };
  const sentences = [];

  // 1. How it starts.
  const [first, ...rest] = parts;
  const place = placePhrase(city, label, lang);
  const opening = selectedDay ? t('story.onDay', { day: formatWeekday(Date.parse(`${selectedDay}T00:00Z`), lang), when: when(first, true) }) : when(first, true);
  sentences.push(t('story.open', { place, when: opening, sky: t(`story.sky.${first.sky}`) }));

  // 2. What changes. Only real changes are told, at most two of them.
  let previous = first;
  let told = 0;
  for (const p of rest) {
    if (told === 2) break;
    const wetNow = WET.includes(p.sky);
    const wetBefore = WET.includes(previous.sky);
    const shift = p.cloud !== null && previous.cloud !== null ? p.cloud - previous.cloud : 0;
    let key = null;
    if (wetNow && (!wetBefore || p.sky !== previous.sky)) key = `story.turn.${p.sky}`;
    else if (wetBefore && !wetNow) key = 'story.turn.dry';
    else if (!wetNow && p.sky === 'fog' && previous.sky !== 'fog') key = 'story.turn.fog';
    else if (!wetNow && shift >= 25) key = 'story.turn.cloudier';
    else if (!wetNow && shift <= -25) key = 'story.turn.clearer';
    if (key) {
      sentences.push(capital(t(key, { when: when(p, false) }), lang));
      previous = p;
      told++;
    }
  }
  if (!told && rest.length) sentences.push(t(WET.includes(first.sky) ? 'story.steadyWet' : 'story.steady'));

  // 3. The highest chance of precipitation, as a probability and never as a promise.
  const wettest = parts.reduce((a, b) => ((b.pop ?? -1) > (a.pop ?? -1) ? b : a));
  if (wettest.pop !== null && wettest.pop >= 30) {
    sentences.push(t(wettest.pop >= 60 ? 'story.popHigh' : 'story.pop', { time: formatTime(wettest.popTime, prefs), pop: formatPercent(wettest.pop, lang) }));
  }

  // 4. Temperature, and wind only when it is worth a sentence.
  const from = formatTemp(low.temp, prefs);
  const to = formatTemp(high.temp, prefs);
  sentences.push(from === to ? t('story.tempFlat', { temp: from }) : t('story.temp', { low: from, high: to, time: formatTime(high.time, prefs) }));
  if (wind && wind.wind >= 35) sentences.push(t('story.wind', { wind: formatWind(wind.wind, prefs), time: formatTime(wind.time, prefs) }));
  return sentences;
}
