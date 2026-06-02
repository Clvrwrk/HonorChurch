import { useState, useEffect, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { createBrowserClient } from '@supabase/ssr';

interface TicketQRProps {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

type TicketState = 'loading' | 'unauthenticated' | 'ready' | 'scanned' | 'error';

export default function TicketQR({ supabaseUrl, supabaseAnonKey }: TicketQRProps) {
  const [state, setState] = useState<TicketState>('loading');
  const [contactId, setContactId] = useState<string | null>(null);
  const [userName, setUserName] = useState<string>('');
  const [scanTime, setScanTime] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey);

  const qrValue = contactId
    ? `https://honorchurch.org/scan?cid=${contactId}`
    : '';

  const setupRealtimeSubscription = useCallback((cid: string) => {
    const today = new Date().toISOString().split('T')[0];

    const channel = supabase
      .channel('attendance-realtime')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'attendance_logs',
          filter: `contact_id=eq.${cid}`,
        },
        (payload) => {
          const record = payload.new as {
            contact_id: string;
            status: string;
            created_at: string;
          };
          // Only trigger success UI for today's successful scans
          const recordDate = record.created_at?.split('T')[0];
          if (record.status === 'success' && recordDate === today) {
            const time = new Date(record.created_at).toLocaleTimeString('en-US', {
              hour: 'numeric',
              minute: '2-digit',
              hour12: true,
            });
            setScanTime(time);
            setState('scanned');
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  useEffect(() => {
    let cleanup: (() => void) | undefined;

    async function init() {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();

        if (error || !session) {
          setState('unauthenticated');
          return;
        }

        const user = session.user;
        const cid = user.user_metadata?.ghl_contact_id as string | undefined;

        if (!cid) {
          setState('error');
          setErrorMsg('Your account is not linked to a church profile. Please contact the church office.');
          return;
        }

        const firstName = user.user_metadata?.first_name as string | undefined;
        const email = user.email;
        setUserName(firstName || email?.split('@')[0] || 'Member');
        setContactId(cid);
        setState('ready');

        // Check if already scanned today
        const today = new Date().toISOString().split('T')[0];
        const { data: existingLog } = await supabase
          .from('attendance_logs')
          .select('log_id, created_at')
          .eq('contact_id', cid)
          .eq('status', 'success')
          .gte('created_at', `${today}T00:00:00`)
          .lte('created_at', `${today}T23:59:59`)
          .maybeSingle();

        if (existingLog) {
          const time = new Date(existingLog.created_at).toLocaleTimeString('en-US', {
            hour: 'numeric',
            minute: '2-digit',
            hour12: true,
          });
          setScanTime(time);
          setState('scanned');
          return;
        }

        // Set up realtime subscription
        cleanup = setupRealtimeSubscription(cid);
      } catch (err) {
        setState('error');
        setErrorMsg('Something went wrong. Please refresh the page.');
        console.error(err);
      }
    }

    init();
    return () => cleanup?.();
  }, []);

  // ─── Loading State ────────────────────────────────────────────────────────
  if (state === 'loading') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="w-12 h-12 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin" />
        <p className="text-slate-400 text-sm">Loading your ticket...</p>
      </div>
    );
  }

  // ─── Unauthenticated State ────────────────────────────────────────────────
  if (state === 'unauthenticated') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6 px-6 text-center">
        <div className="w-16 h-16 rounded-full bg-slate-800 flex items-center justify-center">
          <svg className="w-8 h-8 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
        </div>
        <div>
          <h2 className="text-white font-semibold text-lg">Sign in to view your ticket</h2>
          <p className="text-slate-400 text-sm mt-1">Use the link from your Sunday morning text message.</p>
        </div>
        <a
          href="/"
          className="text-emerald-400 text-sm hover:text-emerald-300 transition-colors"
        >
          Return to Honor Church →
        </a>
      </div>
    );
  }

  // ─── Error State ─────────────────────────────────────────────────────────
  if (state === 'error') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 px-6 text-center">
        <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center">
          <svg className="w-8 h-8 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <p className="text-red-300 text-sm">{errorMsg}</p>
      </div>
    );
  }

  // ─── Already Scanned / Success State ─────────────────────────────────────
  if (state === 'scanned') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6 px-6 text-center">
        {/* Animated checkmark */}
        <div className="relative w-24 h-24">
          <div className="absolute inset-0 rounded-full bg-emerald-500/20 animate-ping" />
          <div className="relative w-24 h-24 rounded-full bg-emerald-500/10 border-2 border-emerald-500 flex items-center justify-center">
            <svg className="w-12 h-12 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
        </div>

        <div>
          <h2 className="text-white font-bold text-2xl">You're checked in!</h2>
          {scanTime && (
            <p className="text-slate-400 text-sm mt-1">Scanned at {scanTime}</p>
          )}
        </div>

        <div className="bg-slate-800/50 border border-slate-700 rounded-2xl px-6 py-4 w-full max-w-xs">
          <p className="text-slate-300 text-sm">Welcome,</p>
          <p className="text-white font-semibold text-lg">{userName}</p>
          <p className="text-emerald-400 text-xs mt-1 uppercase tracking-wider">Attendance Recorded</p>
        </div>

        <p className="text-slate-500 text-xs max-w-xs">
          Your attendance has been recorded. We're glad you're here today!
        </p>
      </div>
    );
  }

  // ─── Ready State — Show QR Code ───────────────────────────────────────────
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6 px-6">
      {/* Header */}
      <div className="text-center">
        <h2 className="text-white font-bold text-xl">Your Check-In Ticket</h2>
        <p className="text-slate-400 text-sm mt-1">Show this QR code to a staff member</p>
      </div>

      {/* QR Code Card */}
      <div className="bg-white rounded-3xl p-6 shadow-2xl shadow-emerald-500/10">
        <QRCodeSVG
          value={qrValue}
          size={220}
          bgColor="#ffffff"
          fgColor="#0f172a"
          level="M"
          includeMargin={false}
        />
      </div>

      {/* Member info */}
      <div className="text-center">
        <p className="text-slate-300 text-sm">
          Welcome back, <span className="text-white font-semibold">{userName}</span>
        </p>
        <p className="text-slate-500 text-xs mt-1">Waiting for scan...</p>
      </div>

      {/* Live indicator */}
      <div className="flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
        <span className="text-emerald-400 text-xs">Live — updates automatically</span>
      </div>

      {/* Sign out */}
      <button
        onClick={async () => {
          await supabase.auth.signOut();
          window.location.replace('/');
        }}
        className="text-slate-500 text-xs hover:text-slate-400 transition-colors mt-2"
      >
        Sign out
      </button>
    </div>
  );
}
