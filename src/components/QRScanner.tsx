import { useState, useEffect, useRef, useCallback } from 'react';
import { createBrowserClient } from '@supabase/ssr';

interface QRScannerProps {
  supabaseUrl: string;
  supabaseAnonKey: string;
  edgeFunctionUrl: string;
}

type ScannerState = 'loading' | 'unauthenticated' | 'ready' | 'scanning' | 'processing' | 'success' | 'duplicate' | 'error';

interface ScanResult {
  contactId: string;
  status: 'success' | 'duplicate_rejected' | 'unregistered_rejected';
  message: string;
}

const EVENT_CONTEXTS = [
  // ── Easter 2026 (pinned at top for event week) ──
  { value: 'easter_2026_first_service', label: '🌅 Easter 2026 — 9:00 AM' },
  { value: 'easter_2026_second_service', label: '🌅 Easter 2026 — 11:00 AM' },
  // ── Regular services ──
  { value: 'sunday_main_service', label: 'Sunday Service' },
  { value: 'sunday_second_service', label: 'Sunday 2nd Service' },
  { value: 'midweek_bible_study', label: 'Midweek Bible Study' },
  { value: 'mens_retreat', label: "Men's Retreat" },
  { value: 'womens_retreat', label: "Women's Retreat" },
  { value: 'youth_event', label: 'Youth Event' },
  { value: 'kids_event', label: 'Kids Event' },
  { value: 'special_event', label: 'Special Event' },
];

export default function QRScanner({ supabaseUrl, supabaseAnonKey, edgeFunctionUrl }: QRScannerProps) {
  const [state, setState] = useState<ScannerState>('loading');
  const [eventContext, setEventContext] = useState('sunday_main_service');
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [staffName, setStaffName] = useState('');
  const [scanCount, setScanCount] = useState(0);
  const [accessToken, setAccessToken] = useState<string>('');
  const scannerRef = useRef<HTMLDivElement>(null);
  const html5QrCodeRef = useRef<unknown>(null);
  const processingRef = useRef(false);

  const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey);

  // ─── Auth Check ───────────────────────────────────────────────────────────
  useEffect(() => {
    async function checkAuth() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setState('unauthenticated');
        return;
      }
      const role = session.user?.app_metadata?.role;
      if (role !== 'staff') {
        setState('unauthenticated');
        return;
      }
      const name = session.user?.user_metadata?.first_name
        || session.user?.email?.split('@')[0]
        || 'Staff';
      setStaffName(name);
      setAccessToken(session.access_token);
      setState('ready');
    }
    checkAuth();
  }, []);

  // ─── Process QR Scan ──────────────────────────────────────────────────────
  const processQRScan = useCallback(async (decodedText: string) => {
    if (processingRef.current) return;
    processingRef.current = true;
    setState('processing');

    try {
      // Extract cid from URL: https://honorchurch.org/scan?cid=<contact_id>
      let contactId: string | null = null;
      try {
        const url = new URL(decodedText);
        contactId = url.searchParams.get('cid');
      } catch {
        // Not a URL — treat the raw string as a contact ID
        contactId = decodedText.trim();
      }

      if (!contactId) {
        setScanResult({
          contactId: '',
          status: 'unregistered_rejected',
          message: 'Invalid QR code. No contact ID found.',
        });
        setState('error');
        processingRef.current = false;
        return;
      }

      // POST to Edge Function
      const response = await fetch(edgeFunctionUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          contact_id: contactId,
          event_context: eventContext,
        }),
      });

      const data = await response.json();

      if (response.status === 200) {
        setScanResult({
          contactId,
          status: 'success',
          message: data.message || 'Check-in successful!',
        });
        setScanCount(prev => prev + 1);
        setState('success');
      } else if (response.status === 409) {
        setScanResult({
          contactId,
          status: 'duplicate_rejected',
          message: data.message || 'Already checked in today.',
        });
        setState('duplicate');
      } else {
        setScanResult({
          contactId,
          status: 'unregistered_rejected',
          message: data.error || 'Scan failed. Please try again.',
        });
        setState('error');
      }
    } catch (err) {
      setScanResult({
        contactId: '',
        status: 'unregistered_rejected',
        message: 'Network error. Please check your connection.',
      });
      setState('error');
    }

    // Auto-reset to scanning after 2.5 seconds
    setTimeout(() => {
      processingRef.current = false;
      setState('scanning');
    }, 2500);
  }, [accessToken, eventContext, edgeFunctionUrl]);

  // ─── Start Camera Scanner ─────────────────────────────────────────────────
  const startScanner = useCallback(async () => {
    setState('scanning');
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const scannerId = 'qr-scanner-region';

      if (html5QrCodeRef.current) {
        try {
          await (html5QrCodeRef.current as { stop: () => Promise<void> }).stop();
        } catch { /* ignore */ }
      }

      const html5QrCode = new Html5Qrcode(scannerId);
      html5QrCodeRef.current = html5QrCode;

      await html5QrCode.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 250, height: 250 },
          aspectRatio: 1.0,
        },
        (decodedText: string) => {
          processQRScan(decodedText);
        },
        () => { /* scan failure — ignore */ }
      );
    } catch (err) {
      console.error('Camera error:', err);
      setState('error');
      setScanResult({
        contactId: '',
        status: 'unregistered_rejected',
        message: 'Camera access denied. Please allow camera permissions.',
      });
    }
  }, [processQRScan]);

  // ─── Stop Scanner ─────────────────────────────────────────────────────────
  const stopScanner = useCallback(async () => {
    if (html5QrCodeRef.current) {
      try {
        await (html5QrCodeRef.current as { stop: () => Promise<void> }).stop();
        html5QrCodeRef.current = null;
      } catch { /* ignore */ }
    }
    setState('ready');
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (html5QrCodeRef.current) {
        (html5QrCodeRef.current as { stop: () => Promise<void> }).stop().catch(() => {});
      }
    };
  }, []);

  // ─── Unauthenticated ─────────────────────────────────────────────────────
  if (state === 'unauthenticated') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6 px-6 text-center">
        <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center">
          <svg className="w-8 h-8 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
        </div>
        <div>
          <h2 className="text-white font-semibold text-lg">Staff Access Required</h2>
          <p className="text-slate-400 text-sm mt-1">This scanner is for authorized staff only.</p>
        </div>
        <a
          href="/admin/login"
          className="bg-emerald-500 text-slate-950 font-semibold px-6 py-3 rounded-xl text-sm hover:bg-emerald-400 transition-colors"
        >
          Staff Login
        </a>
      </div>
    );
  }

  // ─── Loading ──────────────────────────────────────────────────────────────
  if (state === 'loading') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="w-12 h-12 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin" />
        <p className="text-slate-400 text-sm">Initializing scanner...</p>
      </div>
    );
  }

  // ─── Main Scanner UI ──────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-4 px-4 py-4 max-w-md mx-auto w-full">
      {/* Staff header */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-slate-400 text-xs uppercase tracking-wider">Logged in as</p>
          <p className="text-white font-semibold">{staffName}</p>
        </div>
        <div className="text-right">
          <p className="text-slate-400 text-xs uppercase tracking-wider">Scans today</p>
          <p className="text-emerald-400 font-bold text-lg">{scanCount}</p>
        </div>
      </div>

      {/* Event Context Selector */}
      <div className="bg-slate-800 border border-slate-700 rounded-2xl p-4">
        <label className="block text-slate-400 text-xs uppercase tracking-wider mb-2">
          Event / Service
        </label>
        <select
          value={eventContext}
          onChange={(e) => setEventContext(e.target.value)}
          disabled={state === 'scanning' || state === 'processing'}
          className="w-full bg-slate-900 border border-slate-600 text-white rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {EVENT_CONTEXTS.map((ctx) => (
            <option key={ctx.value} value={ctx.value}>
              {ctx.label}
            </option>
          ))}
        </select>
      </div>

      {/* Scanner Viewport */}
      <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden">
        {/* Camera region — always rendered so html5-qrcode can mount */}
        <div
          id="qr-scanner-region"
          ref={scannerRef}
          className="w-full aspect-square relative"
          style={{ display: state === 'scanning' || state === 'processing' ? 'block' : 'none' }}
        />

        {/* Ready state placeholder */}
        {(state === 'ready') && (
          <div className="w-full aspect-square flex flex-col items-center justify-center gap-4 bg-slate-900">
            <div className="w-20 h-20 rounded-full bg-slate-800 border-2 border-slate-600 flex items-center justify-center">
              <svg className="w-10 h-10 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </div>
            <p className="text-slate-400 text-sm">Camera is off</p>
          </div>
        )}

        {/* Processing overlay */}
        {state === 'processing' && (
          <div className="absolute inset-0 bg-slate-900/80 flex items-center justify-center z-10">
            <div className="w-10 h-10 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin" />
          </div>
        )}

        {/* Result overlays */}
        {state === 'success' && (
          <div className="w-full aspect-square flex flex-col items-center justify-center gap-3 bg-emerald-500/10">
            <div className="w-20 h-20 rounded-full bg-emerald-500/20 border-2 border-emerald-500 flex items-center justify-center">
              <svg className="w-10 h-10 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <p className="text-emerald-300 font-semibold">Checked In!</p>
            <p className="text-slate-400 text-xs">{scanResult?.contactId}</p>
          </div>
        )}

        {state === 'duplicate' && (
          <div className="w-full aspect-square flex flex-col items-center justify-center gap-3 bg-amber-500/10">
            <div className="w-20 h-20 rounded-full bg-amber-500/20 border-2 border-amber-500 flex items-center justify-center">
              <svg className="w-10 h-10 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
              </svg>
            </div>
            <p className="text-amber-300 font-semibold">Already Checked In</p>
            <p className="text-slate-400 text-xs text-center px-4">{scanResult?.message}</p>
          </div>
        )}

        {state === 'error' && (
          <div className="w-full aspect-square flex flex-col items-center justify-center gap-3 bg-red-500/10">
            <div className="w-20 h-20 rounded-full bg-red-500/20 border-2 border-red-500 flex items-center justify-center">
              <svg className="w-10 h-10 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
            <p className="text-red-300 font-semibold">Scan Failed</p>
            <p className="text-slate-400 text-xs text-center px-4">{scanResult?.message}</p>
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex gap-3">
        {(state === 'ready' || state === 'error') && (
          <button
            onClick={startScanner}
            className="flex-1 bg-emerald-500 text-slate-950 font-bold py-3.5 rounded-2xl text-sm hover:bg-emerald-400 transition-colors flex items-center justify-center gap-2"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
            </svg>
            Start Scanner
          </button>
        )}

        {(state === 'scanning' || state === 'processing') && (
          <button
            onClick={stopScanner}
            className="flex-1 bg-slate-700 text-white font-semibold py-3.5 rounded-2xl text-sm hover:bg-slate-600 transition-colors"
          >
            Stop Scanner
          </button>
        )}
      </div>

      {/* Sign out */}
      <button
        onClick={async () => {
          await stopScanner();
          await supabase.auth.signOut();
          window.location.replace('/admin/login');
        }}
        className="text-slate-500 text-xs hover:text-slate-400 transition-colors text-center py-1"
      >
        Sign out
      </button>
    </div>
  );
}
