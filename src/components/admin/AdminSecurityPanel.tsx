import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  adminFetch,
  refreshAdminServerSession,
  type SecurityAuditEventClient,
} from '../../services/adminAuthService';
import {
  promoteAdminRecord,
  revokeAdminRecord,
  subscribeAdminRecords,
  type AdminRecord,
} from '../../services/storeService';
import type { UserProfile } from '../../types';
import { safeParseJsonResponse } from '../../utils/safeFetchJson';

interface OverviewStats {
  adminEmail: string;
  role: string;
  authorizedAdminEmails?: string[];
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
  customers = [],
  onSessionUpdated,
}: {
  customers?: UserProfile[];
  onSessionUpdated?: (expiresAt: number, idleExpiresAt: number) => void;
}) {
  const { user, showToast } = useStore();
  const [overview, setOverview] = useState<OverviewStats | null>(null);
  const [logs, setLogs] = useState<SecurityAuditEventClient[]>([]);
  const [promotedAdmins, setPromotedAdmins] = useState<AdminRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<LogFilter>('ALL');
  const [refreshingSession, setRefreshingSession] = useState(false);

  const [selectedCustomerUid, setSelectedCustomerUid] = useState('');
  const [promoteUid, setPromoteUid] = useState('');
  const [promoteEmail, setPromoteEmail] = useState('');
  const [promoting, setPromoting] = useState(false);
  const [revokingUid, setRevokingUid] = useState<string | null>(null);

  const loadSecurityData = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, logRes] = await Promise.all([
        adminFetch('/api/admin/overview', { method: 'GET' }),
        adminFetch('/api/admin/security-logs', { method: 'GET' }),
      ]);
      const [ovParsed, logParsed] = await Promise.all([
        safeParseJsonResponse<OverviewStats>(ovRes),
        safeParseJsonResponse<{ logs?: SecurityAuditEventClient[] }>(logRes),
      ]);
      if (ovParsed.ok && ovParsed.data) {
        setOverview(ovParsed.data);
      }
      if (logParsed.ok && logParsed.data) {
        setLogs(Array.isArray(logParsed.data.logs) ? logParsed.data.logs : []);
      }
      if (!ovParsed.ok || !logParsed.ok) {
        showToast(
          ovParsed.error || logParsed.error || 'Unable to load full server security status.',
          'error'
        );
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

  useEffect(() => {
    const unsub = subscribeAdminRecords(setPromotedAdmins);
    return unsub;
  }, []);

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

  const handleCustomerPick = (uid: string) => {
    setSelectedCustomerUid(uid);
    const match = customers.find((c) => c.uid === uid);
    if (match) {
      setPromoteUid(match.uid);
      setPromoteEmail(match.email);
    } else {
      setPromoteUid('');
      setPromoteEmail('');
    }
  };

  const handlePromoteAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoteUid.trim() || !promoteEmail.trim()) {
      showToast('Select a registered account or enter both UID and verified email.', 'error');
      return;
    }
    setPromoting(true);
    try {
      await promoteAdminRecord({
        uid: promoteUid,
        email: promoteEmail,
        addedBy: user?.email || overview?.adminEmail || 'owner',
      });
      setSelectedCustomerUid('');
      setPromoteUid('');
      setPromoteEmail('');
      showToast('Account promoted to ADMIN role. They must have a verified email to sign in.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to promote account to ADMIN role.',
        'error'
      );
    } finally {
      setPromoting(false);
    }
  };

  const handleRevokeAdmin = async (target: AdminRecord) => {
    if (target.uid === user?.uid) {
      showToast('You cannot revoke your own active administrator record.', 'error');
      return;
    }
    setRevokingUid(target.uid);
    try {
      await revokeAdminRecord(target.uid);
      showToast(`Removed promoted ADMIN access for ${target.email}.`, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to revoke administrator record.',
        'error'
      );
    } finally {
      setRevokingUid(null);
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
          <h2 className="font-display text-xl font-bold text-[#0B1530]">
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#DCE7F5] bg-white hover:bg-[#F4F8FF] text-xs font-semibold rounded-lg"
          >
            <Clock className="w-3.5 h-3.5 text-[#1D4ED8]" />
            <span>{refreshingSession ? 'Extending...' : 'Extend Session'}</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadSecurityData()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0B1530] hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Logs</span>
          </button>
        </div>
      </div>

      {/* Security KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE7F5] rounded-xl p-4 space-y-1">
          <p className="text-xs text-zinc-500">Verified Server Role</p>
          <p className="font-display text-lg font-bold text-emerald-700 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            <span>{overview?.role || 'ADMIN'}</span>
          </p>
          <p className="text-[11px] text-zinc-500 truncate">{overview?.adminEmail || '—'}</p>
        </div>

        <div className="bg-white border border-[#DCE7F5] rounded-xl p-4 space-y-1">
          <p className="text-xs text-zinc-500">Blocked / Unauthorized (401/403/429)</p>
          <p className="font-display text-xl font-bold tabular-nums text-[#1D4ED8]">
            {overview?.blockedAttemptsCount ?? 0}
          </p>
          <p className="text-[11px] text-zinc-500">
            Active lockouts: {overview?.activeLockouts ?? 0}
          </p>
        </div>

        <div className="bg-white border border-[#DCE7F5] rounded-xl p-4 space-y-1">
          <p className="text-xs text-zinc-500">Idle Timeout / Max Expiry</p>
          <p className="font-mono text-xs font-bold text-[#0B1530] mt-1">
            {formatDateTime(overview?.idleExpiresAt)}
          </p>
          <p className="text-[11px] text-zinc-500">
            Max: {formatDateTime(overview?.sessionExpiresAt)}
          </p>
        </div>

        <div className="bg-white border border-[#DCE7F5] rounded-xl p-4 space-y-1">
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

      {/* Authorized Admin Accounts & Role Promotion */}
      <div className="bg-white border border-[#DCE7F5] rounded-2xl p-5 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#1D4ED8]" />
            <div>
              <h3 className="font-display text-sm font-bold text-[#0B1530]">
                Authorized Administrators &amp; Role Promotion
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                Promote an existing verified account to ADMIN without hardcoding passwords. Public admin signup remains disabled.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="space-y-3">
            <div className="bg-[#F4F8FF] border border-[#DCE7F5] rounded-xl p-4 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Primary Server-Authorized Owners
              </p>
              <div className="space-y-1.5">
                {(overview?.authorizedAdminEmails || []).length === 0 ? (
                  <p className="text-xs text-zinc-500">Loading authorized owner list...</p>
                ) : (
                  (overview?.authorizedAdminEmails || []).map((em) => (
                    <div
                      key={em}
                      className="flex items-center justify-between text-xs bg-white border border-[#DCE7F5] rounded-lg px-3 py-2"
                    >
                      <span className="font-medium text-[#0B1530]">{em}</span>
                      <span className="text-[11px] font-semibold text-emerald-700">
                        Owner Email
                      </span>
                    </div>
                  ))
                )}
              </div>
              <p className="text-[11px] text-zinc-500 leading-relaxed">
                Additional owners can also be configured via the server-side <code className="font-mono bg-white px-1 py-0.5 rounded border border-[#DCE7F5]">ADMIN_EMAILS</code> environment variable.
              </p>
            </div>

            <div className="border border-[#DCE7F5] rounded-xl p-4 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Promoted Database Admins ({promotedAdmins.length})
              </p>
              {promotedAdmins.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No additional accounts promoted yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {promotedAdmins.map((rec) => (
                    <div
                      key={rec.uid}
                      className="flex items-center justify-between gap-3 text-xs border border-[#DCE7F5] rounded-lg px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0B1530] truncate">{rec.email}</p>
                        <p className="text-[11px] text-zinc-500 font-mono truncate">
                          UID: {rec.uid}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={revokingUid === rec.uid || rec.uid === user?.uid}
                        onClick={() => void handleRevokeAdmin(rec)}
                        aria-label={`Remove admin role for ${rec.email}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-50 border border-red-200 rounded-lg disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{revokingUid === rec.uid ? 'Removing...' : 'Revoke'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <form
            onSubmit={handlePromoteAdmin}
            className="border border-[#DCE7F5] rounded-xl p-4 space-y-3 bg-[#F4F8FF]/50"
          >
            <p className="text-xs font-bold text-[#0B1530]">Promote Existing User to ADMIN</p>
            {customers.length > 0 && (
              <div>
                <label
                  htmlFor="promote-customer-select"
                  className="block text-[11px] font-semibold text-zinc-600 mb-1"
                >
                  Select Registered User (Optional)
                </label>
                <select
                  id="promote-customer-select"
                  value={selectedCustomerUid}
                  onChange={(e) => handleCustomerPick(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#DCE7F5] rounded-lg text-xs focus:outline-none focus:border-[#1D4ED8]"
                >
                  <option value="">Choose an existing user...</option>
                  {customers.map((c) => (
                    <option key={c.uid} value={c.uid}>
                      {c.name} ({c.email})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label
                htmlFor="promote-uid"
                className="block text-[11px] font-semibold text-zinc-600 mb-1"
              >
                Firebase User UID
              </label>
              <input
                id="promote-uid"
                type="text"
                required
                value={promoteUid}
                onChange={(e) => setPromoteUid(e.target.value)}
                placeholder="Paste verified user UID"
                className="w-full px-3 py-2 bg-white border border-[#DCE7F5] rounded-lg text-xs font-mono focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label
                htmlFor="promote-email"
                className="block text-[11px] font-semibold text-zinc-600 mb-1"
              >
                Verified Email Address
              </label>
              <input
                id="promote-email"
                type="email"
                required
                value={promoteEmail}
                onChange={(e) => setPromoteEmail(e.target.value)}
                placeholder="owner@example.com"
                className="w-full px-3 py-2 bg-white border border-[#DCE7F5] rounded-lg text-xs focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <button
              type="submit"
              disabled={promoting}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 bg-[#1D4ED8] hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{promoting ? 'Promoting...' : 'Grant ADMIN Role'}</span>
            </button>
          </form>
        </div>
      </div>

      {/* Safeguards Checklist */}
      <div className="bg-white border border-[#DCE7F5] rounded-2xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-[#0B1530]">HTTP 401 &amp; 403 Route Protection</p>
            <p className="text-zinc-500 mt-0.5">
              Server rejects unauthenticated callers (401) and non-admin customers (403) on all admin routes and APIs.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-[#0B1530]">Search Engine Privacy (noindex)</p>
            <p className="text-zinc-500 mt-0.5">
              Admin and login pages send noindex/nofollow headers and meta tags so they stay out of search results.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-[#0B1530]">Credential-Safe Audit Logging</p>
            <p className="text-zinc-500 mt-0.5">
              Passwords, tokens, cookies, and API keys are never written to security logs.
            </p>
          </div>
        </div>
      </div>

      {/* Audit Logs Table */}
      <div className="bg-white border border-[#DCE7F5] rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#DCE7F5] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#1D4ED8]" />
            <h3 className="font-display text-sm font-bold text-[#0B1530]">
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
                    ? 'bg-[#1D4ED8] text-white'
                    : 'bg-[#F4F8FF] text-zinc-700 hover:bg-[#DCE7F5]'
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
              <thead className="bg-[#F4F8FF] text-zinc-600 font-semibold border-b border-[#DCE7F5]">
                <tr>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Event</th>
                  <th className="py-3 px-4">Endpoint / Route</th>
                  <th className="py-3 px-4">Actor / IP</th>
                  <th className="py-3 px-4">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE7F5]">
                {filteredLogs.map((ev) => (
                  <tr key={ev.id} className="hover:bg-[#F4F8FF]/60">
                    <td className="py-3 px-4 whitespace-nowrap text-zinc-600 tabular-nums">
                      {formatDateTime(ev.timestamp)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 rounded font-mono text-[11px] font-bold ${
                          ev.statusCode === 403 || ev.statusCode === 429
                            ? 'bg-red-50 text-[#1D4ED8]'
                            : ev.statusCode === 401
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {ev.statusCode}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] font-semibold text-[#0B1530]">
                      {ev.eventType}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-zinc-700">
                      {ev.method} {ev.path}
                    </td>
                    <td className="py-3 px-4 text-zinc-600">
                      <span className="block font-medium text-[#0B1530]">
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
