/**
 * Starter pool for Discover Earth. Ids, coordinates and time zones were read from the
 * Open-Meteo Geocoding API (GeoNames), not typed by hand.
 */
export const CITY_POOL = [
  { id: 3413829, name: 'Reykjavik', nameTr: 'Reykjavik', admin: 'Capital Region', countryCode: 'IS', latitude: 64.13548, longitude: -21.89541, timezone: 'Atlantic/Reykjavik' },
  { id: 1850147, name: 'Tokyo', nameTr: 'Tokyo', admin: 'Tokyo', countryCode: 'JP', latitude: 35.6895, longitude: 139.69171, timezone: 'Asia/Tokyo' },
  { id: 292223, name: 'Dubai', nameTr: 'Dubai', admin: 'Dubai', countryCode: 'AE', latitude: 25.07725, longitude: 55.30927, timezone: 'Asia/Dubai' },
  { id: 1880252, name: 'Singapore', nameTr: 'Singapur', admin: '', countryCode: 'SG', latitude: 1.28967, longitude: 103.85007, timezone: 'Asia/Singapore' },
  { id: 745044, name: 'Istanbul', nameTr: 'İstanbul', admin: 'Istanbul', countryCode: 'TR', latitude: 41.01384, longitude: 28.94966, timezone: 'Europe/Istanbul' },
  { id: 2643743, name: 'London', nameTr: 'Londra', admin: 'England', countryCode: 'GB', latitude: 51.50853, longitude: -0.12574, timezone: 'Europe/London' },
  { id: 3369157, name: 'Cape Town', nameTr: 'Cape Town', admin: 'Western Cape', countryCode: 'ZA', latitude: -33.92584, longitude: 18.42322, timezone: 'Africa/Johannesburg' },
  { id: 2147714, name: 'Sydney', nameTr: 'Sidney', admin: 'New South Wales', countryCode: 'AU', latitude: -33.86785, longitude: 151.20732, timezone: 'Australia/Sydney' },
  { id: 658225, name: 'Helsinki', nameTr: 'Helsinki', admin: 'Uusimaa', countryCode: 'FI', latitude: 60.16952, longitude: 24.93545, timezone: 'Europe/Helsinki' },
  { id: 3435910, name: 'Buenos Aires', nameTr: 'Buenos Aires', admin: 'Buenos Aires F.D.', countryCode: 'AR', latitude: -34.61315, longitude: -58.37723, timezone: 'America/Argentina/Buenos_Aires' },
  { id: 6167865, name: 'Toronto', nameTr: 'Toronto', admin: 'Ontario', countryCode: 'CA', latitude: 43.65333, longitude: -79.38389, timezone: 'America/Toronto' },
  { id: 1609350, name: 'Bangkok', nameTr: 'Bangkok', admin: 'Bangkok', countryCode: 'TH', latitude: 13.75398, longitude: 100.50144, timezone: 'Asia/Bangkok' },
  { id: 5128581, name: 'New York', nameTr: 'New York', admin: 'New York', countryCode: 'US', latitude: 40.71427, longitude: -74.00597, timezone: 'America/New_York' },
  { id: 2988507, name: 'Paris', nameTr: 'Paris', admin: 'Île-de-France Region', countryCode: 'FR', latitude: 48.85341, longitude: 2.3488, timezone: 'Europe/Paris' },
  { id: 184745, name: 'Nairobi', nameTr: 'Nairobi', admin: 'Nairobi County', countryCode: 'KE', latitude: -1.28333, longitude: 36.81667, timezone: 'Africa/Nairobi' },
  { id: 1275339, name: 'Mumbai', nameTr: 'Mumbai', admin: 'Maharashtra', countryCode: 'IN', latitude: 19.07283, longitude: 72.88261, timezone: 'Asia/Kolkata' },
  { id: 2013159, name: 'Yakutsk', nameTr: 'Yakutsk', admin: 'Sakha', countryCode: 'RU', latitude: 62.03114, longitude: 129.72289, timezone: 'Asia/Yakutsk' },
  { id: 3833367, name: 'Ushuaia', nameTr: 'Ushuaia', admin: 'Tierra del Fuego', countryCode: 'AR', latitude: -54.81084, longitude: -68.31591, timezone: 'America/Argentina/Ushuaia' },
  { id: 3936456, name: 'Lima', nameTr: 'Lima', admin: 'Lima Province', countryCode: 'PE', latitude: -12.04318, longitude: -77.02824, timezone: 'America/Lima' },
  { id: 360630, name: 'Cairo', nameTr: 'Kahire', admin: 'Cairo Governorate', countryCode: 'EG', latitude: 30.06263, longitude: 31.24967, timezone: 'Africa/Cairo' },
  { id: 5879400, name: 'Anchorage', nameTr: 'Anchorage', admin: 'Alaska', countryCode: 'US', latitude: 61.21806, longitude: -149.90028, timezone: 'America/Anchorage' },
  { id: 3161732, name: 'Bergen', nameTr: 'Bergen', admin: 'Vestland', countryCode: 'NO', latitude: 60.39299, longitude: 5.32415, timezone: 'Europe/Oslo' },
  { id: 2179537, name: 'Wellington', nameTr: 'Wellington', admin: 'Wellington Region', countryCode: 'NZ', latitude: -41.28664, longitude: 174.77557, timezone: 'Pacific/Auckland' },
  { id: 5856195, name: 'Honolulu', nameTr: 'Honolulu', admin: 'Hawaii', countryCode: 'US', latitude: 21.30694, longitude: -157.85834, timezone: 'Pacific/Honolulu' }
];

export const DEFAULT_CITY = CITY_POOL.find((c) => c.name === 'Istanbul');
