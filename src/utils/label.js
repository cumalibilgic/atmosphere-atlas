import { countryName, formatCoords } from './city.js';
import { t } from './translations.js';

/** Display name: the city, "my location", or bare coordinates (we have no reverse geocoding). */
export function cityLabel(city, lang) {
  if (!city) return '';
  if (city.kind === 'me') return t('geo.me');
  if (city.kind === 'point' || !city.name) return formatCoords(city, lang);
  return (lang === 'tr' && city.nameTr) || city.name;
}

export function cityRegion(city, lang) {
  if (city.kind === 'me') return t('panel.meNote');
  if (city.kind === 'point') return t('panel.point');
  const name = cityLabel(city, lang);
  const admin = city.admin && city.admin !== city.name && city.admin !== name ? city.admin : '';
  return [admin, countryName(city, lang)].filter(Boolean).join(', ');
}
