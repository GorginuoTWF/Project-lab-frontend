// Static demo/seed content for the 4VISO prototype: the world location
// directory, the built-in lane catalog, and default reports. This is content,
// not logic — kept in one place so lane-workspace.store.ts stays readable.
//
// The app is an explicit prototype (see project README): every lane, stop,
// and report here is fixture data persisted to the browser's local storage,
// not a real backend. See lane-workspace.store.ts for the persistence layer.

import {
  CustomGroup,
  LaneGroup,
  LaneStop,
  LaneVariant,
  LogisticsLocation,
  PlanItem,
  ReportRow,
  RiskTone,
  RouteConfig,
} from './models';

export const MAP_VIEWBOX_WIDTH = 360;
export const MAP_VIEWBOX_HEIGHT = 220;

// Keyword → base risk value (1–10). First match wins (ordered least→most risky).
export const TRANSPORT_MODE_RISK_MAP: ReadonlyArray<readonly [string, number]> = [
  ['rail', 3],
  ['road', 4], ['truck', 4], ['ground', 4], ['van', 4], ['courier', 4],
  ['air', 5], ['flight', 5], ['aviation', 5],
  ['sea', 6], ['ocean', 6], ['ship', 6], ['vessel', 6], ['ferry', 6],
  ['multimodal', 7], ['multi-modal', 7], ['intermodal', 7],
] as const;

export const DEFAULT_ROUTE_CONFIG: RouteConfig = {
  originLocation: '',
  originSite: '',
  destinationLocation: '',
  destinationSite: '',
  temperature: '2C - 8C (Cold Chain)',
  serviceLevel: 'Under 72 Hours',
};

export const LOGISTICS_LOCATIONS: readonly LogisticsLocation[] = [
  // ─── Europe ──────────────────────────────────────────────────────────────
  { city: 'Amsterdam', country: 'Netherlands', region: 'Europe', code: 'AMS', lat: 52.308, lon: 4.7642, searchTerms: ['amsterdam', 'ams', 'schiphol', 'netherlands'] },
  { city: 'Rotterdam', country: 'Netherlands', region: 'Europe', code: 'RTM', lat: 51.9244, lon: 4.4777, searchTerms: ['rotterdam', 'rtm', 'netherlands'] },
  { city: 'Eindhoven', country: 'Netherlands', region: 'Europe', code: 'EIN', lat: 51.4416, lon: 5.4697, searchTerms: ['eindhoven', 'ein', 'netherlands'] },
  { city: 'Brussels', country: 'Belgium', region: 'Europe', code: 'BRU', lat: 50.901, lon: 4.4844, searchTerms: ['brussels', 'bru', 'bruxelles', 'belgium', 'zaventem'] },
  { city: 'Antwerp', country: 'Belgium', region: 'Europe', code: 'ANR', lat: 51.2213, lon: 4.4051, searchTerms: ['antwerp', 'anr', 'antwerpen', 'belgium'] },
  { city: 'Liège', country: 'Belgium', region: 'Europe', code: 'LGG', lat: 50.6381, lon: 5.4454, searchTerms: ['liège', 'liege', 'lgg', 'belgium'] },
  { city: 'Frankfurt', country: 'Germany', region: 'Europe', code: 'FRA', lat: 50.0379, lon: 8.5622, searchTerms: ['frankfurt', 'fra', 'germany', 'fraport'] },
  { city: 'Hamburg', country: 'Germany', region: 'Europe', code: 'HAM', lat: 53.6304, lon: 9.9882, searchTerms: ['hamburg', 'ham', 'germany'] },
  { city: 'Munich', country: 'Germany', region: 'Europe', code: 'MUC', lat: 48.3538, lon: 11.7861, searchTerms: ['munich', 'muc', 'münchen', 'muenchen', 'germany'] },
  { city: 'Berlin', country: 'Germany', region: 'Europe', code: 'BER', lat: 52.3667, lon: 13.5033, searchTerms: ['berlin', 'ber', 'germany'] },
  { city: 'Düsseldorf', country: 'Germany', region: 'Europe', code: 'DUS', lat: 51.2895, lon: 6.7668, searchTerms: ['düsseldorf', 'dusseldorf', 'dus', 'germany'] },
  { city: 'Paris', country: 'France', region: 'Europe', code: 'CDG', lat: 49.0097, lon: 2.5479, searchTerms: ['paris', 'cdg', 'charles de gaulle', 'france'] },
  { city: 'Lyon', country: 'France', region: 'Europe', code: 'LYS', lat: 45.7256, lon: 5.0811, searchTerms: ['lyon', 'lys', 'france'] },
  { city: 'Marseille', country: 'France', region: 'Europe', code: 'MRS', lat: 43.4365, lon: 5.215, searchTerms: ['marseille', 'mrs', 'france'] },
  { city: 'London', country: 'United Kingdom', region: 'Europe', code: 'LHR', lat: 51.4775, lon: -0.4614, searchTerms: ['london', 'lhr', 'heathrow', 'uk', 'england'] },
  { city: 'Manchester', country: 'United Kingdom', region: 'Europe', code: 'MAN', lat: 53.3537, lon: -2.275, searchTerms: ['manchester', 'man', 'uk', 'england'] },
  { city: 'Birmingham', country: 'United Kingdom', region: 'Europe', code: 'BHX', lat: 52.4539, lon: -1.748, searchTerms: ['birmingham', 'bhx', 'uk', 'england'] },
  { city: 'Zurich', country: 'Switzerland', region: 'Europe', code: 'ZRH', lat: 47.4647, lon: 8.5492, searchTerms: ['zurich', 'zrh', 'zürich', 'switzerland'] },
  { city: 'Geneva', country: 'Switzerland', region: 'Europe', code: 'GVA', lat: 46.2381, lon: 6.109, searchTerms: ['geneva', 'gva', 'genève', 'switzerland'] },
  { city: 'Milan', country: 'Italy', region: 'Europe', code: 'MXP', lat: 45.6306, lon: 8.7231, searchTerms: ['milan', 'mxp', 'milano', 'malpensa', 'italy'] },
  { city: 'Rome', country: 'Italy', region: 'Europe', code: 'FCO', lat: 41.8005, lon: 12.2388, searchTerms: ['rome', 'fco', 'roma', 'fiumicino', 'italy'] },
  { city: 'Madrid', country: 'Spain', region: 'Europe', code: 'MAD', lat: 40.4983, lon: -3.5676, searchTerms: ['madrid', 'mad', 'spain', 'barajas'] },
  { city: 'Barcelona', country: 'Spain', region: 'Europe', code: 'BCN', lat: 41.2971, lon: 2.0785, searchTerms: ['barcelona', 'bcn', 'spain'] },
  { city: 'Warsaw', country: 'Poland', region: 'Europe', code: 'WAW', lat: 52.1657, lon: 20.9671, searchTerms: ['warsaw', 'waw', 'warszawa', 'poland'] },
  { city: 'Kraków', country: 'Poland', region: 'Europe', code: 'KRK', lat: 50.0777, lon: 19.7848, searchTerms: ['kraków', 'krakow', 'krk', 'poland'] },
  { city: 'Stockholm', country: 'Sweden', region: 'Europe', code: 'ARN', lat: 59.6519, lon: 17.9186, searchTerms: ['stockholm', 'arn', 'arlanda', 'sweden'] },
  { city: 'Gothenburg', country: 'Sweden', region: 'Europe', code: 'GOT', lat: 57.6628, lon: 12.2798, searchTerms: ['gothenburg', 'got', 'göteborg', 'sweden'] },
  { city: 'Copenhagen', country: 'Denmark', region: 'Europe', code: 'CPH', lat: 55.618, lon: 12.6508, searchTerms: ['copenhagen', 'cph', 'kastrup', 'denmark', 'københavn'] },
  { city: 'Helsinki', country: 'Finland', region: 'Europe', code: 'HEL', lat: 60.3172, lon: 24.9633, searchTerms: ['helsinki', 'hel', 'vantaa', 'finland'] },
  { city: 'Oslo', country: 'Norway', region: 'Europe', code: 'OSL', lat: 60.1976, lon: 11.1004, searchTerms: ['oslo', 'osl', 'gardermoen', 'norway'] },
  { city: 'Prague', country: 'Czech Republic', region: 'Europe', code: 'PRG', lat: 50.1008, lon: 14.26, searchTerms: ['prague', 'prg', 'praha', 'czech', 'czechia'] },
  { city: 'Budapest', country: 'Hungary', region: 'Europe', code: 'BUD', lat: 47.4298, lon: 19.2611, searchTerms: ['budapest', 'bud', 'hungary'] },
  { city: 'Vienna', country: 'Austria', region: 'Europe', code: 'VIE', lat: 48.1103, lon: 16.5697, searchTerms: ['vienna', 'vie', 'wien', 'austria'] },
  { city: 'Lisbon', country: 'Portugal', region: 'Europe', code: 'LIS', lat: 38.7742, lon: -9.1342, searchTerms: ['lisbon', 'lis', 'lisboa', 'portugal'] },
  { city: 'Athens', country: 'Greece', region: 'Europe', code: 'ATH', lat: 37.9364, lon: 23.9445, searchTerms: ['athens', 'ath', 'greece', 'eleftherios'] },
  // ─── North America ──────────────────────────────────────────────────────
  { city: 'New York', country: 'United States', region: 'North America', code: 'JFK', lat: 40.6413, lon: -73.7781, searchTerms: ['new york', 'jfk', 'kennedy', 'nyc', 'usa', 'us'] },
  { city: 'Los Angeles', country: 'United States', region: 'North America', code: 'LAX', lat: 33.9416, lon: -118.4085, searchTerms: ['los angeles', 'lax', 'la', 'california', 'usa'] },
  { city: 'Chicago', country: 'United States', region: 'North America', code: 'ORD', lat: 41.9742, lon: -87.9073, searchTerms: ['chicago', 'ord', "o'hare", 'illinois', 'usa'] },
  { city: 'Dallas', country: 'United States', region: 'North America', code: 'DFW', lat: 32.8998, lon: -97.0403, searchTerms: ['dallas', 'dfw', 'fort worth', 'texas', 'usa'] },
  { city: 'Miami', country: 'United States', region: 'North America', code: 'MIA', lat: 25.7959, lon: -80.287, searchTerms: ['miami', 'mia', 'florida', 'usa'] },
  { city: 'Atlanta', country: 'United States', region: 'North America', code: 'ATL', lat: 33.6407, lon: -84.4277, searchTerms: ['atlanta', 'atl', 'georgia', 'usa'] },
  { city: 'Boston', country: 'United States', region: 'North America', code: 'BOS', lat: 42.3656, lon: -71.0096, searchTerms: ['boston', 'bos', 'massachusetts', 'usa', 'logan'] },
  { city: 'Houston', country: 'United States', region: 'North America', code: 'IAH', lat: 29.9902, lon: -95.3368, searchTerms: ['houston', 'iah', 'texas', 'usa'] },
  { city: 'Seattle', country: 'United States', region: 'North America', code: 'SEA', lat: 47.4502, lon: -122.3088, searchTerms: ['seattle', 'sea', 'washington', 'usa'] },
  { city: 'San Francisco', country: 'United States', region: 'North America', code: 'SFO', lat: 37.6213, lon: -122.379, searchTerms: ['san francisco', 'sfo', 'california', 'usa', 'sf'] },
  { city: 'Toronto', country: 'Canada', region: 'North America', code: 'YYZ', lat: 43.6777, lon: -79.6248, searchTerms: ['toronto', 'yyz', 'pearson', 'ontario', 'canada'] },
  { city: 'Vancouver', country: 'Canada', region: 'North America', code: 'YVR', lat: 49.1967, lon: -123.1815, searchTerms: ['vancouver', 'yvr', 'british columbia', 'canada'] },
  { city: 'Montreal', country: 'Canada', region: 'North America', code: 'YUL', lat: 45.4705, lon: -73.7408, searchTerms: ['montreal', 'yul', 'québec', 'canada'] },
  { city: 'Mexico City', country: 'Mexico', region: 'North America', code: 'MEX', lat: 19.4363, lon: -99.0721, searchTerms: ['mexico city', 'mex', 'cdmx', 'mexico'] },
  { city: 'Monterrey', country: 'Mexico', region: 'North America', code: 'MTY', lat: 25.7785, lon: -100.1065, searchTerms: ['monterrey', 'mty', 'mexico'] },
  // ─── Asia ───────────────────────────────────────────────────────────────
  { city: 'Shanghai', country: 'China', region: 'Asia', code: 'PVG', lat: 31.1443, lon: 121.8083, searchTerms: ['shanghai', 'pvg', 'pudong', 'china'] },
  { city: 'Beijing', country: 'China', region: 'Asia', code: 'PEK', lat: 40.0799, lon: 116.5847, searchTerms: ['beijing', 'pek', 'capital', 'china', 'peking'] },
  { city: 'Shenzhen', country: 'China', region: 'Asia', code: 'SZX', lat: 22.6393, lon: 113.8105, searchTerms: ['shenzhen', 'szx', 'china'] },
  { city: 'Guangzhou', country: 'China', region: 'Asia', code: 'CAN', lat: 23.3924, lon: 113.2988, searchTerms: ['guangzhou', 'can', 'canton', 'china'] },
  { city: 'Hong Kong', country: 'Hong Kong SAR', region: 'Asia', code: 'HKG', lat: 22.308, lon: 113.9185, searchTerms: ['hong kong', 'hkg', 'hk', 'chek lap kok'] },
  { city: 'Chengdu', country: 'China', region: 'Asia', code: 'CTU', lat: 30.5785, lon: 103.9471, searchTerms: ['chengdu', 'ctu', 'sichuan', 'china'] },
  { city: 'Tokyo', country: 'Japan', region: 'Asia', code: 'NRT', lat: 35.772, lon: 140.3929, searchTerms: ['tokyo', 'nrt', 'narita', 'japan'] },
  { city: 'Osaka', country: 'Japan', region: 'Asia', code: 'KIX', lat: 34.4272, lon: 135.244, searchTerms: ['osaka', 'kix', 'kansai', 'japan'] },
  { city: 'Nagoya', country: 'Japan', region: 'Asia', code: 'NGO', lat: 34.8583, lon: 136.8045, searchTerms: ['nagoya', 'ngo', 'chubu', 'japan'] },
  { city: 'Seoul', country: 'South Korea', region: 'Asia', code: 'ICN', lat: 37.4602, lon: 126.4407, searchTerms: ['seoul', 'icn', 'incheon', 'korea', 'south korea'] },
  { city: 'Busan', country: 'South Korea', region: 'Asia', code: 'PUS', lat: 35.1795, lon: 128.9384, searchTerms: ['busan', 'pus', 'korea'] },
  { city: 'Singapore', country: 'Singapore', region: 'Asia', code: 'SIN', lat: 1.3644, lon: 103.9915, searchTerms: ['singapore', 'sin', 'changi'] },
  { city: 'Mumbai', country: 'India', region: 'Asia', code: 'BOM', lat: 19.0896, lon: 72.8656, searchTerms: ['mumbai', 'bom', 'bombay', 'india'] },
  { city: 'Delhi', country: 'India', region: 'Asia', code: 'DEL', lat: 28.5562, lon: 77.1, searchTerms: ['delhi', 'del', 'new delhi', 'india'] },
  { city: 'Chennai', country: 'India', region: 'Asia', code: 'MAA', lat: 12.9941, lon: 80.1709, searchTerms: ['chennai', 'maa', 'madras', 'india'] },
  { city: 'Bangalore', country: 'India', region: 'Asia', code: 'BLR', lat: 13.1986, lon: 77.7066, searchTerms: ['bangalore', 'blr', 'bengaluru', 'india'] },
  { city: 'Bangkok', country: 'Thailand', region: 'Asia', code: 'BKK', lat: 13.6811, lon: 100.7476, searchTerms: ['bangkok', 'bkk', 'suvarnabhumi', 'thailand'] },
  { city: 'Ho Chi Minh City', country: 'Vietnam', region: 'Asia', code: 'SGN', lat: 10.8187, lon: 106.652, searchTerms: ['ho chi minh', 'sgn', 'saigon', 'vietnam', 'hcmc'] },
  { city: 'Hanoi', country: 'Vietnam', region: 'Asia', code: 'HAN', lat: 21.2187, lon: 105.8047, searchTerms: ['hanoi', 'han', 'noi bai', 'vietnam'] },
  { city: 'Kuala Lumpur', country: 'Malaysia', region: 'Asia', code: 'KUL', lat: 2.7456, lon: 101.7072, searchTerms: ['kuala lumpur', 'kul', 'klia', 'malaysia', 'kl'] },
  { city: 'Jakarta', country: 'Indonesia', region: 'Asia', code: 'CGK', lat: -6.1275, lon: 106.6537, searchTerms: ['jakarta', 'cgk', 'soekarno', 'indonesia'] },
  { city: 'Taipei', country: 'Taiwan', region: 'Asia', code: 'TPE', lat: 25.0777, lon: 121.2327, searchTerms: ['taipei', 'tpe', 'taoyuan', 'taiwan'] },
  // ─── Middle East ────────────────────────────────────────────────────────
  { city: 'Dubai', country: 'UAE', region: 'Middle East', code: 'DXB', lat: 25.2532, lon: 55.3657, searchTerms: ['dubai', 'dxb', 'uae', 'emirates'] },
  { city: 'Abu Dhabi', country: 'UAE', region: 'Middle East', code: 'AUH', lat: 24.433, lon: 54.651, searchTerms: ['abu dhabi', 'auh', 'uae', 'emirates'] },
  { city: 'Doha', country: 'Qatar', region: 'Middle East', code: 'DOH', lat: 25.2731, lon: 51.6081, searchTerms: ['doha', 'doh', 'qatar', 'hamad'] },
  { city: 'Riyadh', country: 'Saudi Arabia', region: 'Middle East', code: 'RUH', lat: 24.9578, lon: 46.6989, searchTerms: ['riyadh', 'ruh', 'saudi', 'arabia'] },
  { city: 'Istanbul', country: 'Turkey', region: 'Middle East', code: 'IST', lat: 41.2753, lon: 28.7519, searchTerms: ['istanbul', 'ist', 'turkey'] },
  // ─── Africa ─────────────────────────────────────────────────────────────
  { city: 'Johannesburg', country: 'South Africa', region: 'Africa', code: 'JNB', lat: -26.1367, lon: 28.2411, searchTerms: ['johannesburg', 'jnb', 'or tambo', 'south africa', 'joburg'] },
  { city: 'Cape Town', country: 'South Africa', region: 'Africa', code: 'CPT', lat: -33.9715, lon: 18.6021, searchTerms: ['cape town', 'cpt', 'south africa'] },
  { city: 'Nairobi', country: 'Kenya', region: 'Africa', code: 'NBO', lat: -1.3192, lon: 36.9275, searchTerms: ['nairobi', 'nbo', 'kenya', 'jomo kenyatta'] },
  { city: 'Lagos', country: 'Nigeria', region: 'Africa', code: 'LOS', lat: 6.5774, lon: 3.3212, searchTerms: ['lagos', 'los', 'nigeria', 'murtala'] },
  { city: 'Cairo', country: 'Egypt', region: 'Africa', code: 'CAI', lat: 30.1219, lon: 31.4056, searchTerms: ['cairo', 'cai', 'egypt'] },
  { city: 'Addis Ababa', country: 'Ethiopia', region: 'Africa', code: 'ADD', lat: 8.9779, lon: 38.7993, searchTerms: ['addis ababa', 'add', 'ethiopia', 'bole'] },
  // ─── South America ──────────────────────────────────────────────────────
  { city: 'São Paulo', country: 'Brazil', region: 'South America', code: 'GRU', lat: -23.4356, lon: -46.4731, searchTerms: ['são paulo', 'sao paulo', 'gru', 'guarulhos', 'brazil', 'brasil'] },
  { city: 'Buenos Aires', country: 'Argentina', region: 'South America', code: 'EZE', lat: -34.8222, lon: -58.5358, searchTerms: ['buenos aires', 'eze', 'ezeiza', 'argentina'] },
  { city: 'Santiago', country: 'Chile', region: 'South America', code: 'SCL', lat: -33.393, lon: -70.7859, searchTerms: ['santiago', 'scl', 'chile'] },
  { city: 'Bogotá', country: 'Colombia', region: 'South America', code: 'BOG', lat: 4.7016, lon: -74.1469, searchTerms: ['bogotá', 'bogota', 'bog', 'colombia'] },
  // ─── Oceania ────────────────────────────────────────────────────────────
  { city: 'Sydney', country: 'Australia', region: 'Oceania', code: 'SYD', lat: -33.9399, lon: 151.1753, searchTerms: ['sydney', 'syd', 'australia', 'kingsford'] },
  { city: 'Melbourne', country: 'Australia', region: 'Oceania', code: 'MEL', lat: -37.669, lon: 144.841, searchTerms: ['melbourne', 'mel', 'australia', 'tullamarine'] },
  { city: 'Brisbane', country: 'Australia', region: 'Oceania', code: 'BNE', lat: -27.3842, lon: 153.1175, searchTerms: ['brisbane', 'bne', 'australia'] },
  { city: 'Auckland', country: 'New Zealand', region: 'Oceania', code: 'AKL', lat: -37.0082, lon: 174.785, searchTerms: ['auckland', 'akl', 'new zealand'] },
];

export const GEO_COORDINATE_LOOKUP: Array<{ keywords: readonly string[]; coordinate: { latitude: number; longitude: number } }> = [
  { keywords: ['bru-air', 'brussels airport', 'zaventem', 'brussels', 'bruxelles'], coordinate: { latitude: 50.901, longitude: 4.4844 } },
  { keywords: ['bru-wh', 'pharma hub brussels'], coordinate: { latitude: 50.8503, longitude: 4.3517 } },
  { keywords: ['ams-hub', 'amsterdam', 'amsterdam airport', 'schiphol', 'ams'], coordinate: { latitude: 52.3105, longitude: 4.7683 } },
  { keywords: ['jfk-hub', 'jfk international airport', 'john f kennedy'], coordinate: { latitude: 40.6413, longitude: -73.7781 } },
  { keywords: ['ord-hub', "o'hare", 'chicago'], coordinate: { latitude: 41.9742, longitude: -87.9073 } },
  { keywords: ['atl-hub', 'hartsfield-jackson', 'atlanta'], coordinate: { latitude: 33.6407, longitude: -84.4277 } },
  { keywords: ['dfw-hub', 'dallas airport', 'dallas'], coordinate: { latitude: 32.8998, longitude: -97.0403 } },
  { keywords: ['lax-dc', 'lax distribution center', 'los angeles'], coordinate: { latitude: 33.9416, longitude: -118.4085 } },
  { keywords: ['air-cht', 'direct air charter', 'atlantic pharma corridor'], coordinate: { latitude: 45.2, longitude: -33.5 } },
  { keywords: ['paris', 'cdg'], coordinate: { latitude: 49.0097, longitude: 2.5479 } },
  { keywords: ['london', 'heathrow'], coordinate: { latitude: 51.47, longitude: -0.4543 } },
  { keywords: ['frankfurt', 'fra'], coordinate: { latitude: 50.0379, longitude: 8.5622 } },
  { keywords: ['boston', 'logan', 'bos-air', 'bos-dc'], coordinate: { latitude: 42.3656, longitude: -71.0096 } },
  { keywords: ['stockholm', 'arlanda', 'arn-hub', 'arn-dc', 'sto-dc'], coordinate: { latitude: 59.6519, longitude: 17.9186 } },
  { keywords: ['copenhagen', 'kastrup', 'cph-hub'], coordinate: { latitude: 55.618, longitude: 12.6508 } },
  { keywords: ['dubai', 'dxb'], coordinate: { latitude: 25.2532, longitude: 55.3657 } },
  { keywords: ['doha'], coordinate: { latitude: 25.2731, longitude: 51.6081 } },
  { keywords: ['mumbai'], coordinate: { latitude: 19.0896, longitude: 72.8656 } },
  { keywords: ['delhi'], coordinate: { latitude: 28.5562, longitude: 77.1 } },
  { keywords: ['singapore'], coordinate: { latitude: 1.3644, longitude: 103.9915 } },
  { keywords: ['hong kong'], coordinate: { latitude: 22.308, longitude: 113.9185 } },
  { keywords: ['shanghai'], coordinate: { latitude: 31.1443, longitude: 121.8083 } },
  { keywords: ['tokyo'], coordinate: { latitude: 35.5494, longitude: 139.7798 } },
  { keywords: ['sydney'], coordinate: { latitude: -33.9399, longitude: 151.1753 } },
  { keywords: ['johannesburg'], coordinate: { latitude: -26.1337, longitude: 28.242 } },
  { keywords: ['lagos'], coordinate: { latitude: 6.5774, longitude: 3.3212 } },
  { keywords: ['sao paulo'], coordinate: { latitude: -23.4356, longitude: -46.4731 } },
  { keywords: ['belgium'], coordinate: { latitude: 50.5039, longitude: 4.4699 } },
  { keywords: ['netherlands'], coordinate: { latitude: 52.1326, longitude: 5.2913 } },
  { keywords: ['france'], coordinate: { latitude: 46.2276, longitude: 2.2137 } },
  { keywords: ['germany'], coordinate: { latitude: 51.1657, longitude: 10.4515 } },
  { keywords: ['united kingdom', 'uk'], coordinate: { latitude: 55.3781, longitude: -3.436 } },
  { keywords: ['usa', 'united states'], coordinate: { latitude: 39.8283, longitude: -98.5795 } },
  { keywords: ['canada'], coordinate: { latitude: 56.1304, longitude: -106.3468 } },
  { keywords: ['mexico'], coordinate: { latitude: 23.6345, longitude: -102.5528 } },
  { keywords: ['uae'], coordinate: { latitude: 23.4241, longitude: 53.8478 } },
  { keywords: ['qatar'], coordinate: { latitude: 25.3548, longitude: 51.1839 } },
  { keywords: ['india'], coordinate: { latitude: 20.5937, longitude: 78.9629 } },
  { keywords: ['japan'], coordinate: { latitude: 36.2048, longitude: 138.2529 } },
  { keywords: ['australia'], coordinate: { latitude: -25.2744, longitude: 133.7751 } },
  { keywords: ['south africa'], coordinate: { latitude: -30.5595, longitude: 22.9375 } },
  { keywords: ['nigeria'], coordinate: { latitude: 9.082, longitude: 8.6753 } },
  { keywords: ['brazil'], coordinate: { latitude: -14.235, longitude: -51.9253 } },
];

export const DEFAULT_LANE_GROUPS: readonly LaneGroup[] = [
  {
    id: 'group-a',
    label: 'Trans-Atlantic Primary',
    description: 'Standard cold-chain routing from Brussels to Los Angeles via US East Coast hubs. JFK serves as the primary transfer point with Chicago and Atlanta as certified fallbacks.',
    primaryRouteId: 'main',
    alternativeRouteIds: ['lane-2', 'lane-3'],
    origin: 'Brussels, Belgium',
    destination: 'Los Angeles, USA',
    tags: ['Cold Chain', 'GDP', 'IATA CEIV'],
  },
  {
    id: 'group-b',
    label: 'Trans-Atlantic via EU Hub',
    description: 'European hub-first routing with Amsterdam as primary export node. Includes Dallas fallback and premium direct charter for time-critical shipments.',
    primaryRouteId: 'lane-4',
    alternativeRouteIds: ['lane-5', 'lane-6'],
    origin: 'Brussels, Belgium',
    destination: 'Los Angeles, USA',
    tags: ['EU Hub Routing', 'Charter Option'],
  },
  {
    id: 'group-c',
    label: 'US East Coast — Boston Pharma',
    description: 'Dedicated cold-chain corridor from Brussels to Boston serving the New England biotech cluster. JFK is the primary US entry point with a streamlined direct backup route to Boston Logan.',
    primaryRouteId: 'lane-7',
    alternativeRouteIds: ['lane-8'],
    origin: 'Brussels, Belgium',
    destination: 'Boston, USA',
    tags: ['Cold Chain', 'Biotech', 'GDP'],
  },
  {
    id: 'group-d',
    label: 'EU Distribution — Frankfurt Hub',
    description: 'Short-haul intra-European distribution routing through Amsterdam or Paris cross-dock hubs into the Frankfurt pharmaceutical distribution center for Central European hospital supply.',
    primaryRouteId: 'lane-9',
    alternativeRouteIds: ['lane-10'],
    origin: 'Brussels, Belgium',
    destination: 'Frankfurt, Germany',
    tags: ['EU Distribution', 'GDP', 'Cross-Dock'],
  },
  {
    id: 'group-e',
    label: 'Asia-Pacific — Sydney Express',
    description: 'Long-haul certified cold-chain corridor from Brussels to Sydney via Dubai and Singapore hubs. TGA-compliant routing for Australian pharmaceutical distribution networks.',
    primaryRouteId: 'lane-11',
    alternativeRouteIds: ['lane-12'],
    origin: 'Brussels, Belgium',
    destination: 'Sydney, Australia',
    tags: ['Cold Chain', 'Long Haul', 'TGA Compliant'],
  },
  {
    id: 'group-f',
    label: 'Nordic Pharma — Stockholm Lane',
    description: 'Nordic distribution corridor from Brussels to Stockholm via Amsterdam or Frankfurt. Includes an emergency CDG–Copenhagen relay for situations where direct northern connections are unavailable.',
    primaryRouteId: 'lane-13',
    alternativeRouteIds: ['lane-14', 'lane-15'],
    origin: 'Brussels, Belgium',
    destination: 'Stockholm, Sweden',
    tags: ['GDP', 'Nordic Distribution', 'CEIV'],
  },
  {
    id: 'group-g',
    label: 'Middle East & India — Mumbai Lane',
    description: 'Gulf-region and Indian subcontinent corridor connecting Brussels to Mumbai via Dubai or Doha hubs. CDSCO-certified cold-chain routing for Western India pharmaceutical distribution.',
    primaryRouteId: 'lane-16',
    alternativeRouteIds: ['lane-17'],
    origin: 'Brussels, Belgium',
    destination: 'Mumbai, India',
    tags: ['GDP', 'CDSCO Certified', 'Gulf Hub'],
  },
];

export const DEFAULT_LANE_STOPS: LaneStop[] = [
  {
    id: 1,
    code: 'BRU-WH',
    name: 'Pharma Hub Brussels',
    location: 'Brussels, Belgium',
    type: 'Ground/Reefer',
    temperature: '2C - 8C',
    complianceStatus: 'GDP Certified',
    riskTag: 'Risk Low',
    riskTone: 'positive',
    leadTime: '4-5 Hours',
    laneLabel: 'Origin Warehouse',
    facility: 'Pfizer',
    summary: 'Validated inventory is staged and sealed for export pickup.',
    planItems: [
      { label: 'Road Transportation', detail: 'Company: Meridian Supply Chain   Mode: 2C - 8C GDP   Certification: GDP Certified', status: 'Low', tone: 'positive' },
    ],
  },
  {
    id: 2,
    code: 'BRU-AIR',
    name: 'Brussels Airport (BRU)',
    location: 'Zaventem, Belgium',
    type: 'Air Hub',
    temperature: 'Cold Room',
    complianceStatus: 'IATA CEIV',
    riskTag: 'Risk Low',
    riskTone: 'positive',
    leadTime: '10-11 Hours',
    laneLabel: 'Transit Hub',
    facility: 'Nordwind Cargo',
    summary: 'Airport handling is aligned and uplift windows remain inside target.',
    planItems: [
      { label: 'Air Freight', detail: 'Company: Meridian Aviation (Charter)   Mode: Controlled pharma cabin   Certification: GDP + IATA CEIV', status: 'Low', tone: 'positive' },
    ],
  },
  {
    id: 3,
    code: 'JFK-HUB',
    name: 'JFK International Airport',
    location: 'New York, USA',
    type: 'Transit Hub',
    temperature: 'Cold Room',
    complianceStatus: 'IATA CEIV (Expired)',
    riskTag: 'Risk Moderate',
    riskTone: 'warning',
    leadTime: '12 Hours',
    laneLabel: 'Transfer Hub',
    facility: 'Vantage Healthcare',
    summary: 'Transfer capacity is available, but customs handoff needs active monitoring.',
    alertNote: 'Severe congestion reported. Expected delay in customs clearance (4-6h).',
    planItems: [
      { label: 'Plan B - Via Chicago (ORD)', detail: 'Time: 32.5 Hours   Mode: Transit Hub   Certification: IATA CEIV certified', status: 'Low Risk', tone: 'positive' },
      { label: 'Plan C - Premium Direct Air Charter', detail: 'Time: 14.5 Hours   Mode: Direct Charter   Certification: IATA CEIV certified', status: '0.62', tone: 'warning' },
    ],
  },
  {
    id: 4,
    code: 'LAX-DC',
    name: 'LAX Distribution Center',
    location: 'Los Angeles, USA',
    type: 'Final Mile Van',
    temperature: '2C - 8C',
    complianceStatus: 'FDA Compliant',
    riskTag: 'Risk Low',
    riskTone: 'positive',
    leadTime: 'Receiving Ready',
    laneLabel: 'Destination',
    facility: 'Solstice Logistics',
    summary: 'Destination receiving is prepared for final QA and same-day put-away.',
    planItems: [
      { label: 'Plan B - LAX Distribution Center', detail: 'Time: Ready   Mode: Final Mile Van   Company: Vantage Healthcare', status: '0.01', tone: 'positive' },
      { label: 'Plan C - LAX Distribution Center', detail: 'Time: Ready   Mode: Final Mile Van   Company: Solstice Logistics', status: '0.01', tone: 'positive' },
    ],
  },
];

export const DEFAULT_REPORT_ROWS: ReportRow[] = [
  { id: 1, name: 'Delayed Resin Shipment', owner: 'Raw Material', status: 'Under Review', variance: 'Critical', varianceTone: 'negative', updatedOn: '2026-05-19', updatedLabel: 'May 19, 2026' },
  { id: 2, name: 'Port Strike Notification', owner: 'Transport', status: 'Action Required', variance: 'High', varianceTone: 'warning', updatedOn: '2026-05-18', updatedLabel: 'May 18, 2026' },
  { id: 3, name: 'Packaging QC Failure', owner: 'Manufacturing', status: 'Mitigated', variance: 'Medium', varianceTone: 'warning', updatedOn: '2026-05-17', updatedLabel: 'May 17, 2026' },
  { id: 4, name: 'Sterilization Chamber Downtime', owner: 'Sterilization', status: 'Under Review', variance: 'High', varianceTone: 'warning', updatedOn: '2026-05-16', updatedLabel: 'May 16, 2026' },
];

function scenarioStop(id: number, stop: Partial<LaneStop> & Pick<LaneStop, 'code' | 'name' | 'location'>): LaneStop {
  return {
    id,
    code: stop.code,
    name: stop.name,
    location: stop.location,
    type: stop.type ?? 'Transit Hub',
    temperature: stop.temperature ?? 'Cold Room',
    complianceStatus: stop.complianceStatus ?? 'Pending Review',
    riskTag: stop.riskTag ?? 'Risk Low',
    riskTone: stop.riskTone ?? 'positive',
    leadTime: stop.leadTime ?? '10 Hours',
    laneLabel: stop.laneLabel ?? 'Lane Stop',
    facility: stop.facility ?? '4VISO Partner Network',
    summary: stop.summary ?? 'Lane scenario generated for the selected contingency route.',
    alertNote: stop.alertNote,
    planItems:
      stop.planItems?.map((item) => ({ ...item })) ?? [
        { label: 'Plan A - Standard transfer', detail: 'Fallback handling remains available for this checkpoint.', status: 'Low', tone: stop.riskTone ?? 'positive' },
      ],
  };
}

function laneAnchorStop(baseStop: LaneStop | undefined, id: number, overrides: Partial<LaneStop> = {}): LaneStop {
  return {
    ...(baseStop ?? scenarioStop(id, { code: 'LANE', name: 'Lane Stop', location: 'Unknown' })),
    id,
    ...overrides,
    planItems: (overrides.planItems ?? baseStop?.planItems ?? []).map((item: PlanItem) => ({ ...item })),
  };
}

/**
 * Builds the full built-in lane catalog (the "main" lane plus 16 fixed
 * contingency/backup scenarios spanning all 7 default lane groups). `mainStops`
 * should already have origin/destination endpoints applied by the caller.
 */
export function buildBuiltInLanes(mainStops: LaneStop[], originCode: string, destinationCode: string): LaneVariant[] {
  const originStop = mainStops[0];
  const destinationStop = mainStops[mainStops.length - 1];
  const origin = originStop?.location ?? 'Origin';
  const destination = destinationStop?.location ?? 'Destination';

  // Блок 1: lane-7 through lane-17's titles are hardcoded literals (e.g.
  // 'BRU -> JFK -> BOS'), NOT composed from originCode/destinationCode the
  // way 'main'/lane-2..lane-6's titles are — so unlike those lanes, their
  // origin stop must NOT track the lane-builder's editable routeConfig
  // draft (originStop, above). Anchoring them to the pristine, un-overridden
  // Brussels depot stop instead is what makes the header always match the
  // actual first stop shown on the map/panel for these scenario lanes.
  const fixedOriginStop = DEFAULT_LANE_STOPS[0];

  const lane2Stops = [
    laneAnchorStop(originStop, 201, { summary: `Origin staging remains aligned to ${origin}.` }),
    scenarioStop(202, { code: 'BRU-AIR', name: 'Brussels Airport (BRU)', location: 'Zaventem, Belgium', type: 'Air Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '8-9 Hours', laneLabel: 'Transit Hub', facility: 'Nordwind Cargo', summary: 'European uplift remains stable for the Chicago contingency route.', planItems: [{ label: 'Air Freight', detail: 'Company: Nordwind Cargo   Mode: Controlled Room   Certification: GDP + IATA CEIV', status: 'Low', tone: 'positive' }] }),
    scenarioStop(203, { code: 'ORD-HUB', name: "Chicago O'Hare (ORD) airport", location: 'Chicago, USA', type: 'Transit Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '13 Hours', laneLabel: 'Transfer Hub', facility: 'Vantage Healthcare', summary: 'Chicago capacity remains strong with lower congestion than JFK.', planItems: [{ label: 'Plan A - Cross-dock transfer', detail: 'Time: 13 Hours   Mode: Transit Hub   Company: Vantage Healthcare', status: 'Low', tone: 'positive' }] }),
    laneAnchorStop(destinationStop, 204, { summary: `Final delivery stays locked to ${destination}.` }),
  ];

  const lane3Stops = [
    laneAnchorStop(originStop, 301),
    scenarioStop(302, { code: 'BRU-AIR', name: 'Brussels Airport (BRU)', location: 'Zaventem, Belgium', type: 'Air Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '8-10 Hours', laneLabel: 'Transit Hub', facility: 'Alpine Pharma Handling', summary: 'Primary export node stays green before rerouting southbound.' }),
    scenarioStop(303, { code: 'ATL-HUB', name: 'Hartsfield-Jackson Atlanta airport', location: 'Atlanta, USA', type: 'Transit Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '13 Hours', laneLabel: 'Transfer Hub', facility: 'Vantage Healthcare', summary: 'Atlanta keeps a balanced risk profile and strong domestic uplift windows.', planItems: [{ label: 'Plan A - Delta transfer', detail: 'Time: 13 Hours   Mode: Transit Hub   Company: Vantage Healthcare', status: 'Low', tone: 'positive' }] }),
    laneAnchorStop(destinationStop, 304),
  ];

  const lane4Stops = [
    laneAnchorStop(originStop, 401),
    scenarioStop(402, { code: 'AMS-HUB', name: 'Amsterdam Airport (AMS)', location: 'Amsterdam, Netherlands', type: 'Air Hub', temperature: 'Cool Room', complianceStatus: 'GDP + CEIV Pharma', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '10-11 Hours', laneLabel: 'Transit Hub', facility: 'Tulip Air Cargo', summary: 'Amsterdam provides a robust westbound handoff with strong cool-room coverage.' }),
    scenarioStop(403, { code: 'ORD-HUB', name: "Chicago O'Hare (ORD) airport", location: 'Chicago, USA', type: 'Transit Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '12 Hours', laneLabel: 'Transfer Hub', facility: 'Solstice Healthcare', summary: 'Dual-hub fallback reduces pressure on the transatlantic handoff.' }),
    laneAnchorStop(destinationStop, 404),
  ];

  const lane5Stops = [
    laneAnchorStop(originStop, 501),
    scenarioStop(502, { code: 'BRU-AIR', name: 'Brussels Airport (BRU)', location: 'Zaventem, Belgium', type: 'Air Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '8-9 Hours', laneLabel: 'Transit Hub', facility: 'Nordwind Cargo', summary: 'Departure timing is preserved for the Dallas route option.' }),
    scenarioStop(503, { code: 'DFW-HUB', name: 'Dallas airport (DFW)', location: 'Dallas, USA', type: 'Transit Hub', temperature: 'Cool Room', complianceStatus: 'IATA CEIV', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '13-14 Hours', laneLabel: 'Transfer Hub', facility: 'Vantage Healthcare', summary: 'Dallas offers a wider domestic recovery window for west coast delivery.' }),
    laneAnchorStop(destinationStop, 504),
  ];

  const lane6Stops = [
    laneAnchorStop(originStop, 601),
    scenarioStop(602, { code: 'AIR-CHT', name: 'Direct Air Charter', location: 'Atlantic Pharma Corridor', type: 'Direct Charter', temperature: '2C - 8C', complianceStatus: 'GDP / Charter', riskTag: 'Risk Moderate', riskTone: 'warning', leadTime: '14.5 Hours', laneLabel: 'Air Charter', facility: '4VISO Rapid Air', summary: 'Premium charter bypasses transfer hubs and reduces total elapsed time.', alertNote: 'Higher operating cost and limited carrier availability.', planItems: [{ label: 'Plan A - Direct charter uplift', detail: 'Time: 14.5 Hours   Mode: Direct Charter   Company: 4VISO Rapid Air', status: 'Priority', tone: 'warning' }] }),
    laneAnchorStop(destinationStop, 603, { summary: `Direct-to-destination route preserved for ${destination}.` }),
  ];

  const lane7Stops = [
    laneAnchorStop(fixedOriginStop, 701, { summary: 'Origin staging aligned for Boston biotech corridor shipment.' }),
    scenarioStop(702, { code: 'BRU-AIR', name: 'Brussels Airport (BRU)', location: 'Zaventem, Belgium', type: 'Air Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '8-9 Hours', laneLabel: 'Export Hub', facility: 'Ardennes Air Cargo', summary: 'EU export confirmed for Boston-bound pharma consignment.' }),
    scenarioStop(703, { code: 'JFK-HUB', name: 'JFK International Airport', location: 'New York, USA', type: 'Transit Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '9-10 Hours', laneLabel: 'US Entry Hub', facility: 'Solstice Express', summary: 'US customs entry and onward transfer to Boston Logan.' }),
    scenarioStop(704, { code: 'BOS-AIR', name: 'Boston Logan Airport (BOS)', location: 'Boston, USA', type: 'Air Hub', temperature: 'Cold Room', complianceStatus: 'FDA Compliant', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '3-4 Hours', laneLabel: 'Regional Hub', facility: 'Meridian Express', summary: 'Boston Logan provides direct pharmaceutical intake for the New England distribution network.' }),
    scenarioStop(705, { code: 'BOS-DC', name: 'Boston Distribution Center', location: 'Boston, USA', type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'FDA Compliant', riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready', laneLabel: 'Destination', facility: 'Cardinal Health', summary: 'Boston DC serves the New England biotech and hospital pharmacy network.' }),
  ];

  const lane8Stops = [
    laneAnchorStop(fixedOriginStop, 801, { summary: 'Origin staging prepared for streamlined Boston delivery.' }),
    scenarioStop(802, { code: 'BRU-AIR', name: 'Brussels Airport (BRU)', location: 'Zaventem, Belgium', type: 'Air Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '7-8 Hours', laneLabel: 'Export Hub', facility: 'Nordwind Cargo', summary: 'Direct BOS-bound consignment exits EU on an accelerated uplift window.' }),
    scenarioStop(803, { code: 'JFK-HUB', name: 'JFK International Airport', location: 'New York, USA', type: 'Transit Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '8 Hours', laneLabel: 'US Entry Hub', facility: 'Vantage Healthcare', summary: 'Reduced JFK dwell time with pre-cleared FDA customs documentation.' }),
    scenarioStop(804, { code: 'BOS-DC', name: 'Boston Distribution Center', location: 'Boston, USA', type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'FDA Compliant', riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready', laneLabel: 'Destination', facility: 'AmerisourceBergen', summary: 'Direct delivery bypasses Logan airport transfer, reducing total elapsed time by ~4 hours.' }),
  ];

  const lane9Stops = [
    laneAnchorStop(fixedOriginStop, 901, { summary: 'Origin staging for EU intra-continental distribution to Frankfurt.' }),
    scenarioStop(902, { code: 'AMS-HUB', name: 'Amsterdam Airport Schiphol', location: 'Amsterdam, Netherlands', type: 'Air Hub', temperature: 'Cool Room', complianceStatus: 'GDP + CEIV Pharma', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '4-5 Hours', laneLabel: 'EU Transfer Hub', facility: 'Tulip Air Cargo', summary: 'AMS-certified GDP cross-dock maintains cold integrity for the short-haul Frankfurt leg.' }),
    scenarioStop(903, { code: 'FRA-HUB', name: 'Frankfurt Airport (FRA)', location: 'Frankfurt, Germany', type: 'Transit Hub', temperature: 'Cold Room', complianceStatus: 'GDP Certified', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '3-4 Hours', laneLabel: 'Import Hub', facility: 'Nordwind Cargo', summary: 'Frankfurt serves as the primary EU pharmaceutical import and Central European distribution gateway.' }),
    scenarioStop(904, { code: 'FRA-DC', name: 'Frankfurt Distribution Center', location: 'Frankfurt, Germany', type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'GDP Certified', riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready', laneLabel: 'Destination', facility: 'Rhenus Healthcare', summary: 'Frankfurt DC provides same-day put-away for Central European hospital supply chains.' }),
  ];

  const lane10Stops = [
    laneAnchorStop(fixedOriginStop, 1001, { summary: 'Origin staging for Paris CDG backup route to Frankfurt.' }),
    scenarioStop(1002, { code: 'CDG-HUB', name: 'Paris Charles de Gaulle Airport', location: 'Paris, France', type: 'Air Hub', temperature: 'Cool Room', complianceStatus: 'GDP Certified', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '3-4 Hours', laneLabel: 'EU Transfer Hub', facility: 'Air France Cargo', summary: 'CDG backup route reduces transit time versus AMS when Amsterdam capacity is constrained.' }),
    scenarioStop(1003, { code: 'FRA-DC', name: 'Frankfurt Distribution Center', location: 'Frankfurt, Germany', type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'GDP Certified', riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready', laneLabel: 'Destination', facility: 'Rhenus Healthcare', summary: 'Arrives Frankfurt DC via CDG with full cold-chain continuity and GDP compliance preserved.' }),
  ];

  const lane11Stops = [
    laneAnchorStop(fixedOriginStop, 1101, { summary: 'Long-haul consignment staged for the Asia-Pacific corridor.' }),
    scenarioStop(1102, { code: 'BRU-AIR', name: 'Brussels Airport (BRU)', location: 'Zaventem, Belgium', type: 'Air Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '8-9 Hours', laneLabel: 'Export Hub', facility: 'Ardennes Air Cargo', summary: 'APAC consignment enters EU export lane with full GDP and TGA documentation.' }),
    scenarioStop(1103, { code: 'DXB-HUB', name: 'Dubai International Airport', location: 'Dubai, UAE', type: 'Transit Hub', temperature: 'Cool Room', complianceStatus: 'GDP + CEIV', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '10-11 Hours', laneLabel: 'APAC Gateway', facility: 'Emirates SkyCargo', summary: 'Dubai SkyCargo serves as the primary APAC gateway with dedicated pharma facilities.' }),
    scenarioStop(1104, { code: 'SIN-HUB', name: 'Singapore Changi Airport', location: 'Singapore', type: 'Transit Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '8-9 Hours', laneLabel: 'Southeast Asia Hub', facility: 'Singapore Airlines Cargo', summary: 'Changi connects the Middle East corridor to Oceania with minimal dwell time.' }),
    scenarioStop(1105, { code: 'SYD-DC', name: 'Sydney Distribution Center', location: 'Sydney, Australia', type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'TGA Compliant', riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready', laneLabel: 'Destination', facility: 'Meridian Supply Chain', summary: 'Sydney DC serves Eastern Australia pharmaceutical hospital networks under TGA cold-chain protocol.' }),
  ];

  const lane12Stops = [
    laneAnchorStop(fixedOriginStop, 1201, { summary: 'Streamlined APAC staging for direct Dubai–Sydney backup route.' }),
    scenarioStop(1202, { code: 'BRU-AIR', name: 'Brussels Airport (BRU)', location: 'Zaventem, Belgium', type: 'Air Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '8-9 Hours', laneLabel: 'Export Hub', facility: 'Nordwind Cargo', summary: 'APAC direct export from Brussels with pre-cleared TGA documentation and faster uplift.' }),
    scenarioStop(1203, { code: 'DXB-HUB', name: 'Dubai International Airport', location: 'Dubai, UAE', type: 'Transit Hub', temperature: 'Cool Room', complianceStatus: 'GDP + CEIV', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '10-11 Hours', laneLabel: 'APAC Gateway', facility: 'Emirates SkyCargo', summary: 'Dubai direct to Sydney reduces total elapsed time by bypassing the Singapore transfer hub.' }),
    scenarioStop(1204, { code: 'SYD-DC', name: 'Sydney Distribution Center', location: 'Sydney, Australia', type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'TGA Compliant', riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready', laneLabel: 'Destination', facility: 'Sigma Healthcare', summary: 'Direct Dubai–Sydney delivery saves approximately 4 hours versus the primary DXB+SIN route.' }),
  ];

  const lane13Stops = [
    laneAnchorStop(fixedOriginStop, 1301, { summary: 'Nordic corridor staging from Brussels pharmaceutical hub.' }),
    scenarioStop(1302, { code: 'AMS-HUB', name: 'Amsterdam Airport Schiphol', location: 'Amsterdam, Netherlands', type: 'Air Hub', temperature: 'Cool Room', complianceStatus: 'GDP + CEIV Pharma', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '3-4 Hours', laneLabel: 'Nordic Gateway', facility: 'Tulip Air Cargo', summary: 'Amsterdam provides direct northbound service to Stockholm with strong SLA coverage.' }),
    scenarioStop(1303, { code: 'ARN-HUB', name: 'Stockholm Arlanda Airport', location: 'Stockholm, Sweden', type: 'Transit Hub', temperature: 'Cold Room', complianceStatus: 'GDP Certified', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '3 Hours', laneLabel: 'Nordic Hub', facility: 'SAS Cargo', summary: 'Arlanda customs clearance is expedited for pre-registered GDP pharma consignments.' }),
    scenarioStop(1304, { code: 'STO-DC', name: 'Stockholm Distribution Center', location: 'Stockholm, Sweden', type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'GDP Certified', riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready', laneLabel: 'Destination', facility: 'Tamro AB', summary: 'Stockholm DC covers the Scandinavian healthcare and hospital pharmacy network under full GDP compliance.' }),
  ];

  const lane14Stops = [
    laneAnchorStop(fixedOriginStop, 1401, { summary: 'Nordic backup route staged for Frankfurt connection to Stockholm.' }),
    scenarioStop(1402, { code: 'FRA-HUB', name: 'Frankfurt Airport (FRA)', location: 'Frankfurt, Germany', type: 'Transit Hub', temperature: 'Cold Room', complianceStatus: 'GDP Certified', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '4-5 Hours', laneLabel: 'EU Transit Hub', facility: 'Nordwind Cargo', summary: 'Frankfurt provides robust northbound connectivity when Amsterdam capacity is constrained.' }),
    scenarioStop(1403, { code: 'ARN-DC', name: 'Stockholm Distribution Center', location: 'Stockholm, Sweden', type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'GDP Certified', riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready', laneLabel: 'Destination', facility: 'Tamro AB', summary: 'Frankfurt backup arrives Stockholm within SLA, approximately +2 hours versus the AMS primary.' }),
  ];

  const lane15Stops = [
    laneAnchorStop(fixedOriginStop, 1501, { summary: 'Emergency Nordic routing staged via Paris and Copenhagen.' }),
    scenarioStop(1502, { code: 'CDG-HUB', name: 'Paris Charles de Gaulle Airport', location: 'Paris, France', type: 'Air Hub', temperature: 'Cool Room', complianceStatus: 'GDP Certified', riskTag: 'Risk Moderate', riskTone: 'warning', leadTime: '4-5 Hours', laneLabel: 'Transit Hub', facility: 'Air France Cargo', summary: 'Emergency Nordic leg via CDG — capacity available but cold-room windows are limited.', alertNote: 'CDG pharma lane has limited cold-room capacity. Monitor uplift windows closely.', planItems: [{ label: 'Plan A - CDG cold-room transfer', detail: 'Time: 4-5 Hours   Mode: Air Hub   Company: Air France Cargo', status: 'Watch', tone: 'warning' }] }),
    scenarioStop(1503, { code: 'CPH-HUB', name: 'Copenhagen Airport (CPH)', location: 'Copenhagen, Denmark', type: 'Transit Hub', temperature: 'Cold Room', complianceStatus: 'GDP Certified', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '3-4 Hours', laneLabel: 'Nordic Relay', facility: 'Scandinavian Airlines Cargo', summary: 'Copenhagen serves as a reliable Nordic relay when direct Stockholm uplift is unavailable.' }),
    scenarioStop(1504, { code: 'ARN-DC', name: 'Stockholm Distribution Center', location: 'Stockholm, Sweden', type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'GDP Certified', riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready', laneLabel: 'Destination', facility: 'Tamro AB', summary: 'Emergency CDG–CPH–ARN route delivers within SLA but with a reduced time buffer.' }),
  ];

  const lane16Stops = [
    laneAnchorStop(fixedOriginStop, 1601, { summary: 'Middle East–India corridor staging for Mumbai delivery.' }),
    scenarioStop(1602, { code: 'BRU-AIR', name: 'Brussels Airport (BRU)', location: 'Zaventem, Belgium', type: 'Air Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '8-9 Hours', laneLabel: 'Export Hub', facility: 'Ardennes Air Cargo', summary: 'India-bound consignment exits EU with CDSCO pre-approval and GDP documentation.' }),
    scenarioStop(1603, { code: 'DXB-HUB', name: 'Dubai International Airport', location: 'Dubai, UAE', type: 'Transit Hub', temperature: 'Cool Room', complianceStatus: 'GDP + CEIV', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '6-7 Hours', laneLabel: 'Middle East Hub', facility: 'Emirates SkyCargo', summary: 'Dubai hub provides reliable India-bound connections with 2x daily Mumbai uplift windows.' }),
    scenarioStop(1604, { code: 'BOM-DC', name: 'Mumbai Distribution Center', location: 'Mumbai, India', type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'CDSCO Certified', riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready', laneLabel: 'Destination', facility: 'Mahindra Logistics', summary: 'Mumbai DC serves Western India pharmaceutical distribution under CDSCO cold-chain protocol.' }),
  ];

  const lane17Stops = [
    laneAnchorStop(fixedOriginStop, 1701, { summary: 'Backup Mumbai routing via Qatar Airways Doha hub.' }),
    scenarioStop(1702, { code: 'BRU-AIR', name: 'Brussels Airport (BRU)', location: 'Zaventem, Belgium', type: 'Air Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '8-9 Hours', laneLabel: 'Export Hub', facility: 'Nordwind Cargo', summary: 'Doha-bound export follows identical EU clearance path as the DXB primary route.' }),
    scenarioStop(1703, { code: 'DOH-HUB', name: 'Hamad International Airport', location: 'Doha, Qatar', type: 'Transit Hub', temperature: 'Cool Room', complianceStatus: 'GDP + CEIV', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '6-8 Hours', laneLabel: 'Middle East Hub', facility: 'Qatar Airways Cargo', summary: 'Doha hub offers a competitive alternative to DXB with strong daily Mumbai flight frequency.' }),
    scenarioStop(1704, { code: 'BOM-DC', name: 'Mumbai Distribution Center', location: 'Mumbai, India', type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'CDSCO Certified', riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready', laneLabel: 'Destination', facility: 'Mahindra Logistics', summary: 'Mumbai DC via Doha — competitive on certain Qatar schedules, arriving slightly ahead of DXB routing.' }),
  ];

  const tone = (stops: LaneStop[]): RiskTone =>
    stops.some((s) => s.riskTone === 'negative') ? 'negative' : stops.some((s) => s.riskTone === 'warning') ? 'warning' : 'positive';

  return [
    { id: 'main', label: 'JFK Primary Route', title: `${originCode} → JFK → ${destinationCode}`, score: '94%', duration: '~36 Hours', tone: tone(mainStops), summary: 'Primary cold-chain lane with active transfer monitoring and live contingency coverage.', groupId: 'group-a', stops: mainStops },
    { id: 'lane-2', label: 'ORD Contingency Route', title: `${originCode} → ORD → ${destinationCode}`, score: '98%', duration: '32.5 Hours', tone: 'positive', summary: 'Chicago fallback route with lower congestion and strong cold-room capacity.', groupId: 'group-a', stops: lane2Stops },
    { id: 'lane-3', label: 'ATL Contingency Route', title: `${originCode} → ATL → ${destinationCode}`, score: '96%', duration: '33.0 Hours', tone: 'positive', summary: 'Atlanta contingency balances travel time with consistent domestic uplift options.', groupId: 'group-a', stops: lane3Stops },
    { id: 'lane-4', label: 'AMS Hub Route', title: `${originCode} → AMS → ORD → ${destinationCode}`, score: '93%', duration: '35.2 Hours', tone: 'positive', summary: 'Dual-hub route adds resilience when primary Brussels transfers tighten.', groupId: 'group-b', stops: lane4Stops },
    { id: 'lane-5', label: 'DFW Transfer Route', title: `${originCode} → DFW → ${destinationCode}`, score: '95%', duration: '34.8 Hours', tone: 'positive', summary: 'Dallas lane keeps westbound recovery options open without direct charter costs.', groupId: 'group-b', stops: lane5Stops },
    { id: 'lane-6', label: 'Direct Charter Route', title: `${originCode} → Direct → ${destinationCode}`, score: '91%', duration: '14.5 Hours', tone: 'warning', summary: 'Premium direct charter for urgent recovery when transfer hubs are constrained.', groupId: 'group-b', stops: lane6Stops },
    { id: 'lane-7', label: 'BOS Primary Route', title: 'BRU → JFK → BOS', score: '95%', duration: '~34 Hours', tone: 'positive', summary: 'Primary Boston corridor routing via JFK, serving the New England biotech and hospital supply chain with full cold-chain coverage.', groupId: 'group-c', stops: lane7Stops },
    { id: 'lane-8', label: 'BOS Direct Route', title: 'BRU → JFK → BOS (Fast Track)', score: '97%', duration: '~30 Hours', tone: 'positive', summary: 'Streamlined Boston backup route with reduced JFK dwell time and pre-cleared FDA customs for faster end-to-end delivery.', groupId: 'group-c', stops: lane8Stops },
    { id: 'lane-9', label: 'FRA via AMS Route', title: 'BRU → AMS → FRA', score: '97%', duration: '~18 Hours', tone: 'positive', summary: 'Primary EU distribution lane via Amsterdam Schiphol. Preferred route for Brussels-to-Frankfurt pharmaceutical deliveries under GDP cold-chain compliance.', groupId: 'group-d', stops: lane9Stops },
    { id: 'lane-10', label: 'FRA via CDG Route', title: 'BRU → CDG → FRA', score: '95%', duration: '~14 Hours', tone: 'positive', summary: 'Faster Frankfurt backup route via Paris CDG. Reduces transit time when Amsterdam capacity or uplift windows are constrained.', groupId: 'group-d', stops: lane10Stops },
    { id: 'lane-11', label: 'SYD via DXB + SIN', title: 'BRU → DXB → SIN → SYD', score: '93%', duration: '~52 Hours', tone: 'positive', summary: 'Long-haul Asia-Pacific primary route via Dubai and Singapore. Full TGA-certified cold-chain coverage for the Australian pharmaceutical distribution network.', groupId: 'group-e', stops: lane11Stops },
    { id: 'lane-12', label: 'SYD via DXB Direct', title: 'BRU → DXB → SYD', score: '91%', duration: '~48 Hours', tone: 'positive', summary: 'Direct Dubai-to-Sydney backup, bypassing Singapore to reduce total transit time by approximately 4 hours on time-critical shipments.', groupId: 'group-e', stops: lane12Stops },
    { id: 'lane-13', label: 'ARN via AMS Route', title: 'BRU → AMS → ARN', score: '96%', duration: '~16 Hours', tone: 'positive', summary: 'Primary Nordic distribution lane via Amsterdam to Stockholm Arlanda. Covers Scandinavian hospital and retail pharmacy networks under GDP compliance.', groupId: 'group-f', stops: lane13Stops },
    { id: 'lane-14', label: 'ARN via FRA Route', title: 'BRU → FRA → ARN', score: '93%', duration: '~18 Hours', tone: 'positive', summary: 'Stockholm backup route via Frankfurt. Available when Amsterdam capacity or northbound uplift windows are constrained.', groupId: 'group-f', stops: lane14Stops },
    { id: 'lane-15', label: 'ARN via CDG + CPH', title: 'BRU → CDG → CPH → ARN', score: '88%', duration: '~22 Hours', tone: 'warning', summary: 'Emergency Stockholm route via Paris and Copenhagen. Longer transit time and limited CDG cold-room capacity — use only when primary and backup routes are unavailable.', groupId: 'group-f', stops: lane15Stops },
    { id: 'lane-16', label: 'BOM via DXB Route', title: 'BRU → DXB → BOM', score: '94%', duration: '~26 Hours', tone: 'positive', summary: 'Primary Mumbai route via Dubai. CDSCO-certified cold-chain corridor for the Indian pharmaceutical market with reliable Emirates SkyCargo uplift.', groupId: 'group-g', stops: lane16Stops },
    { id: 'lane-17', label: 'BOM via DOH Route', title: 'BRU → DOH → BOM', score: '92%', duration: '~24 Hours', tone: 'positive', summary: 'Mumbai backup route via Doha. Qatar Airways cargo frequency makes this a competitive alternative to the DXB primary on several schedules.', groupId: 'group-g', stops: lane17Stops },
  ];
}

export function emptyCustomGroup(id: string, label: string, origin: string, destination: string): CustomGroup {
  return { id, label, origin, destination };
}
