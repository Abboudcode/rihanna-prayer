import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Animated, AppState, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View, Vibration,
  Image,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { WEEKDAY_DUAS, DUA_KUMAYL, TAQEEB, RUQYAH, TAQEEB_BY_PRAYER, type DuaPair } from './duas';
import { LIBRARY_DUAS } from './library';
import { CITY_MOSQUES } from './mosques';
import * as Notifications from 'expo-notifications';
import { useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync } from 'expo-audio';
import { WebView } from 'react-native-webview';
import {
  CalculationMethod, CalculationParameters, Coordinates, Madhab,
  PrayerTimes, Qibla, SunnahTimes,
} from 'adhan';

// ---------- Types & constants ----------
type City = { name: string; country: string; lat: number; lng: number };
type MethodKey = 'jafari' | 'tehran' | 'isna';

// Shia azan recordings (bundled, play offline). Source: archive.org "Shia Azan of Different reciters".
const AZANS = [
  { id: 'halawaji', name: 'Abazar Al-Halawaji', detail: 'Shia azan · about 5½ min', source: require('./assets/azan/halawaji.mp3') },
  { id: 'moazenzadeh', name: 'Rahim Moazenzadeh', detail: 'Classic Iranian azan · about 4½ min', source: require('./assets/azan/moazenzadeh.mp3') },
  { id: 'hussaini', name: 'Hussaini', detail: 'Shia azan · about 5 min', source: require('./assets/azan/hussaini.mp3') },
  { id: 'mansouri', name: 'Mansouri', detail: 'Shia azan · about 3½ min', source: require('./assets/azan/mansouri.mp3') },
] as const;
type AzanId = (typeof AZANS)[number]['id'];

// Dua recitations (Abdul Hayy Al Qambar, from duas.org), keyed by JS getDay()
const DUA_FILES: Record<number, any> = {
  0: require('./assets/dua/sunday.mp3'),
  1: require('./assets/dua/monday.mp3'),
  2: require('./assets/dua/tuesday.mp3'),
  3: require('./assets/dua/wednesday.mp3'),
  4: require('./assets/dua/thursday.mp3'),
  5: require('./assets/dua/friday.mp3'),
  6: require('./assets/dua/saturday.mp3'),
};
const KUMAYL_FILE = require('./assets/dua/kumayl.mp3');

const CITIES: City[] = [
  { name: 'Dearborn', country: 'USA', lat: 42.3223, lng: -83.1763 },
  { name: 'Detroit', country: 'USA', lat: 42.3314, lng: -83.0458 },
  { name: 'Chicago', country: 'USA', lat: 41.8781, lng: -87.6298 },
  { name: 'Houston', country: 'USA', lat: 29.7604, lng: -95.3698 },
  { name: 'Los Angeles', country: 'USA', lat: 34.0522, lng: -118.2437 },
  { name: 'Toronto', country: 'Canada', lat: 43.6532, lng: -79.3832 },
  { name: 'London', country: 'UK', lat: 51.5074, lng: -0.1278 },
  { name: 'Beirut', country: 'Lebanon', lat: 33.8938, lng: 35.5018 },
  { name: 'Najaf', country: 'Iraq', lat: 31.9994, lng: 44.3233 },
  { name: 'Karbala', country: 'Iraq', lat: 32.6164, lng: 44.0249 },
  { name: 'Qom', country: 'Iran', lat: 34.6416, lng: 50.8746 },
  { name: 'Tehran', country: 'Iran', lat: 35.6892, lng: 51.3890 },
  { name: 'Mashhad', country: 'Iran', lat: 36.2605, lng: 59.6168 },
  { name: 'Mecca', country: 'Saudi Arabia', lat: 21.4225, lng: 39.8262 },
  { name: 'New York', country: 'USA', lat: 40.7128, lng: -74.006 },
  { name: 'Dallas', country: 'USA', lat: 32.7767, lng: -96.797 },
  { name: 'Montreal', country: 'Canada', lat: 45.5017, lng: -73.5673 },
  { name: 'Vancouver', country: 'Canada', lat: 49.2827, lng: -123.1207 },
  { name: 'Birmingham', country: 'UK', lat: 52.4862, lng: -1.8904 },
  { name: 'Manchester', country: 'UK', lat: 53.4808, lng: -2.2426 },
  { name: 'Baghdad', country: 'Iraq', lat: 33.3152, lng: 44.3661 },
  { name: 'Basra', country: 'Iraq', lat: 30.5085, lng: 47.7804 },
  { name: 'Riyadh', country: 'Saudi Arabia', lat: 24.7136, lng: 46.6753 },
  { name: 'Jeddah', country: 'Saudi Arabia', lat: 21.4858, lng: 39.1925 },
  { name: 'Dubai', country: 'UAE', lat: 25.2048, lng: 55.2708 },
  { name: 'Kuwait City', country: 'Kuwait', lat: 29.3759, lng: 47.9774 },
  { name: 'Manama', country: 'Bahrain', lat: 26.2285, lng: 50.586 },
  { name: 'Doha', country: 'Qatar', lat: 25.2854, lng: 51.531 },
  { name: 'Muscat', country: 'Oman', lat: 23.588, lng: 58.3829 },
  { name: 'Sydney', country: 'Australia', lat: -33.8688, lng: 151.2093 },
  { name: 'Berlin', country: 'Germany', lat: 52.52, lng: 13.405 },
  { name: 'Paris', country: 'France', lat: 48.8566, lng: 2.3522 },
  { name: 'Stockholm', country: 'Sweden', lat: 59.3293, lng: 18.0686 },
  { name: 'Amsterdam', country: 'Netherlands', lat: 52.3676, lng: 4.9041 },
];

const COUNTRIES: string[] = Array.from(new Set(CITIES.map(c => c.country)));

const KAABA = { lat: 21.4225, lng: 39.8262 };

type PrayerKey = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
const PRAYER_LABELS: Record<PrayerKey, { en: string; ar: string }> = {
  fajr: { en: 'Fajr', ar: 'الفجر' },
  sunrise: { en: 'Sunrise', ar: 'الشروق' },
  dhuhr: { en: 'Dhuhr', ar: 'الظهر' },
  asr: { en: 'Asr', ar: 'العصر' },
  maghrib: { en: 'Maghrib', ar: 'المغرب' },
  isha: { en: 'Isha', ar: 'العشاء' },
};
const QADHA_KEYS: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const TASBIH_ITEMS = [
  { key: 'subhanallah', en: 'Subhanallah', ar: 'سُبْحَانَ ٱللَّهِ', target: 33 },
  { key: 'alhamdulillah', en: 'Alhamdulillah', ar: 'ٱلْحَمْدُ لِلَّهِ', target: 33 },
  { key: 'allahu-akbar', en: 'Allahu Akbar', ar: 'ٱللَّهُ أَكْبَرُ', target: 34 },
  { key: 'la-ilaha', en: 'La ilaha illallah', ar: 'لَا إِلَهَ إِلَّا ٱللَّهُ', target: 100 },
  { key: 'salawat', en: 'Salawat', ar: 'ٱللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَآلِ مُحَمَّدٍ', target: 100 },
  { key: 'istighfar', en: 'Astaghfirullah', ar: 'أَسْتَغْفِرُ ٱللَّهَ', target: 100 },
];
const PRAYER_ORDER: PrayerKey[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

// Shia (Twelver) occasions by Hijri month/day
type ShiaEvent = { month: number; day: number; name: string; note: string; kind: 'joy' | 'sad' | 'holy' };
const SHIA_EVENTS: ShiaEvent[] = [
  { month: 1, day: 1, name: 'Islamic New Year', note: 'First day of Muharram', kind: 'holy' },
  { month: 1, day: 9, name: 'Tasua', note: 'Eve of Ashura — the companions of Imam Hussain (as)', kind: 'sad' },
  { month: 1, day: 10, name: 'Ashura', note: 'Martyrdom of Imam Hussain ibn Ali (as) at Karbala', kind: 'sad' },
  { month: 2, day: 20, name: 'Arbaeen', note: '40th day after Ashura — pilgrimage to Karbala', kind: 'sad' },
  { month: 2, day: 28, name: 'Demise of the Prophet (saww)', note: 'Also the martyrdom of Imam Hasan al-Mujtaba (as)', kind: 'sad' },
  { month: 3, day: 17, name: 'Birth of the Prophet (saww)', note: 'Also the birth of Imam Ja‘far al-Sadiq (as)', kind: 'joy' },
  { month: 5, day: 13, name: 'Martyrdom of Fatimah al-Zahra (sa)', note: 'First narration of the date', kind: 'sad' },
  { month: 6, day: 3, name: 'Martyrdom of Fatimah al-Zahra (sa)', note: 'Second narration of the date', kind: 'sad' },
  { month: 7, day: 13, name: 'Birth of Imam Ali ibn Abi Talib (as)', note: 'Born inside the Kaaba in Mecca', kind: 'joy' },
  { month: 7, day: 27, name: 'Mab‘ath', note: 'The Prophet (saww) received the first revelation', kind: 'holy' },
  { month: 8, day: 15, name: 'Birth of Imam al-Mahdi (ajtfs)', note: 'The awaited twelfth Imam', kind: 'joy' },
  { month: 9, day: 19, name: 'Imam Ali (as) is struck', note: 'First possible night of Laylat al-Qadr', kind: 'sad' },
  { month: 9, day: 21, name: 'Martyrdom of Imam Ali (as)', note: 'Second possible night of Laylat al-Qadr', kind: 'sad' },
  { month: 9, day: 23, name: 'Laylat al-Qadr', note: 'The most likely night of decree', kind: 'holy' },
  { month: 10, day: 1, name: 'Eid al-Fitr', note: 'End of the holy month of Ramadan', kind: 'joy' },
  { month: 10, day: 25, name: 'Martyrdom of Imam Ja‘far al-Sadiq (as)', note: 'The sixth Imam', kind: 'sad' },
  { month: 11, day: 11, name: 'Birth of Imam Reza (as)', note: 'The eighth Imam, buried in Mashhad', kind: 'joy' },
  { month: 12, day: 7, name: 'Martyrdom of Imam Muhammad al-Baqir (as)', note: 'The fifth Imam', kind: 'sad' },
  { month: 12, day: 9, name: 'Day of Arafah', note: 'Also the martyrdom of Muslim ibn Aqil (as)', kind: 'holy' },
  { month: 12, day: 10, name: 'Eid al-Adha', note: 'Festival of the sacrifice', kind: 'joy' },
  { month: 12, day: 18, name: 'Eid al-Ghadir', note: 'The Prophet (saww) announced Imam Ali (as) at Ghadir Khumm', kind: 'joy' },
  { month: 12, day: 24, name: 'Eid al-Mubahala', note: 'The event of the mutual invocation', kind: 'joy' },
];

// ---------- Helpers ----------
function getParams(method: MethodKey) {
  if (method === 'isna') {
    const p = CalculationMethod.NorthAmerica(); // ISNA 15°/15° — matches most Dearborn mosque timetables
    p.madhab = Madhab.Shafi;
    return p;
  }
  if (method === 'tehran') {
    const p = CalculationMethod.Tehran();
    p.madhab = Madhab.Shafi;
    return p;
  }
  // Jafari (Ithna Ashari) — Leva Institute, Qom: Fajr 16°, Isha 14°, Maghrib 4°
  const p = new CalculationParameters('Other', 16, 14, 0, 4);
  p.madhab = Madhab.Shafi; // Asr at shadow = length (Shia fiqh)
  return p;
}

function fmtTime(d: Date) {
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
function fmtCountdown(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}
function hijriParts(d: Date): { day: number; month: number; label: string } {
  const parts = new Intl.DateTimeFormat('en-u-ca-islamic', { day: 'numeric', month: 'numeric' }).formatToParts(d);
  const day = Number(parts.find(p => p.type === 'day')?.value ?? 0);
  const month = Number(parts.find(p => p.type === 'month')?.value ?? 0);
  const label = new Intl.DateTimeFormat('en-u-ca-islamic', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  return { day, month, label };
}
function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371, toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
function distanceToKaabaKm(lat: number, lng: number) {
  const R = 6371, toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(KAABA.lat - lat), dLng = toRad(KAABA.lng - lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat)) * Math.cos(toRad(KAABA.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}
function hijriMonthGrid(anchor: Date) {
  let d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  while (hijriParts(d).day !== 1) d = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
  const month = hijriParts(d).month;
  const title = new Intl.DateTimeFormat('en-u-ca-islamic', { month: 'long', year: 'numeric' }).format(d);
  const startWeekday = d.getDay();
  const first = new Date(d);
  const cells: { date: Date; hDay: number; ev?: ShiaEvent }[] = [];
  let cur = new Date(d);
  while (hijriParts(cur).month === month) {
    const h = hijriParts(cur);
    cells.push({ date: new Date(cur), hDay: h.day, ev: SHIA_EVENTS.find(e => e.month === h.month && e.day === h.day) });
    cur = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + 1);
  }
  const last = cells.length ? cells[cells.length - 1].date : first;
  return { title, cells, startWeekday, first, last };
}
function upcomingEvents(from: Date, count = 12) {
  const out: { date: Date; ev: ShiaEvent; inDays: number }[] = [];
  for (let i = 0; i < 400 && out.length < count; i++) {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i);
    const h = hijriParts(d);
    const ev = SHIA_EVENTS.find(e => e.month === h.month && e.day === h.day);
    if (ev) out.push({ date: d, ev, inDays: i });
  }
  return out;
}

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}


function DuaText({ pairs }: { pairs: DuaPair[] }) {
  return (
    <View>
      {pairs.map((p, i) => (
        <View key={i} style={{ marginBottom: 12 }}>
          {!!p.ar && <Text style={styles.duaAr}>{p.ar}</Text>}
          {!!p.en && <Text style={styles.duaEn}>{p.en}</Text>}
        </View>
      ))}
    </View>
  );
}

const NAWAFIL: { name: string; rak: string; when: string }[] = [
  { name: 'Nafilat al-Fajr', rak: "2 rak'ahs", when: 'Before the Fajr prayer' },
  { name: 'Nafilat al-Dhuhr', rak: "8 rak'ahs (4 × 2)", when: 'Before the Dhuhr prayer' },
  { name: 'Nafilat al-Asr', rak: "8 rak'ahs (4 × 2)", when: 'Before the Asr prayer' },
  { name: 'Nafilat al-Maghrib', rak: "4 rak'ahs (2 × 2)", when: 'After the Maghrib prayer' },
  { name: 'Nafilat al-Isha', rak: "2 rak'ahs", when: 'After the Isha prayer, prayed sitting' },
];

// ---------- Learn Salat lessons ----------
// Videos: 'Moments by Raza' Shia beginner series on YouTube (verified 2026-11-21),
// wudu by Sheikh Hamam Nassereddine (Muslim Youth of Windsor, English, Sistani rulings).
const LESSONS: { key: string; title: string; ar: string; rak: string; video: string; videoTitle: string; steps: string[] }[] = [
  {
    key: 'wudu', title: '💧 Wudu', ar: 'الوضوء', rak: 'Do this before every prayer',
    video: 'cG7Z0KViIm0', videoTitle: 'How to do Wudu the Shia way — Sheikh Hamam Nassereddine',
    steps: [
      '1. Make the intention (niyyah) in your heart.',
      '2. Wash your face, from the hairline to the chin.',
      '3. Wash your right arm from the elbow down to the fingertips.',
      '4. Wash your left arm the same way, elbow to fingertips.',
      '5. With the water left on your right hand, wipe the front of your head.',
      '6. Wipe the top of your right foot, then your left foot, with the wet hand — no new water.',
    ],
  },
  {
    key: 'fajr', title: '🌅 Salat al-Fajr', ar: 'صلاة الفجر', rak: "2 rak'ahs · recited aloud",
    video: '1RYHw3an3dw', videoTitle: 'How to Pray Fajr — Shia tutorial for beginners (Moments by Raza)',
    steps: [
      'Stand facing the Qibla, make your intention, and say the opening takbir: Allahu Akbar.',
      "Rak'ah 1: Surah al-Fatiha + another surah, then bow (ruku'), stand, and prostrate twice (sujud) on the turbah.",
      "Rak'ah 2: al-Fatiha + another surah, then raise your hands in qunut and make a short dua, then ruku' and two sujud.",
      'Sit and recite the tashahhud, then the salam — the prayer is complete.',
    ],
  },
  {
    key: 'dhuhr', title: '☀️ Salat al-Dhuhr', ar: 'صلاة الظهر', rak: "4 rak'ahs · recited quietly",
    video: '7HTOYzD2vzk', videoTitle: 'How to Pray Zuhr and Asr — Shia tutorial, 4 rak’ah (Moments by Raza)',
    steps: [
      "Rak'ahs 1–2: like Fajr (al-Fatiha + a surah, qunut in the second), but everything is recited quietly.",
      'After the second rak’ah, sit for the tashahhud, then stand up for the third rak’ah.',
      "Rak'ahs 3–4: al-Fatiha only (or the Tasbihat al-Arba'ah three times), quietly, then ruku' and two sujud.",
      'After the fourth rak’ah: tashahhud and salam.',
    ],
  },
  {
    key: 'asr', title: '🌤️ Salat al-Asr', ar: 'صلاة العصر', rak: "4 rak'ahs · recited quietly",
    video: 'g480OufCElY', videoTitle: 'Dhuhr / Asr prayer walkthrough — pray along (Shia Plus)',
    steps: [
      'Asr is prayed exactly like Dhuhr — 4 rak’ahs, all recited quietly.',
      'Only the intention is different: "I offer Asr prayer, 4 rak’ahs, seeking nearness to Allah."',
      'This video is a walkthrough: put the phone down and pray along with it to practise.',
    ],
  },
  {
    key: 'maghrib', title: '🌇 Salat al-Maghrib', ar: 'صلاة المغرب', rak: "3 rak'ahs · first two aloud",
    video: 'LU-CrEfgPLQ', videoTitle: 'How to Pray Maghrib — step-by-step Shia method (Moments by Raza)',
    steps: [
      "Rak'ahs 1–2: al-Fatiha + a surah, recited aloud, with qunut in the second rak’ah; then sit for the tashahhud.",
      "Rak'ah 3: stand and recite al-Fatiha quietly (or the Tasbihat), then ruku' and two sujud.",
      'Sit for the final tashahhud and the salam.',
    ],
  },
  {
    key: 'isha', title: '🌙 Salat al-Isha', ar: 'صلاة العشاء', rak: "4 rak'ahs · first two aloud",
    video: 'cG3svPO5PJ0', videoTitle: 'How to Pray Isha — step-by-step Shia method (Moments by Raza)',
    steps: [
      "Rak'ahs 1–2: al-Fatiha + a surah, recited aloud, with qunut in the second rak’ah; then the tashahhud.",
      "Rak'ahs 3–4: al-Fatiha only (or the Tasbihat), quietly, then ruku' and two sujud.",
      'After the fourth rak’ah: tashahhud and salam.',
    ],
  },
];

// ---------- App ----------
export default function App() {
  const [tab, setTab] = useState<'prayers' | 'qibla' | 'learn' | 'adia' | 'settings'>('prayers');
  const [openSec, setOpenSec] = useState<string | null>(null);
  const [locCountry, setLocCountry] = useState<string | null>(null);
  const [adiaSec, setAdiaSec] = useState<string | null>(null);
  const [taqeebSub, setTaqeebSub] = useState<string | null>(null);
  const [librarySub, setLibrarySub] = useState<string | null>(null);
  const [qadha, setQadha] = useState<Record<string, number>>({ fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 });
  const [qadhaDone, setQadhaDone] = useState(0);
  const [tasbihKey, setTasbihKey] = useState('subhanallah');
  const [tasbihCount, setTasbihCount] = useState(0);
  const [tasbihRounds, setTasbihRounds] = useState(0);
  const [tasbihTotal, setTasbihTotal] = useState(0);
  const [calAnchor, setCalAnchor] = useState(() => new Date());
  const [heroFlipped, setHeroFlipped] = useState(false);
  const [othersFlipped, setOthersFlipped] = useState(false);
  const heroAnim = useRef(new Animated.Value(0)).current;
  const othersAnim = useRef(new Animated.Value(0)).current;
  const [mosque, setMosque] = useState<{ status: string; list: { name: string; distMi: number; lat: number; lng: number; addr?: string }[] }>({ status: 'idle', list: [] });
  const mosqueKey = useRef('');
  const [learnSec, setLearnSec] = useState<string | null>(null);
  const [city, setCity] = useState<City>(CITIES[0]);
  const [method, setMethod] = useState<MethodKey>('jafari');
  const [azan, setAzan] = useState<Record<PrayerKey, boolean>>({ fajr: true, sunrise: false, dhuhr: true, asr: true, maghrib: true, isha: true });
  const [adjust, setAdjust] = useState<Record<PrayerKey, number>>({ fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 });
  const [azanId, setAzanId] = useState<AzanId>('halawaji');
  const [playingId, setPlayingId] = useState<AzanId | null>(null);
  const player = useAudioPlayer(undefined);
  const playerStatus = useAudioPlayerStatus(player);
  const duaPlayer = useAudioPlayer(undefined);
  const alertPlayer = useAudioPlayer(undefined);
  const alertStatus = useAudioPlayerStatus(alertPlayer);
  const [alertLabel, setAlertLabel] = useState<string | null>(null);
  const autoPlayedRef = useRef<Record<string, boolean>>({});
  const azanIdRef = useRef(azanId);
  azanIdRef.current = azanId;
  const duaStatus = useAudioPlayerStatus(duaPlayer);
  const [duaKey, setDuaKey] = useState<string | null>(null);
  const [now, setNow] = useState(new Date());
  const [heading, setHeading] = useState<number | null>(null);
  const [azanStatus, setAzanStatus] = useState('');
  const loaded = useRef(false);

  // tick every second for the countdown
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // load saved settings
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem('noor-settings');
        if (raw) {
          const s = JSON.parse(raw);
          if (s.city) setCity(s.city);
          if (s.method) setMethod(s.method);
          if (s.azan) setAzan(s.azan);
          if (s.adjust) setAdjust(s.adjust);
          if (s.azanId) setAzanId(s.azanId);
        }
      } catch {}
      try {
        const qraw = await AsyncStorage.getItem('noor-qadha');
        if (qraw) {
          const q = JSON.parse(qraw);
          if (q.counts) setQadha(q.counts);
          if (typeof q.done === 'number') setQadhaDone(q.done);
        }
      } catch {}
      try {
        const traw = await AsyncStorage.getItem('noor-tasbih');
        if (traw) {
          const t = JSON.parse(traw);
          if (t.key) setTasbihKey(t.key);
          if (typeof t.count === 'number') setTasbihCount(t.count);
          if (typeof t.rounds === 'number') setTasbihRounds(t.rounds);
          if (typeof t.total === 'number') setTasbihTotal(t.total);
        }
      } catch {}
      loaded.current = true;
    })();
  }, []);

  // save settings
  useEffect(() => {
    if (!loaded.current) return;
    AsyncStorage.setItem('noor-settings', JSON.stringify({ city, method, azan, adjust, azanId })).catch(() => {});
  }, [city, method, azan, adjust, azanId]);

  // save qadha tracker
  useEffect(() => {
    if (!loaded.current) return;
    AsyncStorage.setItem('noor-qadha', JSON.stringify({ counts: qadha, done: qadhaDone })).catch(() => {});
  }, [qadha, qadhaDone]);

  function qadhaAdd(key: string) { setQadha(q => ({ ...q, [key]: (q[key] || 0) + 1 })); }
  function qadhaPrayed(key: string) {
    if ((qadha[key] || 0) <= 0) return;
    setQadha(q => ({ ...q, [key]: Math.max(0, (q[key] || 0) - 1) }));
    setQadhaDone(d => d + 1);
  }
  function qadhaReset() {
    Alert.alert('Reset qadha counts?', 'All owed counts go back to zero. Your made-up total stays.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', style: 'destructive', onPress: () => setQadha({ fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 }) },
    ]);
  }

  // save tasbih counter
  useEffect(() => {
    if (!loaded.current) return;
    AsyncStorage.setItem('noor-tasbih', JSON.stringify({ key: tasbihKey, count: tasbihCount, rounds: tasbihRounds, total: tasbihTotal })).catch(() => {});
  }, [tasbihKey, tasbihCount, tasbihRounds, tasbihTotal]);

  function tasbihTap() {
    const item = TASBIH_ITEMS.find(t => t.key === tasbihKey) || TASBIH_ITEMS[0];
    const next = tasbihCount + 1;
    setTasbihTotal(t => t + 1);
    if (next >= item.target) {
      setTasbihCount(0);
      setTasbihRounds(r => r + 1);
      Vibration.vibrate(90);
    } else {
      setTasbihCount(next);
    }
  }
  function tasbihReset() { setTasbihCount(0); setTasbihRounds(0); }

  // Flip-card animation: rotate edge-on, swap the face, rotate back.
  function flipCard(anim: Animated.Value, setFlipped: (v: boolean) => void, toBack: boolean, after?: () => void) {
    Animated.timing(anim, { toValue: 90, duration: 150, useNativeDriver: true }).start(() => {
      setFlipped(toBack);
      if (after) after();
      anim.setValue(-90);
      Animated.timing(anim, { toValue: 0, duration: 150, useNativeDriver: true }).start();
    });
  }
  const flipTransform = (anim: Animated.Value) => [{ perspective: 900 }, { rotateY: anim.interpolate({ inputRange: [-90, 0, 90], outputRange: ['-90deg', '0deg', '90deg'] }) }];

  function sortedMosques(pool: { name: string; lat: number; lng: number; addr?: string }[]) {
    const seen = new Set<string>();
    const out: { name: string; distMi: number; lat: number; lng: number; addr?: string }[] = [];
    for (const m of pool) {
      const k = `${m.name}|${m.lat.toFixed(4)},${m.lng.toFixed(4)}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ name: m.name, distMi: haversineKm(city.lat, city.lng, m.lat, m.lng) * 0.621371, lat: m.lat, lng: m.lng, addr: m.addr || '' });
    }
    out.sort((a, b) => a.distMi - b.distMi);
    return out.slice(0, 12);
  }

  async function findMosque() {
    const key = `${city.lat.toFixed(2)},${city.lng.toFixed(2)}`;
    if (mosqueKey.current === key && mosque.status === 'ok') return;
    mosqueKey.current = key;
    // 1) Bundled mosques for preset cities near this location — instant, offline.
    let pool: { name: string; lat: number; lng: number; addr?: string }[] = [];
    for (const c of CITIES) {
      if (haversineKm(city.lat, city.lng, c.lat, c.lng) <= 25) pool = pool.concat(CITY_MOSQUES[c.name] || []);
    }
    let haveList = false;
    if (pool.length) { setMosque({ status: 'ok', list: sortedMosques(pool) }); haveList = true; }
    // 2) Saved list from a previous live lookup.
    if (!haveList) {
      try {
        const raw = await AsyncStorage.getItem('noor-mosque-cache');
        if (raw) {
          const cache = JSON.parse(raw);
          if (cache[key] && cache[key].length) { setMosque({ status: 'ok', list: cache[key] }); haveList = true; }
        }
      } catch {}
    }
    if (mosqueKey.current !== key) return;
    // 3) Live lookup in the background — race several map servers, first good answer wins, and widen the list.
    if (!haveList) setMosque({ status: 'loading', list: [] });
    const q = `[out:json][timeout:15];(node["amenity"="place_of_worship"]["religion"="muslim"](around:25000,${city.lat},${city.lng});way["amenity"="place_of_worship"]["religion"="muslim"](around:25000,${city.lat},${city.lng}););out center tags 40;`;
    const urls = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.nixos.org/api/interpreter'];
    const fetchOne = async (u: string): Promise<any[] | null> => {
      try {
        const ctl = new AbortController();
        const to = setTimeout(() => ctl.abort(), 20000);
        const r = await fetch(u, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'RihannaPrayer/1.0 (mosque lookup)', 'Accept': 'application/json' }, signal: ctl.signal });
        clearTimeout(to);
        const j = await r.json();
        return j.elements || [];
      } catch { return null; }
    };
    const els = await new Promise<any[] | null>(resolve => {
      let pending = urls.length, settled = false;
      urls.forEach(u => fetchOne(u).then(e => {
        if (settled) return;
        if (e) { settled = true; resolve(e); }
        else if (--pending === 0) resolve(null);
      }));
      setTimeout(() => { if (!settled) { settled = true; resolve(null); } }, 22000);
    });
    if (mosqueKey.current !== key) return;
    if (!els) { if (!haveList) setMosque({ status: 'error', list: [] }); return; }
    const livePool = els.map((el: any) => {
      const lat = el.lat ?? el.center?.lat, lng = el.lon ?? el.center?.lon;
      if (lat == null || lng == null) return null;
      return { name: el.tags?.name || 'Mosque (name not listed)', lat, lng, addr: [el.tags?.['addr:housenumber'], el.tags?.['addr:street'], el.tags?.['addr:city']].filter(Boolean).join(' ') };
    }).filter(Boolean);
    const merged = sortedMosques(pool.concat(livePool));
    if (!merged.length) { if (!haveList) setMosque({ status: 'none', list: [] }); return; }
    setMosque({ status: 'ok', list: merged });
    try {
      const raw = await AsyncStorage.getItem('noor-mosque-cache');
      const cache = raw ? JSON.parse(raw) : {};
      cache[key] = merged;
      await AsyncStorage.setItem('noor-mosque-cache', JSON.stringify(cache));
    } catch {}
  }
  function retryMosque() { mosqueKey.current = ''; setMosque({ status: 'loading', list: [] }); findMosque(); }
  function flipHero(toBack: boolean) {
    flipCard(heroAnim, setHeroFlipped, toBack, () => {
      if (toBack && mosqueKey.current !== `${city.lat.toFixed(2)},${city.lng.toFixed(2)}`) findMosque();
    });
  }

  // Warm up the closest-mosque answer in the background so the flip is instant.
  useEffect(() => { findMosque(); }, [city]);

  // Azan alerts run by themselves: turning a switch on is enough. The next
  // 7 days are set right away and renewed every time the app comes to front.
  async function refreshAzan() {
    try {
      let { status } = await Notifications.getPermissionsAsync();
      if (status === 'undetermined') {
        ({ status } = await Notifications.requestPermissionsAsync());
      }
      if (status !== 'granted') {
        setAzanStatus('Azan alerts are off — allow notifications for Rihanna Prayer in iPhone Settings → Notifications.');
        return;
      }
      const n = await doScheduleAzan();
      setAzanStatus(n > 0 ? `Azan alerts are on for ${n} prayer times (next 7 days) — they renew by themselves.` : '');
    } catch {}
  }
  const refreshAzanRef = useRef(refreshAzan);
  refreshAzanRef.current = refreshAzan;

  useEffect(() => {
    if (!loaded.current) return;
    refreshAzanRef.current();
  }, [city, method, azan, adjust]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && loaded.current) refreshAzanRef.current();
    });
    return () => sub.remove();
  }, []);

  // compass — ONLY the phone's own calibrated heading service (true north on
  // iPhone, corrected for magnetic declination). The raw magnetometer fallback
  // used before could mirror the direction (Kaaba shown west of north instead
  // of east of north), so it was removed: no permission = no compass, with a
  // clear button to allow it.
  const headingRef = useRef<number | null>(null);
  const [compassDenied, setCompassDenied] = useState(false);
  const [compassNonce, setCompassNonce] = useState(0);
  const [headingAcc, setHeadingAcc] = useState<number | null>(null);
  useEffect(() => {
    if (tab !== 'qibla') return;
    // fresh start every time the Qibla tab opens: a stale smoothed value from
    // an earlier position made the dial settle on an old direction.
    headingRef.current = null;
    setHeading(null);
    setHeadingAcc(null);
    let alive = true;
    let locSub: Location.LocationSubscription | null = null;
    const smooth = (deg: number) => {
      const prev = headingRef.current;
      let next = deg;
      if (prev !== null) {
        let diff = ((deg - prev + 540) % 360) - 180; // shortest turn
        next = (prev + diff * 0.45 + 360) % 360; // settles fast, still smooth
      }
      headingRef.current = next;
      if (alive) setHeading(next);
    };
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (!alive) return;
        if (status !== 'granted') { setCompassDenied(true); return; }
        setCompassDenied(false);
        locSub = await Location.watchHeadingAsync(h => {
          // accuracy < 0 means iOS has no valid heading right now — skip it
          // instead of drawing a direction the phone itself does not trust.
          if (typeof h.accuracy === 'number' && h.accuracy < 0) return;
          if (alive && typeof h.accuracy === 'number') setHeadingAcc(h.accuracy);
          smooth(h.trueHeading >= 0 ? h.trueHeading : h.magHeading);
        });
      } catch { if (alive) setCompassDenied(true); }
    })();
    return () => { alive = false; locSub?.remove(); };
  }, [tab, compassNonce]);

  // azan playback
  async function togglePlay(id: AzanId) {
    try {
      await setAudioModeAsync({ playsInSilentMode: true });
      if (duaKey) { duaPlayer.pause(); setDuaKey(null); }
      if (playingId === id && playerStatus.playing) { player.pause(); return; }
      const item = AZANS.find(a => a.id === id)!;
      player.replace(item.source);
      player.play();
      setPlayingId(id);
    } catch { Alert.alert('Could not play the azan', 'Try again in a moment.'); }
  }
  useEffect(() => { if (playerStatus.didJustFinish) setPlayingId(null); }, [playerStatus.didJustFinish]);
  useEffect(() => { if (alertStatus.didJustFinish) setAlertLabel(null); }, [alertStatus.didJustFinish]);
  useEffect(() => { if (tab !== 'settings' && playingId) { player.pause(); setPlayingId(null); } }, [tab]);

  // full azan at prayer time: plays by itself when the app is open at (or
  // just after) a toggled prayer's time, and when a prayer notification is tapped
  async function playFullAzan(key: PrayerKey) {
    try {
      await setAudioModeAsync({ playsInSilentMode: true });
      if (playingId) { player.pause(); setPlayingId(null); }
      if (duaKey) { duaPlayer.pause(); setDuaKey(null); }
      const item = AZANS.find(a => a.id === azanIdRef.current) ?? AZANS[0];
      alertPlayer.replace(item.source);
      alertPlayer.play();
      setAlertLabel(PRAYER_LABELS[key].en);
    } catch {}
  }
  const playFullAzanRef = useRef(playFullAzan);
  playFullAzanRef.current = playFullAzan;
  function stopFullAzan() { alertPlayer.pause(); setAlertLabel(null); }

  useEffect(() => {
    if (!loaded.current) return;
    const dayStr = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
    for (const key of PRAYER_ORDER) {
      if (key === 'sunrise' || !azan[key]) continue;
      const t = adjTime(key, times[key] as Date);
      const diff = now.getTime() - t.getTime();
      if (diff >= 0 && diff <= 4 * 60 * 1000) {
        const stamp = `${dayStr}:${key}`;
        if (!autoPlayedRef.current[stamp]) {
          autoPlayedRef.current[stamp] = true;
          playFullAzanRef.current(key);
        }
      }
    }
  }, [now]);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
      const key = resp.notification.request.content.data?.prayer as PrayerKey | undefined;
      if (key && key !== 'sunrise') {
        const d = new Date();
        autoPlayedRef.current[`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}:${key}`] = true;
        playFullAzanRef.current(key);
      }
    });
    return () => sub.remove();
  }, []);

  // dua audio playback (Adia page)
  async function toggleDua(key: string, file: any) {
    try {
      await setAudioModeAsync({ playsInSilentMode: true });
      if (playingId) { player.pause(); setPlayingId(null); }
      if (duaKey === key && duaStatus.playing) { duaPlayer.pause(); return; }
      if (duaKey !== key) { duaPlayer.replace(file); setDuaKey(key); }
      duaPlayer.play();
    } catch { Alert.alert('Could not play the dua', 'Try again in a moment.'); }
  }
  useEffect(() => { if (duaStatus.didJustFinish) setDuaKey(null); }, [duaStatus.didJustFinish]);
  useEffect(() => { if (tab !== 'adia' && duaKey) { duaPlayer.pause(); setDuaKey(null); } }, [tab]);

  const coords = useMemo(() => new Coordinates(city.lat, city.lng), [city]);
  const times = useMemo(() => new PrayerTimes(coords, now, getParams(method)), [coords, method, now.getDate()]);
  const sunnah = useMemo(() => new SunnahTimes(times), [times]);
  const qibla = useMemo(() => Qibla(coords), [coords]);
  const alignedRef = useRef(false);
  useEffect(() => {
    const isAl = heading !== null && Math.abs(((qibla - heading + 540) % 360) - 180) <= 5;
    if (isAl && !alignedRef.current && tab === 'qibla') Vibration.vibrate(180);
    alignedRef.current = isAl;
  }, [heading, qibla, tab]);

  const adjTime = (k: PrayerKey, d: Date) => new Date(d.getTime() + (adjust[k] || 0) * 60000);
  const prayerList = useMemo(() => PRAYER_ORDER.map(k => ({ key: k, time: adjTime(k, times[k] as Date) })), [times, adjust]);

  const next = useMemo(() => {
    const upcoming = prayerList.find(p => p.time.getTime() > now.getTime());
    if (upcoming) return { ...upcoming, tomorrow: false };
    const tomorrowTimes = new PrayerTimes(coords, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), getParams(method));
    return { key: 'fajr' as PrayerKey, time: adjTime('fajr', tomorrowTimes.fajr), tomorrow: true };
  }, [prayerList, now, coords, method]);

  const events = useMemo(() => upcomingEvents(new Date()), []);

  async function useMyLocation() {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { Alert.alert('Location not allowed', 'Pick your city in Settings instead, or allow location in your phone settings.'); return; }
      const pos = await Location.getCurrentPositionAsync({});
      const places = await Location.reverseGeocodeAsync(pos.coords).catch(() => []);
      const name = places[0]?.city || places[0]?.subregion || 'My location';
      setCity({ name, country: places[0]?.country || '', lat: pos.coords.latitude, lng: pos.coords.longitude });
      setTab('prayers');
    } catch { Alert.alert('Could not get location', 'Pick your city in Settings instead.'); }
  }

  async function doScheduleAzan(): Promise<number> {
    await Notifications.cancelAllScheduledNotificationsAsync();
    let count = 0;
    const base = new Date();
    for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
      const date = new Date(base.getFullYear(), base.getMonth(), base.getDate() + dayOffset);
      const pt = new PrayerTimes(coords, date, getParams(method));
      for (const key of PRAYER_ORDER) {
        if (!azan[key]) continue;
        const t = adjTime(key, pt[key] as Date);
        if (t.getTime() <= Date.now()) continue;
        await Notifications.scheduleNotificationAsync({
          content: {
            title: `\u{1F54C} ${PRAYER_LABELS[key].en} — ${fmtTime(t)}`,
            body: key === 'sunrise' ? 'Sunrise — the time for Fajr has ended.' : `It is time for ${PRAYER_LABELS[key].en} prayer in ${city.name}.`,
            sound: `azan_${azanId}.wav`,
            data: { prayer: key },
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: t },
        });
        count++;
      }
    }
    return count;
  }

  const hijri = hijriParts(now);

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Image source={require('./assets/bg-header.jpg')} style={styles.headerBg} resizeMode="cover" />
        <View style={styles.headerInner}>
          <Text style={styles.appName}>Rihanna Prayer</Text>
          <Text style={styles.appSub}>Shia (Jafari) prayer times · مواقيت الصلاة</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {tab === 'prayers' && (
          <>
            <Animated.View style={[styles.card, styles.heroCard, { transform: flipTransform(heroAnim) }]}>
              <Image source={require('./assets/bg-mihrab.jpg')} style={styles.heroBg} />
              {!heroFlipped ? (
                <>
                  <Text style={styles.city}>{city.name}{city.country ? `, ${city.country}` : ''}</Text>
                  <Text style={styles.dateLine}>{now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</Text>
                  <Text style={styles.hijri}>{hijri.label}</Text>
                  <Text style={styles.nextLabel}>Next: {PRAYER_LABELS[next.key].en}  <Text style={styles.arabic}>{PRAYER_LABELS[next.key].ar}</Text>{next.tomorrow ? ' (tomorrow)' : ''}</Text>
                  <Text style={styles.nextTime}>{fmtTime(next.time)}</Text>
                  <Text style={styles.countLabel}>Time countdown</Text>
                  <Text style={styles.countBig}>{fmtCountdown(next.time.getTime() - now.getTime())}</Text>
                  <View style={[styles.switchWrap, { marginTop: 10 }]}>
                    <Text style={styles.azanLabel}>Azan</Text>
                    <Switch value={azan[next.key]} onValueChange={v => setAzan(a => ({ ...a, [next.key]: v }))} trackColor={{ true: '#0B3D2E' }} />
                  </View>
                  <Pressable style={styles.flipBtn} onPress={() => flipHero(true)}>
                    <Text style={styles.flipBtnText}>🕌  Mosques near you — tap to flip</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Text style={styles.cardTitle}>🕌  Mosques near you</Text>
                  {(mosque.status === 'loading' || mosque.status === 'idle') && <Text style={styles.note}>Finding mosques near {city.name}…</Text>}
                  {mosque.status === 'ok' && mosque.list.map((m, i) => (
                    <Pressable key={m.name + m.lat.toFixed(4)} style={[styles.mosqueRow, i === 0 && styles.mosqueRowClosest]} onPress={() => Linking.openURL(`http://maps.apple.com/?ll=${m.lat},${m.lng}&q=${encodeURIComponent(m.name)}`)}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.mosqueRowName}>{m.name}</Text>
                        {i === 0 && <Text style={styles.closestTag}>★ Closest to you</Text>}
                        {!!m.addr && <Text style={styles.note}>{m.addr}</Text>}
                      </View>
                      <Text style={styles.mosqueRowDist}>{m.distMi.toFixed(1)} mi</Text>
                    </Pressable>
                  ))}
                  {mosque.status === 'ok' && <Text style={styles.note}>Tap a mosque to open it in Maps.</Text>}
                  {mosque.status === 'none' && <Text style={styles.note}>No mosques found within 15 miles of {city.name}.</Text>}
                  {mosque.status === 'error' && (
                    <>
                      <Text style={styles.note}>Couldn't load mosques — this needs the internet.</Text>
                      <Pressable style={styles.flipBtn} onPress={retryMosque}><Text style={styles.flipBtnText}>Try again</Text></Pressable>
                    </>
                  )}
                  <Pressable style={styles.flipBtn} onPress={() => flipHero(false)}>
                    <Text style={styles.flipBtnText}>↻  Back to prayer times</Text>
                  </Pressable>
                </>
              )}
            </Animated.View>

            <Animated.View style={[styles.card, styles.othersCard, { transform: flipTransform(othersAnim) }]}>
              {!othersFlipped ? (
                <Pressable style={{ alignItems: 'center' }} onPress={() => flipCard(othersAnim, setOthersFlipped, true)}>
                  <Image source={require('./assets/bg-pattern.jpg')} style={styles.patternBg} />
                  <Text style={styles.cardTitle}>Other prayers</Text>
                  {prayerList.filter(p => next.tomorrow || p.key !== next.key).slice(0, 3).map(p => (
                    <View key={p.key} style={styles.previewRow}>
                      <Text style={styles.previewName}>{PRAYER_LABELS[p.key].en}  <Text style={styles.arabic}>{PRAYER_LABELS[p.key].ar}</Text></Text>
                      <Text style={styles.previewTime}>{fmtTime(p.time)}</Text>
                    </View>
                  ))}
                  <View style={styles.flipBtn}>
                    <Text style={styles.flipBtnText}>🕐  See all of today's times — tap to flip</Text>
                  </View>
                </Pressable>
              ) : (
                <>
              <Text style={styles.cardTitle}>Other prayers</Text>
              {prayerList.filter(p => next.tomorrow || p.key !== next.key).map(p => (
                <View key={p.key} style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.prayerName}>{PRAYER_LABELS[p.key].en}  <Text style={styles.arabic}>{PRAYER_LABELS[p.key].ar}</Text></Text>
                  </View>
                  <Text style={styles.prayerTime}>{fmtTime(p.time)}</Text>
                  <View style={styles.switchWrap}>
                    <Text style={styles.azanLabel}>Azan</Text>
                    <Switch value={azan[p.key]} onValueChange={v => setAzan(a => ({ ...a, [p.key]: v }))} trackColor={{ true: '#0B3D2E' }} />
                  </View>
                </View>
              ))}
              <View style={styles.row}>
                <Text style={styles.prayerName}>Midnight  <Text style={styles.arabic}>منتصف الليل</Text></Text>
                <Text style={styles.prayerTime}>{fmtTime(sunnah.middleOfTheNight)}</Text>
                <View style={styles.switchWrap} />
              </View>
              <Text style={styles.note}>Midnight is the Shia (Jafari) midnight: halfway between Maghrib and Fajr.</Text>
              <Pressable style={styles.flipBtn} onPress={() => flipCard(othersAnim, setOthersFlipped, false)}>
                <Text style={styles.flipBtnText}>↻  Flip back</Text>
              </Pressable>
                </>
              )}
            </Animated.View>

            {!!azanStatus && <Text style={styles.statusText}>{azanStatus}</Text>}
            {alertLabel && (
              <Pressable style={styles.primaryBtn} onPress={stopFullAzan}>
                <Text style={styles.primaryBtnText}>🔊 Azan for {alertLabel} is playing — tap to stop</Text>
              </Pressable>
            )}
            <Pressable style={styles.ghostBtn} onPress={useMyLocation}>
              <Text style={styles.ghostBtnText}>Use my location</Text>
            </Pressable>
          </>
        )}

        {tab === 'qibla' && (
          <>
          <View style={[styles.card, styles.othersCard]}>
            <Image source={require('./assets/kaaba-banner.jpg')} style={styles.kaabaBanner} resizeMode="cover" />
            <Text style={styles.cardTitle}>Qibla — Kaaba Compass</Text>
            <Text style={styles.note}>From {city.name}: the Kaaba is at {qibla.toFixed(1)}°, about {distanceToKaabaKm(city.lat, city.lng).toLocaleString()} km away. Turn until the red needle points straight up at the 🕋.</Text>
            <View style={styles.compassWrap}>
              {(() => {
                const relNeedle = heading === null ? qibla : (((qibla - heading) % 360) + 360) % 360;
                return (
                  <View style={styles.qiblaStage}>
                    <View style={[styles.dial2, { transform: [{ rotate: `${heading === null ? 0 : -heading}deg` }] }]}>
                      {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map(a => (
                        <View key={a} style={[styles.slot, { transform: [{ rotate: `${a}deg` }] }]}>
                          <Text style={styles.degText}>{a}</Text>
                        </View>
                      ))}
                      {[['N', 0], ['E', 90], ['S', 180], ['W', 270]].map(([L, a]) => (
                        <View key={L as string} style={[styles.slotLetter, { transform: [{ rotate: `${a}deg` }] }]}>
                          <Text style={styles.cardinalText}>{L}</Text>
                        </View>
                      ))}
                      <View style={[styles.slotKaaba, { transform: [{ rotate: `${qibla}deg` }] }]}>
                        <View style={styles.kaabaBadge}><Text style={{ fontSize: 21 }}>🕋</Text></View>
                      </View>
                    </View>
                    <Text style={styles.centerKaaba}>🕋</Text>
                    <View style={[styles.needleWrap, { transform: [{ rotate: `${relNeedle}deg` }] }]}>
                      <View style={styles.needleRed} />
                      <View style={styles.needleBlack} />
                    </View>
                    <View style={styles.pin} />
                  </View>
                );
              })()}
              <Text style={styles.kaabaDestText}>🕋 THE KAABA · {distanceToKaabaKm(city.lat, city.lng).toLocaleString()} km · {(distanceToKaabaKm(city.lat, city.lng) * 0.621371).toLocaleString(undefined, { maximumFractionDigits: 0 })} mi</Text>
            </View>
            {compassDenied ? (
              <>
                <Text style={styles.note}>The compass needs location permission for true north — without it the direction can come out mirrored and wrong, so the app will not guess.</Text>
                <Pressable style={styles.primaryBtn} onPress={() => { setCompassDenied(false); setHeading(null); headingRef.current = null; setCompassNonce(n => n + 1); }}>
                  <Text style={styles.primaryBtnText}>Allow location & retry</Text>
                </Pressable>
              </>
            ) : heading === null ? (
              <Text style={styles.note}>Reading your compass… hold the phone flat, away from metal and magnets (cases with magnets disturb it), and move it in a figure-8 to calibrate.</Text>
            ) : (() => {
              const signed = ((qibla - heading + 540) % 360) - 180;
              const diff = Math.abs(signed);
              const aligned = diff <= 5;
              const poor = headingAcc !== null && headingAcc > 25;
              return (
                <>
                  {aligned ? (
                    <View style={styles.alignedBanner}><Text style={styles.alignedBannerText}>✓ You are facing the Qibla 🕋</Text></View>
                  ) : (
                    <Text style={[styles.qiblaReadout, { fontSize: 17 }]}>Turn {signed > 0 ? 'right ➜' : '⬅ left'} by {diff.toFixed(0)}°</Text>
                  )}
                  <Text style={styles.note}>You face {heading.toFixed(0)}° · Qibla is {qibla.toFixed(0)}° NE</Text>
                  {headingAcc !== null && <Text style={styles.note}>Compass accuracy: ±{headingAcc.toFixed(0)}°{poor ? ' — LOW. Wave the phone in a figure-8 and move away from metal, cars and magnetic cases, then tap Restart.' : ''}</Text>}
                  <Pressable style={styles.ghostBtn} onPress={() => setCompassNonce(n => n + 1)}>
                    <Text style={styles.ghostBtnText}>Restart compass</Text>
                  </Pressable>
                </>
              );
            })()}
          </View>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>About the Qibla</Text>
            <Text style={styles.note}>🕋 The Qibla is the direction of the Kaaba in Makkah, measured along the shortest path over the Earth — that is why from North America it points north-east, across the Atlantic.</Text>
            <Text style={styles.note}>🕌 In every mosque, the mihrab — the arch niche in the prayer hall — faces this same direction.</Text>
            <Text style={styles.note}>🤲 One Kaaba, one direction: Shia and Sunni pray toward the same Qibla.</Text>
            <Text style={styles.note}>Tip: the compass reads best outdoors, away from cars, metal and magnetic phone cases.</Text>
          </View>
          </>
        )}

        {tab === 'learn' && (
          <>
            <View style={[styles.card, styles.othersCard]}>
              <Image source={require('./assets/learn-banner.jpg')} style={styles.kaabaBanner} resizeMode="cover" />
              <Text style={styles.cardTitle}>📚 Learn Salat — تعلّم الصلاة</Text>
              <Text style={styles.note}>How to pray, the Shia (Ja'fari) way — a video and the steps for every prayer. Start with Wudu, then Fajr: every prayer is built from the same rak'ah.</Text>
            </View>
            {LESSONS.map(L => (
              <View key={L.key} style={[styles.card, styles.lessonCard]}>
                <Pressable style={styles.secHead} onPress={() => setLearnSec(learnSec === L.key ? null : L.key)}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.secTitle}>{L.title}</Text>
                    <Text style={[styles.secTitle, { textAlign: 'right', marginTop: 2 }]}>{L.ar}</Text>
                  </View>
                  <Text style={styles.secChevron}>{learnSec === L.key ? '▾' : '▸'}</Text>
                </Pressable>
                {learnSec === L.key && (
                  <View style={styles.secBody}>
                    <Text style={[styles.note, { marginBottom: 8 }]}>{L.rak}</Text>
                    <View style={{ height: 215, borderRadius: 10, overflow: 'hidden', marginBottom: 6 }}>
                      <WebView
                        source={{
                          html: '<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"><style>html,body{margin:0;padding:0;background:#000;height:100%}iframe{position:absolute;top:0;left:0;width:100%;height:100%;border:0}</style></head><body><iframe src="https://www.youtube.com/embed/' + L.video + '?rel=0&playsinline=1" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></body></html>',
                          baseUrl: 'https://abboudcode.github.io',
                        }}
                        style={{ flex: 1 }}
                        allowsFullscreenVideo
                        javaScriptEnabled
                        domStorageEnabled
                      />
                    </View>
                    <Text style={[styles.note, { marginBottom: 10 }]}>{L.videoTitle}</Text>
                    {L.steps.map((s, i) => (
                      <Text key={i} style={[styles.learnStep, { marginBottom: 6 }]}>{s}</Text>
                    ))}
                    <Pressable onPress={() => Linking.openURL('https://www.youtube.com/watch?v=' + L.video)}>
                      <Text style={[styles.learnStep, { color: GREEN, fontWeight: '700' }]}>▶ Open in the YouTube app</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            ))}
            <View style={styles.card}>
              <Text style={styles.note}>Videos are on YouTube, so the player needs internet. For detailed rulings, follow the guidance of your Marja'.</Text>
            </View>
          </>
        )}

        {tab === 'adia' && (() => {
          const nowD = new Date();
          const todayDua = WEEKDAY_DUAS[nowD.getDay()];
          const tonightDua = WEEKDAY_DUAS[(nowD.getDay() + 1) % 7];
          const isKumaylNight = nowD.getDay() === 4; // Thursday daytime -> tonight is Laylat al-Jumu'ah
          const todayEvent = events.find(e => e.inDays === 0);
          const sec = (key: string, title: string, ar?: string) => (
            <Pressable style={styles.secHead} onPress={() => setAdiaSec(adiaSec === key ? null : key)}>
              <View style={{ flex: 1 }}>
                <Text style={styles.secTitle}>{title}</Text>
                {ar ? <Text style={[styles.secTitle, { textAlign: 'right', marginTop: 2 }]}>{ar}</Text> : null}
              </View>
              <Text style={styles.secChevron}>{adiaSec === key ? '▾' : '▸'}</Text>
            </Pressable>
          );
          return (
          <View style={[styles.card, styles.othersCard]}>
            <Image source={require('./assets/adia-banner.jpg')} style={styles.kaabaBanner} resizeMode="cover" />
            <Text style={styles.cardTitle}>Adia — أدعية</Text>
            <Text style={styles.note}>Duas and ziyarat of the Ahlul Bayt (a.s.). Tap a title to open it.</Text>

            {sec('today', `🤲  Today's doaa — ${todayDua.name}`)}
            {adiaSec === 'today' && (
              <View style={styles.secBody}>
                <Text style={styles.note}>The dua of Imam Zayn al-Abidin (a.s.) for {todayDua.name}, from Mafatih al-Jinan.</Text>
                <Pressable style={[styles.primaryBtn, { marginBottom: 12 }]} onPress={() => toggleDua('today', DUA_FILES[nowD.getDay()])}>
                  <Text style={styles.primaryBtnText}>{duaKey === 'today' && duaStatus.playing ? '⏸ Pause the audio' : '▶ Listen to the dua'}</Text>
                </Pressable>
                <DuaText pairs={todayDua.pairs} />
                <Text style={styles.note}>Audio recitation: Abdul Hayy Al Qambar (duas.org).</Text>
              </View>
            )}

            {sec('taqeeb', '🕌  Taqeeb al-Salat', 'تعقيب الصلاة')}
            {adiaSec === 'taqeeb' && (
              <View style={styles.secBody}>
                <Text style={styles.note}>Every prayer has its own taqeeb. Tap a prayer to open its invocations — the common taqeeb is said after all of them.</Text>
                {[{ key: 'common', name: 'Common — after every prayer', ar: 'التعقيبات المشتركة' }].concat(TAQEEB_BY_PRAYER.map(p => ({ key: p.key, name: p.name, ar: p.ar }))).map(sp => (
                  <View key={sp.key}>
                    <Pressable style={styles.subHead} onPress={() => setTaqeebSub(taqeebSub === sp.key ? null : sp.key)}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.subTitle}>{sp.name}</Text>
                        <Text style={[styles.subTitle, { textAlign: 'right', marginTop: 1 }]}>{sp.ar}</Text>
                      </View>
                      <Text style={styles.secChevron}>{taqeebSub === sp.key ? '▾' : '▸'}</Text>
                    </Pressable>
                    {taqeebSub === sp.key && (
                      sp.key === 'common' ? (
                        <View>
                          <Text style={styles.note}>It begins with the Tasbih of Fatimah al-Zahra (a.s.), the gift the Prophet (s) gave his daughter: Allahu Akbar 34 times, Alhamdulillah 33 times, Subhanallah 33 times.</Text>
                          <DuaText pairs={TAQEEB} />
                          <Text style={styles.note}>Then, if you can, prostrate in thanks (Sajdat al-Shukr) and say "Shukran lillah" (thanks to Allah) three times.</Text>
                        </View>
                      ) : (
                        <DuaText pairs={(TAQEEB_BY_PRAYER.find(p => p.key === sp.key) as any).pairs} />
                      )
                    )}
                  </View>
                ))}
              </View>
            )}

            {sec('library', '📚  Dua & Ziyarat Library', 'مكتبة الأدعية والزيارات')}
            {adiaSec === 'library' && (
              <View style={styles.secBody}>
                <Text style={styles.note}>The great Shia supplications and ziyarats, in full — Arabic with English. Tap one to open it.</Text>
                {LIBRARY_DUAS.map(sp => (
                  <View key={sp.key}>
                    <Pressable style={styles.subHead} onPress={() => setLibrarySub(librarySub === sp.key ? null : sp.key)}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.subTitle}>{sp.name}</Text>
                        <Text style={[styles.subTitle, { textAlign: 'right', marginTop: 1 }]}>{sp.ar}</Text>
                      </View>
                      <Text style={styles.secChevron}>{librarySub === sp.key ? '▾' : '▸'}</Text>
                    </Pressable>
                    {librarySub === sp.key && (
                      <View>
                        <Text style={styles.note}>{sp.note}</Text>
                        <DuaText pairs={sp.pairs} />
                      </View>
                    )}
                  </View>
                ))}
              </View>
            )}

            {sec('qadha', '📿  Qadha Tracker', 'قضاء الصلوات')}
            {adiaSec === 'qadha' && (
              <View style={styles.secBody}>
                <Text style={styles.note}>Keep count of the prayers you owe. Tap + when you miss one, and − when you make one up — every made-up prayer brings the count down.</Text>
                {QADHA_KEYS.map(k => (
                  <View key={k} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6 }}>
                    <Text style={[styles.subTitle, { flex: 1 }]}>{PRAYER_LABELS[k].en} · {PRAYER_LABELS[k].ar}</Text>
                    <Pressable style={styles.stepBtn} onPress={() => qadhaPrayed(k)}><Text style={styles.stepBtnText}>−</Text></Pressable>
                    <Text style={{ width: 52, textAlign: 'center', fontSize: 18, fontWeight: '700', color: '#0B3D20' }}>{qadha[k] || 0}</Text>
                    <Pressable style={styles.stepBtn} onPress={() => qadhaAdd(k)}><Text style={styles.stepBtnText}>+</Text></Pressable>
                  </View>
                ))}
                <Text style={styles.note}>Total owed: {QADHA_KEYS.reduce((s, k) => s + (qadha[k] || 0), 0)} · Made up so far: {qadhaDone} 🎉</Text>
                <Pressable onPress={qadhaReset}><Text style={{ color: '#B91C1C', marginTop: 10, fontSize: 14 }}>Reset all counts</Text></Pressable>
              </View>
            )}

            {sec('tasbih', '🔢  Tasbih Counter', 'التسبيح')}
            {adiaSec === 'tasbih' && (
              <View style={styles.secBody}>
                <Text style={styles.note}>Pick a dhikr, then tap the big circle for every repetition. It counts a full round for you and buzzes when the round is done — the Tasbih of Fatimah al-Zahra (a.s.) is 34, 33, 33.</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
                  {TASBIH_ITEMS.map(t => (
                    <Pressable key={t.key} onPress={() => { setTasbihKey(t.key); setTasbihCount(0); setTasbihRounds(0); }}
                      style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, borderWidth: 1, borderColor: GREEN, marginRight: 8, marginBottom: 8, backgroundColor: tasbihKey === t.key ? GREEN : 'transparent' }}>
                      <Text style={{ color: tasbihKey === t.key ? '#fff' : GREEN, fontWeight: '700', fontSize: 13 }}>{t.en} · {t.target}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={{ textAlign: 'center', fontSize: 26, color: '#0B3D20', marginTop: 8, lineHeight: 40 }}>{(TASBIH_ITEMS.find(t => t.key === tasbihKey) || TASBIH_ITEMS[0]).ar}</Text>
                <View style={{ alignItems: 'center', marginTop: 10 }}>
                  <Pressable onPress={tasbihTap} style={{ width: 180, height: 180, borderRadius: 90, backgroundColor: '#E2F3E4', borderWidth: 2, borderColor: GREEN, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontSize: 46, fontWeight: '800', color: '#0B3D20' }}>{tasbihCount}</Text>
                    <Text style={{ fontSize: 14, color: '#6B7280' }}>of {(TASBIH_ITEMS.find(t => t.key === tasbihKey) || TASBIH_ITEMS[0]).target}</Text>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: GREEN, marginTop: 4 }}>TAP</Text>
                  </Pressable>
                </View>
                <Text style={styles.note}>Rounds completed: {tasbihRounds} · Total dhikr counted: {tasbihTotal}</Text>
                <Pressable onPress={tasbihReset}><Text style={{ color: '#B91C1C', marginTop: 10, fontSize: 14 }}>Reset counter</Text></Pressable>
              </View>
            )}

            {sec('nawafel', '🌙  Nawafel Salat')}
            {adiaSec === 'nawafel' && (
              <View style={styles.secBody}>
                <Text style={styles.note}>The daily nawafil (mustahab prayers) around the obligatory prayers — 34 rak'ahs in total with the night prayer.</Text>
                {NAWAFIL.map(n => (
                  <View key={n.name} style={styles.row}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.prayerName}>{n.name}</Text>
                      <Text style={styles.note}>{n.when}</Text>
                    </View>
                    <Text style={styles.prayerTime}>{n.rak}</Text>
                  </View>
                ))}
                <Text style={[styles.cardTitle, { fontSize: 15, marginTop: 14 }]}>Salat al-Layl — the Night Prayer (11 rak'ahs)</Text>
                <Text style={styles.note}>Prayed between midnight and Fajr — best in the last part of the night:</Text>
                <Text style={styles.note}>1) Nafilat al-Layl — 8 rak'ahs (4 × 2, prayed like the Fajr prayer).</Text>
                <Text style={styles.note}>2) Salat al-Shaf' — 2 rak'ahs.</Text>
                <Text style={styles.note}>3) Salat al-Witr — 1 rak'ah, with qunut; in it, ask forgiveness for 40 believers, repeat "Al-'Afw" (the Pardon) 300 times, and "Astaghfirullah" 70 times.</Text>
                <Text style={styles.note}>Short on time? Even the Shaf' and Witr alone carry great reward.</Text>
              </View>
            )}

            {sec('tonight', isKumaylNight ? "🌌  Tonight's doaa — Dua Kumayl" : `🌌  Tonight's doaa — ${tonightDua.name}`)}
            {adiaSec === 'tonight' && (
              <View style={styles.secBody}>
                {isKumaylNight ? (
                  <>
                    <Text style={styles.note}>Tonight is Laylat al-Jumu'ah (the eve of Friday) — the night of Dua Kumayl, taught by Imam Ali (a.s.) to his companion Kumayl ibn Ziyad. 'Allamah Majlisi called it the best of all supplications.</Text>
                    <Pressable style={[styles.primaryBtn, { marginBottom: 12 }]} onPress={() => toggleDua('kumayl', KUMAYL_FILE)}>
                      <Text style={styles.primaryBtnText}>{duaKey === 'kumayl' && duaStatus.playing ? '⏸ Pause the audio' : '▶ Listen to Dua Kumayl'}</Text>
                    </Pressable>
                    <DuaText pairs={DUA_KUMAYL} />
                    <Text style={styles.note}>Audio recitation: Abdul Hayy Al Qambar (duas.org).</Text>
                  </>
                ) : (
                  <>
                    <Text style={styles.note}>In the Islamic day, the night comes before the day — tonight belongs to {tonightDua.name}. Here is its dua, the dua of Imam Zayn al-Abidin (a.s.) for {tonightDua.name}.</Text>
                    <Pressable style={[styles.primaryBtn, { marginBottom: 12 }]} onPress={() => toggleDua('tonight', DUA_FILES[(nowD.getDay() + 1) % 7])}>
                      <Text style={styles.primaryBtnText}>{duaKey === 'tonight' && duaStatus.playing ? '⏸ Pause the audio' : '▶ Listen to the dua'}</Text>
                    </Pressable>
                    <DuaText pairs={tonightDua.pairs} />
                    <Text style={styles.note}>Audio recitation: Abdul Hayy Al Qambar (duas.org).</Text>
                  </>
                )}
              </View>
            )}

            {sec('event', "📅  Today's event")}
            {adiaSec === 'event' && (
              <View style={styles.secBody}>
                {todayEvent ? (
                  <View style={styles.eventRow}>
                    <View style={[styles.eventDot, { backgroundColor: todayEvent.ev.kind === 'joy' ? '#1E7B34' : todayEvent.ev.kind === 'sad' ? '#374151' : '#B8860B' }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.eventName}>{todayEvent.ev.name} — TODAY</Text>
                      <Text style={styles.eventNote}>{todayEvent.ev.note}</Text>
                      <Text style={styles.eventDate}>{todayEvent.date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} · {hijriParts(todayEvent.date).label}</Text>
                    </View>
                  </View>
                ) : (
                  <Text style={styles.note}>No special Shia occasion today. The next one:</Text>
                )}
                {events.filter(e => e.inDays > 0).slice(0, todayEvent ? 3 : 4).map(({ date, ev, inDays }, i) => (
                  <View key={i} style={styles.eventRow}>
                    <View style={[styles.eventDot, { backgroundColor: ev.kind === 'joy' ? '#1E7B34' : ev.kind === 'sad' ? '#374151' : '#B8860B' }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.eventName}>{ev.name}</Text>
                      <Text style={styles.eventNote}>{ev.note}</Text>
                      <Text style={styles.eventDate}>{date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} · {hijriParts(date).label}{inDays === 1 ? ' · Tomorrow' : ` · in ${inDays} days`}</Text>
                    </View>
                  </View>
                ))}
                <Text style={styles.note}>Dates follow the lunar Hijri calendar and can shift by a day with moon sighting in your area.</Text>
              </View>
            )}

            {sec('calendar', '🗓️  Hijri Calendar', 'التقويم الهجري')}
            {adiaSec === 'calendar' && (() => {
              const grid = hijriMonthGrid(calAnchor);
              const today = new Date();
              const isToday = (d: Date) => d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate();
              const dotColor = (kind: string) => kind === 'joy' ? '#0E7A40' : kind === 'sad' ? '#7C2D12' : '#B8860B';
              const blanks = Array.from({ length: grid.startWeekday }, (_, i) => i);
              const monthEvents = grid.cells.filter(c => c.ev);
              return (
                <View style={styles.secBody}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                    <Pressable style={styles.stepBtn} onPress={() => setCalAnchor(new Date(grid.first.getFullYear(), grid.first.getMonth(), grid.first.getDate() - 1))}><Text style={styles.stepBtnText}>‹</Text></Pressable>
                    <Text style={[styles.subTitle, { flex: 1, textAlign: 'center' }]}>{grid.title}</Text>
                    <Pressable style={styles.stepBtn} onPress={() => setCalAnchor(new Date(grid.last.getFullYear(), grid.last.getMonth(), grid.last.getDate() + 1))}><Text style={styles.stepBtnText}>›</Text></Pressable>
                  </View>
                  <View style={{ flexDirection: 'row', marginTop: 10 }}>
                    {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(w => (
                      <Text key={w} style={{ width: '14.28%', textAlign: 'center', fontSize: 12, fontWeight: '700', color: '#6B7280' }}>{w}</Text>
                    ))}
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                    {blanks.map(i => <View key={'b' + i} style={{ width: '14.28%', height: 54 }} />)}
                    {grid.cells.map(c => (
                      <View key={c.hDay} style={{ width: '14.28%', height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: isToday(c.date) ? GREEN : 'transparent' }}>
                        <Text style={{ fontSize: 16, fontWeight: '700', color: isToday(c.date) ? '#fff' : '#0B3D20' }}>{c.hDay}</Text>
                        <Text style={{ fontSize: 10, color: isToday(c.date) ? '#D9F0DC' : '#6B7280' }}>{c.date.getDate()}</Text>
                        {c.ev ? <View style={{ width: 6, height: 6, borderRadius: 3, marginTop: 2, backgroundColor: isToday(c.date) ? '#fff' : dotColor(c.ev.kind) }} /> : <View style={{ height: 8 }} />}
                      </View>
                    ))}
                  </View>
                  {monthEvents.length > 0 ? monthEvents.map(c => (
                    <Text key={c.hDay} style={styles.note}>● <Text style={{ fontWeight: '700', color: '#0B3D20' }}>{c.ev!.name}</Text> — {c.hDay} {new Intl.DateTimeFormat('en-u-ca-islamic', { month: 'long' }).format(c.date)} · {c.date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}</Text>
                  )) : <Text style={styles.note}>No occasions this month.</Text>}
                  <Text style={styles.note}>The small number in each box is the Gregorian day. A dot marks a Shia occasion. Dates follow the calculated Hijri calendar — the sighting of the moon can shift an occasion by a day.</Text>
                </View>
              );
            })()}

            {sec('ruqyah', '🛡️  Shia Ruqyah', 'الرقية الشيعية')}
            {adiaSec === 'ruqyah' && (
              <View style={styles.secBody}>
                <Text style={styles.note}>Verses of protection and healing from the Holy Quran, recited morning and evening. Begin with Ayat al-Kursi, then the three Qul surahs — many recite each Qul three times.</Text>
                <Text style={styles.cardTitle}>Ayat al-Kursi (2:255)</Text>
                <DuaText pairs={[RUQYAH.kursi]} />
                {RUQYAH.surahs.map(s => (
                  <View key={s.name}>
                    <Text style={styles.cardTitle}>{s.name}</Text>
                    <DuaText pairs={s.pairs} />
                  </View>
                ))}
              </View>
            )}
          </View>
          );
        })()}

        {tab === 'settings' && (
          <View style={[styles.card, styles.othersCard]}>
            <Image source={require('./assets/settings-banner.jpg')} style={styles.kaabaBanner} resizeMode="cover" />
            <Text style={styles.cardTitle}>Settings</Text>
            <Text style={styles.note}>Tap a title to open it.</Text>

            <Pressable style={styles.secHead} onPress={() => setOpenSec(openSec === 'adjust' ? null : 'adjust')}>
              <Text style={styles.secTitle}>🕐  Adjust prayer time</Text>
              <Text style={styles.secChevron}>{openSec === 'adjust' ? '▾' : '▸'}</Text>
            </Pressable>
            {openSec === 'adjust' && (
              <View style={styles.secBody}>
                <Text style={styles.note}>If your mosque is a few minutes different from the app, adjust each prayer here. Your changes apply everywhere — the list, the countdown and the azan alerts — and they are saved.</Text>
                {PRAYER_ORDER.map(k => (
                  <View key={k} style={styles.row}>
                    <Text style={[styles.prayerName, { flex: 1 }]}>{PRAYER_LABELS[k].en}</Text>
                    <Pressable style={styles.stepBtn} onPress={() => setAdjust(a => ({ ...a, [k]: Math.max(-60, (a[k] || 0) - 1) }))}><Text style={styles.stepBtnText}>−</Text></Pressable>
                    <Text style={styles.adjVal}>{(adjust[k] || 0) > 0 ? `+${adjust[k]}` : adjust[k] || 0}</Text>
                    <Pressable style={styles.stepBtn} onPress={() => setAdjust(a => ({ ...a, [k]: Math.min(60, (a[k] || 0) + 1) }))}><Text style={styles.stepBtnText}>+</Text></Pressable>
                  </View>
                ))}
                <Pressable style={styles.ghostBtn} onPress={() => setAdjust({ fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 })}><Text style={styles.ghostBtnText}>Reset all adjustments to 0</Text></Pressable>
              </View>
            )}

            <Pressable style={styles.secHead} onPress={() => setOpenSec(openSec === 'location' ? null : 'location')}>
              <Text style={styles.secTitle}>📍  Location</Text>
              <Text style={styles.secChevron}>{openSec === 'location' ? '▾' : '▸'}</Text>
            </Pressable>
            {openSec === 'location' && (
              <View style={styles.secBody}>
                <Pressable style={styles.ghostBtn} onPress={useMyLocation}><Text style={styles.ghostBtnText}>Use my location (GPS)</Text></Pressable>
                <Text style={styles.note}>Now: {city.name}, {city.country}. First pick your country, then your city:</Text>
                {locCountry === null ? (
                  COUNTRIES.map(co => (
                    <Pressable key={co} style={[styles.option, city.country === co && styles.optionOn]} onPress={() => setLocCountry(co)}>
                      <Text style={styles.optionTitle}>{co}  ›</Text>
                    </Pressable>
                  ))
                ) : (
                  <>
                    <Pressable style={styles.ghostBtn} onPress={() => setLocCountry(null)}><Text style={styles.ghostBtnText}>‹ All countries</Text></Pressable>
                    {CITIES.filter(c => c.country === locCountry).map(c => (
                      <Pressable key={c.name} style={[styles.option, city.name === c.name && city.lat === c.lat && styles.optionOn]} onPress={() => { setCity(c); setLocCountry(null); }}>
                        <Text style={styles.optionTitle}>{c.name}{city.name === c.name && city.lat === c.lat ? '  ✓' : ''}</Text>
                      </Pressable>
                    ))}
                  </>
                )}
              </View>
            )}

            <Pressable style={styles.secHead} onPress={() => setOpenSec(openSec === 'azan' ? null : 'azan')}>
              <Text style={styles.secTitle}>🔊  Azan</Text>
              <Text style={styles.secChevron}>{openSec === 'azan' ? '▾' : '▸'}</Text>
            </Pressable>
            {openSec === 'azan' && (
              <View style={styles.secBody}>
                <Text style={styles.note}>Tap ▶ Listen to hear a voice right now. Tap "Use this azan" to make it yours; your choice is saved. These are Shia azans (with "Ashhadu anna Aliyyan waliyyullah").</Text>
                {AZANS.map(a => {
                  const isPlaying = playingId === a.id && playerStatus.playing;
                  const isChosen = azanId === a.id;
                  return (
                    <View key={a.id} style={[styles.option, isChosen && styles.optionOn]}>
                      <Text style={styles.optionTitle}>{a.name}{isChosen ? '  ✓ your azan' : ''}</Text>
                      <Text style={styles.note}>{a.detail}</Text>
                      <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                        <Pressable style={styles.primaryBtnSmall} onPress={() => togglePlay(a.id)}>
                          <Text style={styles.primaryBtnText}>{isPlaying ? '⏸ Pause' : '▶ Listen'}</Text>
                        </Pressable>
                        {!isChosen && (
                          <Pressable style={styles.ghostBtnSmall} onPress={() => setAzanId(a.id)}>
                            <Text style={styles.ghostBtnText}>Use this azan</Text>
                          </Pressable>
                        )}
                      </View>
                    </View>
                  );
                })}
                <Text style={styles.note}>While the app is open, your chosen azan plays in full. With the app closed, prayer-time alerts use the phone's notification sound in this Expo Go test — your chosen azan sounding automatically at prayer time comes with the real installed build.</Text>
              </View>
            )}

            <Pressable style={styles.secHead} onPress={() => setOpenSec(openSec === 'method' ? null : 'method')}>
              <Text style={styles.secTitle}>🧮  Calculation method</Text>
              <Text style={styles.secChevron}>{openSec === 'method' ? '▾' : '▸'}</Text>
            </Pressable>
            {openSec === 'method' && (
              <View style={styles.secBody}>
                <Pressable style={[styles.option, method === 'jafari' && styles.optionOn]} onPress={() => setMethod('jafari')}>
                  <Text style={styles.optionTitle}>Jafari (Ithna Ashari) — Leva Institute, Qom</Text>
                  <Text style={styles.note}>Fajr 16°, Maghrib 4°, Isha 14°. The standard Shia method. (Default)</Text>
                </Pressable>
                <Pressable style={[styles.option, method === 'tehran' && styles.optionOn]} onPress={() => setMethod('tehran')}>
                  <Text style={styles.optionTitle}>Tehran — Institute of Geophysics</Text>
                  <Text style={styles.note}>Fajr 17.7°, Maghrib 4.5°, Isha 14°. Used in Iran.</Text>
                </Pressable>
                <Pressable style={[styles.option, method === 'isna' && styles.optionOn]} onPress={() => setMethod('isna')}>
                  <Text style={styles.optionTitle}>ISNA — North America</Text>
                  <Text style={styles.note}>Fajr 15°, Isha 15°, Maghrib at sunset. This matches most Dearborn mosque timetables. If your mosque's clock is what you follow, pick this one.</Text>
                </Pressable>
                <Text style={styles.note}>Asr is calculated the Shia way (shadow equal to the object).</Text>
              </View>
            )}

            <Text style={styles.note}>Rihanna Prayer — Jafari prayer times, azan, Qibla compass, and the a'maal and occasions of the Ahlul Bayt (a.s.).</Text>
          </View>
        )}
      </ScrollView>

      <View style={styles.tabBar}>
        {([['prayers', 'Prayers'], ['qibla', 'Qibla'], ['learn', 'Learn'], ['adia', 'Adia'], ['settings', 'Settings']] as const).map(([k, label]) => (
          <Pressable key={k} style={styles.tab} onPress={() => setTab(k)}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.tabText, tab === k && styles.tabTextOn]}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

// ---------- Styles ----------
const GREEN = '#0E7A40';
const GOLD = '#B8860B';
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F1F8EC' },
  heroBg: { position: 'absolute', top: 0, left: 0, width: '100%', aspectRatio: 1080 / 1920, opacity: 0.5 },
  othersCard: { borderColor: '#B8860B', borderWidth: 1.5, overflow: 'hidden' },
  patternBg: { position: 'absolute', top: 0, left: 0, width: '100%', aspectRatio: 1120 / 2240, opacity: 0.3 },
  previewRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%', paddingVertical: 8, paddingHorizontal: 4, borderBottomWidth: 1, borderColor: '#E3EFE0' },
  previewName: { fontSize: 16, fontWeight: '600', color: '#0B3D20' },
  previewTime: { fontSize: 16, fontWeight: '700', color: GREEN },
  alignedBanner: { backgroundColor: '#D9F0DC', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, alignItems: 'center', marginTop: 10, width: '100%' },
  alignedBannerText: { color: '#1E7B34', fontSize: 18, fontWeight: '800' },
  kaabaBanner: { width: '100%', height: 150, borderRadius: 10, marginBottom: 12 },
  lessonCard: { borderLeftWidth: 4, borderLeftColor: GREEN },
  header: { backgroundColor: GREEN, borderBottomWidth: 1, borderBottomColor: '#095C2E', overflow: 'hidden' },
  headerBg: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' },
  headerInner: { paddingTop: 56, paddingBottom: 18, paddingHorizontal: 20 },
  appName: { color: '#fff', fontSize: 26, fontWeight: '700' },
  appSub: { color: '#D8F3DC', fontSize: 14, marginTop: 2 },
  body: { padding: 16, paddingBottom: 28, gap: 14 },
  card: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#D8E8CF', padding: 16 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: '#111827', marginBottom: 8 },
  secHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#E2F3E4', borderWidth: 1, borderColor: '#9ED3A8', borderRadius: 12, paddingVertical: 15, paddingHorizontal: 14, marginTop: 10 },
  secTitle: { fontSize: 17, fontWeight: '700', color: '#0B3D20' },
  subHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#9ED3A8', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12, marginTop: 8 },
  subTitle: { fontSize: 16, fontWeight: '700', color: '#0B3D20' },
  secChevron: { fontSize: 18, color: GREEN, fontWeight: '800' },
  secBody: { paddingTop: 6, paddingBottom: 4 },
  duaAr: { fontSize: 21, lineHeight: 37, textAlign: 'right', color: '#111827', fontWeight: '500' },
  duaEn: { fontSize: 14, lineHeight: 21, color: '#4B5563', marginTop: 2 },
  city: { fontSize: 20, fontWeight: '700', color: '#111827' },
  dateLine: { color: '#4B5563', marginTop: 2 },
  hijri: { color: GOLD, fontWeight: '600', marginTop: 2 },
  heroCard: { backgroundColor: '#E2F3E4', borderColor: '#B8860B', borderWidth: 1.5, alignItems: 'center', overflow: 'hidden' },
  nextLabel: { color: '#1E5631', fontSize: 17, fontWeight: '600', marginTop: 12 },
  nextTime: { color: '#0B3D20', fontSize: 38, fontWeight: '800', marginTop: 2 },
  countLabel: { color: '#1E5631', fontSize: 13, marginTop: 10 },
  countBig: { color: '#0B3D20', fontSize: 42, fontWeight: '800' },
  flipBtn: { marginTop: 12, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, borderWidth: 1, borderColor: GREEN, alignSelf: 'center' },
  flipBtnText: { color: GREEN, fontWeight: '700', fontSize: 13 },
  mosqueName: { fontSize: 21, fontWeight: '800', color: '#0B3D20', textAlign: 'center', marginTop: 8 },
  mosqueDist: { fontSize: 16, color: '#1E5631', fontWeight: '600', marginTop: 4 },
  mosqueRow: { flexDirection: 'row', alignItems: 'center', width: '100%', paddingVertical: 10, borderBottomWidth: 1, borderColor: '#CDE8D2' },
  mosqueRowClosest: { backgroundColor: '#D9F0DC', borderRadius: 10, paddingHorizontal: 8, borderBottomWidth: 0 },
  mosqueRowName: { fontSize: 16, fontWeight: '700', color: '#0B3D20' },
  mosqueRowDist: { fontSize: 15, fontWeight: '700', color: GREEN, marginLeft: 10 },
  closestTag: { color: '#8A6D00', fontSize: 12, fontWeight: '700', marginTop: 1 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#EEF0EC' },
  rowNext: { backgroundColor: '#EAF6E2', borderRadius: 8, paddingHorizontal: 8 },
  prayerName: { fontSize: 16, color: '#111827', fontWeight: '500' },
  prayerNameNext: { color: GREEN, fontWeight: '700' },
  arabic: { color: '#6B7280' },
  prayerTime: { fontSize: 16, color: '#111827', fontVariant: ['tabular-nums'] },
  switchWrap: { width: 92, alignItems: 'flex-end' },
  azanLabel: { fontSize: 10, color: '#6B7280', marginRight: 8 },
  note: { color: '#6B7280', fontSize: 13, lineHeight: 18, marginTop: 8 },
  learnStep: { color: '#374151', fontSize: 14.5, lineHeight: 21 },
  primaryBtn: { backgroundColor: GREEN, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  primaryBtnSmall: { backgroundColor: GREEN, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 18, alignItems: 'center' },
  ghostBtnSmall: { borderWidth: 1, borderColor: GREEN, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 18, alignItems: 'center' },
  stepBtn: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: GREEN, alignItems: 'center', justifyContent: 'center' },
  stepBtnText: { color: GREEN, fontSize: 20, fontWeight: '700' },
  adjVal: { width: 44, textAlign: 'center', fontSize: 16, fontWeight: '700', color: '#111827' },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  ghostBtn: { borderWidth: 1, borderColor: GREEN, borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginTop: 4 },
  ghostBtnText: { color: GREEN, fontWeight: '600' },
  statusText: { color: '#374151', fontSize: 13, textAlign: 'center' },
  compassWrap: { alignItems: 'center', marginVertical: 10 },
  kaabaDestText: { fontSize: 13, fontWeight: '700', color: '#0B3D20', letterSpacing: 1, marginTop: 10 },
  qiblaStage: { width: 300, height: 300, alignItems: 'center', justifyContent: 'center' },
  dial2: { width: 300, height: 300, borderRadius: 150, borderWidth: 3, borderColor: '#C9A227', backgroundColor: '#F4FAEF', position: 'absolute', overflow: 'hidden' },
  slot: { position: 'absolute', width: 300, height: 300, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 7 },
  degText: { fontSize: 11, color: '#4B5563', fontWeight: '600' },
  slotLetter: { position: 'absolute', width: 300, height: 300, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 24 },
  cardinalText: { fontSize: 21, fontWeight: '800', color: GREEN },
  slotKaaba: { position: 'absolute', width: 300, height: 300, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 40 },
  kaabaBadge: { backgroundColor: '#fff', borderWidth: 2, borderColor: '#C9A227', borderRadius: 17, paddingHorizontal: 4, paddingVertical: 2 },
  centerKaaba: { position: 'absolute', fontSize: 62 },
  needleWrap: { position: 'absolute', width: 300, height: 300, alignItems: 'center' },
  needleRed: { position: 'absolute', top: 20, width: 0, height: 0, borderLeftWidth: 11, borderRightWidth: 11, borderBottomWidth: 130, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: '#D92323' },
  needleBlack: { position: 'absolute', top: 150, width: 0, height: 0, borderLeftWidth: 9, borderRightWidth: 9, borderTopWidth: 112, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#1F2937' },
  pin: { position: 'absolute', width: 18, height: 18, borderRadius: 9, backgroundColor: '#C9A227', borderWidth: 2, borderColor: '#fff' },
  topMarker: { fontSize: 20, color: '#B91C1C', marginBottom: -6, zIndex: 2 },
  compass: { width: 260, height: 260, borderRadius: 130, borderWidth: 2, borderColor: GREEN, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F4FAEF', overflow: 'hidden' },
  dial: { width: 260, height: 260, position: 'absolute' },
  mark: { position: 'absolute', fontWeight: '700', color: '#374151' },
  kaabaSlot: { position: 'absolute', width: 260, height: 260, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 26 },
  kaabaIcon: { fontSize: 30 },
  centerDot: { position: 'absolute', fontSize: 22, color: GOLD },
  qiblaReadout: { textAlign: 'center', fontWeight: '600', color: '#111827' },
  eventRow: { flexDirection: 'row', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#EEF0EC' },
  eventDot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  eventName: { fontSize: 15, fontWeight: '600', color: '#111827' },
  eventNote: { color: '#4B5563', fontSize: 13, marginTop: 1 },
  eventDate: { color: GOLD, fontSize: 12, fontWeight: '600', marginTop: 2 },
  option: { borderWidth: 1, borderColor: '#E2E6E0', borderRadius: 10, padding: 12, marginTop: 8 },
  optionOn: { borderColor: GREEN, backgroundColor: '#EAF6E2' },
  optionTitle: { fontSize: 15, fontWeight: '600', color: '#111827' },
  tabBar: { flexDirection: 'row', backgroundColor: '#E2F3E4', borderTopWidth: 1, borderTopColor: '#9ED3A8', paddingBottom: 22, paddingTop: 8, paddingHorizontal: 12 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 6 },
  tabText: { color: '#6B7280', fontWeight: '600', fontSize: 15 },
  tabTextOn: { color: GREEN, fontWeight: '800' },
});
