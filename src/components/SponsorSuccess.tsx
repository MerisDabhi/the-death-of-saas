import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

/**
 * Post-payment status. Dodo redirects the buyer back here the instant the card
 * clears, which is usually *before* the webhook has landed — so the honest
 * thing to show first is "placing your card", then flip to confirmed on its own
 * rather than making anyone reload.
 */

/** Roughly a minute of polling. Past that the webhook is late, not lost. */
const POLL_MS = 2000;
const MAX_TRIES = 30;

interface Booking {
  status: 'pending' | 'active' | 'expired' | 'cancelled';
  slot_id: number;
  rail: 'left' | 'right';
  rank: number;
  name: string;
  months: number;
  starts_at: string | null;
  ends_at: string | null;
}

const RANK_WORD: Record<number, string> = { 1: 'top', 2: 'second' };

function positionLabel(b: Booking) {
  return `${b.rail === 'left' ? 'Left' : 'Right'} rail — ${RANK_WORD[b.rank] ?? `#${b.rank}`}`;
}

function day(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-hair py-2.5 last:border-b-0">
      <span className="label">{k}</span>
      <span className="text-right text-[13.5px] font-semibold text-on-surface">{v}</span>
    </div>
  );
}

export default function SponsorSuccess() {
  const [booking, setBooking] = useState<Booking | null>(null);
  const [slow, setSlow] = useState(false);
  const [missing, setMissing] = useState(false);
  const tries = useRef(0);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('b');
    if (!id) {
      setMissing(true);
      return;
    }

    let timer: number | undefined;
    let cancelled = false;

    async function poll() {
      const { data, error } = await supabase.rpc('sponsor_booking_status', { p_id: id });
      if (cancelled) return;

      const row = Array.isArray(data) ? (data[0] as Booking | undefined) : undefined;
      if (!error && row) {
        setBooking(row);
        // `pending` is the only status still waiting on something.
        if (row.status !== 'pending') return;
      }

      tries.current += 1;
      if (tries.current >= MAX_TRIES) {
        setSlow(true);
        return;
      }
      timer = window.setTimeout(poll, POLL_MS);
    }

    poll();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  if (missing) {
    return (
      <div className="rounded-xl border border-hair bg-card p-6">
        <p className="text-[14px] leading-relaxed text-on-surface-variant">
          Your payment went through — this page just did not get a booking reference to look up.
          Your receipt from Dodo Payments is the record; the slot goes live from it either way.
        </p>
      </div>
    );
  }

  const live = booking?.status === 'active';
  const dead = booking?.status === 'cancelled' || booking?.status === 'expired';

  return (
    <div className="flex flex-col gap-4">
      <div
        className={[
          'rounded-xl border p-6',
          live ? 'border-primary/50 bg-primary/[0.06]' : 'border-hair bg-card',
        ].join(' ')}
      >
        <div className="flex items-center gap-2.5">
          {live ? (
            <span className="material-symbols-outlined text-[20px] text-primary">check_circle</span>
          ) : (
            <span className="pulse-dot h-2 w-2 rounded-full bg-primary" />
          )}
          <span className="font-display text-[20px] leading-none text-on-surface">
            {live
              ? 'Your card is live in the rail'
              : dead
                ? 'This booking is not running'
                : 'Placing your card…'}
          </span>
        </div>

        <p className="mt-3 max-w-2xl text-[14px] leading-relaxed text-on-surface-variant">
          {live ? (
            <>
              It is showing on every content page of the archive right now, on screens 1400px and
              wider. Open any page and look at the rail.
            </>
          ) : dead ? (
            <>
              The payment was reversed or the run has ended, so the card is not showing. If that is
              wrong, reply to your Dodo receipt and it gets sorted the same day.
            </>
          ) : slow ? (
            <>
              The payment is confirmed and the booking is recorded — the placement is taking longer
              than usual to flip over. It will go up on its own; no action needed, and your receipt
              is the record.
            </>
          ) : (
            <>
              Payment confirmed. The rail updates within a few seconds — this page is watching for
              it and will say so.
            </>
          )}
        </p>

        {booking && (
          <div className="mt-5 max-w-md">
            <Row k="slot" v={positionLabel(booking)} />
            <Row k="tool" v={booking.name} />
            <Row
              k="run"
              v={booking.months === 1 ? '1 month' : `${booking.months} months`}
            />
            {booking.ends_at && <Row k="until" v={day(booking.ends_at)} />}
          </div>
        )}
      </div>

      {live && (
        <a href="/" className="btn-primary self-start !text-[13px]">
          <span className="material-symbols-outlined text-[16px]">visibility</span>
          See it on the archive
        </a>
      )}
    </div>
  );
}
