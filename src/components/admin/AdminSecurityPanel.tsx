import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  adminFetch,
  refreshAdminServerSession,
  type SecurityAuditEventClient,
} from '../../services/adminAuthService';

interface OverviewStats {
  adminEmail: string;
  role: string;
  sessionExpiresAt: number;
  idleExpiresAt: number;
  activeAdminSessions: number;
  activeLockouts: number;
  blockedAttemptsCount: number;
  gatewayConfigured: boolean;
  webhookConfigured: boolean;
}

type LogFilter = 'ALL' | '403' | '401' | '429' | 'AUTH';

export function AdminSecurityPanel({
  onSessionUpdated,
}: {
  onSessionUpdated?: (expiresAt: number, idleExpiresAt: number) => void;
}) {
  const { showToast } = useStore();
  const [overview, setOverview] = useState<OverviewStats | null>(null);
  const [logs, setLogs] = useState<SecurityAuditEventClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<LogFilter>('ALL');
  const [refreshingSession, setRefreshingSession] = useState(false);

  const loadSecurityData = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, logRes] = await Promise.all([
        adminFetch('/api/admin/overview', { method: 'GET' }),
        adminFetch('/api/admin/security-logs', { method: 'GET' }),
      ]);
      if (ovRes.ok) {
        const ovData = (await ovRes.json()) as OverviewStats;
        setOverview(ovData);
      }
      if (logRes.ok) {
        const logData = (await logRes.json()) as { logs?: SecurityAuditEventClient[] };
        setLogs(Array.isArray(logData.logs) ? logData.logs : []);
      }
    } catch {
      showToast('Failed to load server security audit telemetry.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadSecurityData();
  }, [loadSecurityData]);

  const handleExtendSession = async () => {
    setRefreshingSession(true);
    try {
      const res = await refreshAdminServerSession();
      if (res.ok && res.expiresAt && res.idleExpiresAt) {
        onSessionUpdated?.(res.expiresAt, res.idleExpiresAt);
        await loadSecurityData();
        showToast('Administrator idle session timeout extended.', 'success');
      } else {
        showToast('Unable to extend session. Please re-authenticate.', 'error');
      }
    } finally {
      setRefreshingSession(false);
    }
  };

  const filteredLogs = useMemo(() => {
    return logs.filter((ev) => {
      if (filter === 'ALL') return true;
      if (filter === '403') return ev.statusCode === 403;
      if (filter === '401') return ev.statusCode === 401;
      if (filter === '429') return ev.statusCode === 429;
      return (
        ev.eventType === 'admin_login_success' ||
        ev.eventType === 'admin_logout' ||
        ev.eventType === 'admin_password_reset_requested'
      );
    });
  }, [logs, filter]);

  const formatDateTime = (val?: number | string) => {
    if (!val) return '—';
    return new Date(val).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#151515]">
            Security, RBAC &amp; Audit Logs
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Server-side Firebase token verification, HTTP 401/403 enforcement, login rate limiting, and session expiration controls.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={refreshingSession}
            onClick={() => void handleExtendSession()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#E8E8E8] bg-white hover:bg-[#F7F7F7] text-xs font-semibold rounded-lg"
          >
            <Clock className="w-3.5 h-3.5 text-[#B5122A]" />
            <span>{refreshingSession ? 'Extending...' : 'Extend Session'}</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadSecurityData()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#151515] hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Logs</span>
          </button>
        </div>
      </div>

      {/* Security KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E8E8E8] rounded-xl p-4 space-y-1">
          <p className="text-xs text-zinc-500">Verified Server Role</p>
          <p className="font-display text-lg font-bold text-emerald-700 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            <span>{overview?.role || 'ADMIN'}</span>
          </p>
          <p className="text-[11px] text-zinc-500 truncate">{overview?.adminEmail || '—'}</p>
        </div>

        <div className="bg-white border border-[#E8E8E8] rounded-xl p-4 space-y-1">
          <p className="text-xs text-zinc-500">Blocked / Unauthorized (401/403/429)</p>
          <p className="font-display text-xl font-bold tabular-nums text-[#B5122A]">
            {overview?.blockedAttemptsCount ?? 0}
          </p>
          <p className="text-[11px] text-zinc-500">
            Active lockouts: {overview?.activeLockouts ?? 0}
          </p>
        </div>

        <div className="bg-white border border-[#E8E8E8] rounded-xl p-4 space-y-1">
          <p className="text-xs text-zinc-500">Idle Timeout / Max Expiry</p>
          <p className="font-mono text-xs font-bold text-[#151515] mt-1">
            {formatDateTime(overview?.idleExpiresAt)}
          </p>
          <p className="text-[11px] text-zinc-500">
            Max: {formatDateTime(overview?.sessionExpiresAt)}
          </p>
        </div>

        <div className="bg-white border border-[#E8E8E8] rounded-xl p-4 space-y-1">
          <p className="text-xs text-zinc-500">Secret Boundary Isolation</p>
          <p className="text-xs font-bold text-emerald-700 flex items-center gap-1.5 mt-1">
            <Lock className="w-3.5 h-3.5" />
            <span>Server-Only Keys Enforced</span>
          </p>
          <p className="text-[11px] text-zinc-500">
            Gateway: {overview?.gatewayConfigured ? 'Configured' : 'Pending'} · Webhook:{' '}
            {overview?.webhookConfigured ? 'Configured' : 'Pending'}
          </p>
        </div>
      </div>

      {/* Safeguards Checklist */}
      <div className="bg-white border border-[#E8E8E8] rounded-2xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-[#151515]">HTTP 401 &amp; 403 Route Protection</p>
            <p className="text-zinc-500 mt-0.5">
              Server rejects unauthenticated callers (401) and non-admin customers (403) on all admin routes and APIs.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-[#151515]">Public Admin Signup Disabled</p>
            <p className="text-zinc-500 mt-0.5">
              Self-registration, client role tampering, and privilege escalation are blocked across API and Firestore rules.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-[#151515]">Credential-Safe Audit Logging</p>
            <p className="text-zinc-500 mt-0.5">
              Passwords, tokens, cookies, and API keys are never written to security logs.
            </p>
          </div>
        </div>
      </div>

      {/* Audit Logs Table */}
      <div className="bg-white border border-[#E8E8E8] rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E8E8E8] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#B5122A]" />
            <h3 className="font-display text-sm font-bold text-[#151515]">
              Suspicious Access &amp; Auth Audit Trail
            </h3>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['ALL', 'All Events'],
                ['403', '403 Forbidden'],
                ['401', '401 Unauthenticated'],
                ['429', '429 Rate Limited'],
                ['AUTH', 'Logins & Logouts'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`px-3 py-1.5 text-[11px] font-semibold rounded-lg transition-colors ${
                  filter === id
                    ? 'bg-[#B5122A] text-white'
                    : 'bg-[#F7F7F7] text-zinc-700 hover:bg-[#E8E8E8]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-500">
            No matching security audit events recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F7F7] text-zinc-600 font-semibold border-b border-[#E8E8E8]">
                <tr>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Event</th>
                  <th className="py-3 px-4">Endpoint / Route</th>
                  <th className="py-3 px-4">Actor / IP</th>
                  <th className="py-3 px-4">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E8E8]">
                {filteredLogs.map((ev) => (
                  <tr key={ev.id} className="hover:bg-[#F7F7F7]/60">
                    <td className="py-3 px-4 whitespace-nowrap text-zinc-600 tabular-nums">
                      {formatDateTime(ev.timestamp)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 rounded font-mono text-[11px] font-bold ${
                          ev.statusCode === 403 || ev.statusCode === 429
                            ? 'bg-red-50 text-[#B5122A]'
                            : ev.statusCode === 401
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {ev.statusCode}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] font-semibold text-[#151515]">
                      {ev.eventType}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-zinc-700">
                      {ev.method} {ev.path}
                    </td>
                    <td className="py-3 px-4 text-zinc-600">
                      <span className="block font-medium text-[#151515]">
                        {ev.actorEmail || 'Unauthenticated'}
                      </span>
                      <span className="text-[11px] text-zinc-400 font-mono">{ev.ip}</span>
                    </td>
                    <td className="py-3 px-4 text-zinc-600 max-w-xs">{ev.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
