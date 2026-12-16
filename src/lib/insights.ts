/**
 * GSFC SmartPark — analytics & AI-assisted insights engine.
 *
 * The core engine uses transparent statistical modelling (hourly histograms,
 * 7-day moving averages and ordinary least-squares trend regression) computed
 * from real historical booking records. These are analytics, not "AI magic",
 * and are labelled honestly in the UI as statistical insights.
 *
 * Architecture for future AI enrichment: when `AI_API_KEY` / `AI_API_URL`
 * are configured SERVER-SIDE, `/api/ai/insights` can call an external model
 * to narrate these metrics. The parking system keeps working fully when no AI
 * provider is configured. AI keys are never exposed to the browser.
 */

export interface DailyCount {
  date: string;
  count: number;
}

export interface HourlyCount {
  hour: number;
  count: number;
}

/** Bookings per calendar day (Asia/Kolkata). */
export function bookingsPerDay(
  bookings: { start_at: string }[],
  days = 30
): DailyCount[] {
  const map = new Map<string, number>();
  for (const b of bookings) {
    const d = new Date(b.start_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    map.set(d, (map.get(d) ?? 0) + 1);
  }
  const out: DailyCount[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toLocaleDateString('en-CA', {
      timeZone: 'Asia/Kolkata',
    });
    out.push({ date: d, count: map.get(d) ?? 0 });
  }
  return out;
}

/** Bookings by hour of day (0–23). */
export function bookingsPerHour(bookings: { start_at: string }[]): HourlyCount[] {
  const hours = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: 0 }));
  for (const b of bookings) {
    const h = Number(
      new Date(b.start_at).toLocaleString('en-US', {
        timeZone: 'Asia/Kolkata',
        hour: 'numeric',
        hour12: false,
      })
    );
    if (h >= 0 && h < 24) hours[h].count++;
  }
  return hours;
}

/** Peak-hour identification: top N busiest hours. */
export function peakHours(bookings: { start_at: string }[], topN = 3): HourlyCount[] {
  return [...bookingsPerHour(bookings)]
    .sort((a, b) => b.count - a.count)
    .slice(0, topN)
    .filter((h) => h.count > 0);
}

/**
 * Demand forecast for the next `horizon` days using ordinary least-squares
 * linear regression over daily booking counts. Clearly a statistical model.
 */
export function forecastDemand(
  daily: DailyCount[],
  horizon = 7
): DailyCount[] & { slope: number; intercept: number; trend: string } {
  const n = daily.length;
  if (n < 2) {
    return Object.assign(daily.map(() => ({ date: '', count: 0 })), {
      slope: 0,
      intercept: 0,
      trend: 'insufficient data',
    });
  }

  let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
  daily.forEach((d, i) => {
    sumX += i;
    sumY += d.count;
    sumXY += i * d.count;
    sumXX += i * i;
  });
  const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX || 1);
  const intercept = (sumY - slope * sumX) / n;

  const out: DailyCount[] = [];
  for (let i = 0; i < horizon; i++) {
    const x = n + i;
    const date = new Date(Date.now() + (i + 1) * 86400000).toLocaleDateString('en-CA', {
      timeZone: 'Asia/Kolkata',
    });
    out.push({ date, count: Math.max(0, Math.round(slope * x + intercept)) });
  }

  const trend = slope > 0.15 ? 'rising' : slope < -0.15 ? 'declining' : 'stable';
  return Object.assign(out, { slope, intercept, trend });
}

/** Utilisation = booked slot-hours / available slot-hours over a window. */
export function utilizationRate(
  bookings: { start_at: string; end_at: string }[],
  activeSlots: number,
  windowDays = 7
): number {
  if (activeSlots === 0) return 0;
  const windowHours = windowDays * 24;
  let bookedHours = 0;
  for (const b of bookings) {
    const start = Math.max(new Date(b.start_at).getTime(), Date.now() - windowDays * 86400000);
    const end = Math.min(new Date(b.end_at).getTime(), Date.now());
    if (end > start) bookedHours += (end - start) / 3600000;
  }
  return Math.min(100, Math.round((bookedHours / (activeSlots * windowHours)) * 1000) / 10);
}

/** 7-day moving average series. */
export function movingAverage(daily: DailyCount[], window = 7): DailyCount[] {
  return daily.map((d, i) => {
    const slice = daily.slice(Math.max(0, i - window + 1), i + 1);
    const avg = slice.reduce((s, x) => s + x.count, 0) / slice.length;
    return { date: d.date, count: Math.round(avg * 10) / 10 };
  });
}
