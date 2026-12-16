import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Scheduled SMS expiry-confirmation pipeline (Vercel Cron — every minute).
 *
 * Runs the transactional `run_sms_scheduler` PostgreSQL function:
 *  1. expires stale 1-minute slot holds
 *  2. auto-lifts 7-day restrictions past their expiry
 *  3. sends simulated reminder SMS #1 (30 min before booking end)
 *  4. sends simulated reminder SMS #2 (15 min before booking end)
 *  5. applies the 7-day vehicle restriction at end+2 min when the
 *     vacate confirmation is missing or NO
 *  6. marks finished bookings completed
 *
 * This runs on the server — it never depends on a user's browser being open.
 */
export async function GET(request: Request) {
  // Protect the endpoint: Vercel Cron sends Authorization: Bearer <CRON_SECRET>
  const authHeader = request.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.rpc('run_sms_scheduler');
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, result: data });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'scheduler failed' },
      { status: 500 }
    );
  }
}
