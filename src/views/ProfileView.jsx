import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { supabase, clearSupabaseConfig } from '../supabaseClient';
import {
  Lock, Eye, EyeOff, Database, ShieldAlert, KeyRound,
  ArrowLeftRight, Clock, ArrowRight, Trash2, History
} from 'lucide-react';
import DatePicker from '../components/DatePicker';
import TimePicker from '../components/TimePicker';

export default function ProfileView() {
  const { user, signOut } = useAuth();
  const { addToast } = useToast();

  // Shift Configuration state
  const [shiftStart, setShiftStart] = useState(() => localStorage.getItem('pa_shift_start') || '13:00');
  const [shiftEnd, setShiftEnd] = useState(() => localStorage.getItem('pa_shift_end') || '22:00');
  const [effectiveFrom, setEffectiveFrom] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [shiftSchedule, setShiftSchedule] = useState(() => {
    try { return JSON.parse(localStorage.getItem('pa_shift_schedule') || '[]'); } catch { return []; }
  });

  // Password change state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleShiftUpdate = (e) => {
    e.preventDefault();

    try {
      const existing = JSON.parse(localStorage.getItem('pa_shift_schedule') || '[]');

      // When saving the very first schedule entry, auto-preserve the previously configured
      // global shift as a far-past baseline so historical dates keep their correct window.
      if (existing.length === 0) {
        const prevStart = localStorage.getItem('pa_shift_start');
        const prevEnd = localStorage.getItem('pa_shift_end');
        if (prevStart && prevEnd && (prevStart !== shiftStart || prevEnd !== shiftEnd)) {
          existing.push({ effectiveDate: '2000-01-01', shiftStart: prevStart, shiftEnd: prevEnd });
        }
      }

      const filtered = existing.filter(s => s.effectiveDate !== effectiveFrom);
      const updated = [...filtered, { effectiveDate: effectiveFrom, shiftStart, shiftEnd }]
        .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
      localStorage.setItem('pa_shift_schedule', JSON.stringify(updated));
      setShiftSchedule(updated);
    } catch { /* ignore */ }

    localStorage.setItem('pa_shift_start', shiftStart);
    localStorage.setItem('pa_shift_end', shiftEnd);
    addToast("Shift timings updated successfully!", "success");
  };

  const handleRemoveScheduleEntry = (effectiveDate) => {
    try {
      const existing = JSON.parse(localStorage.getItem('pa_shift_schedule') || '[]');
      const updated = existing.filter(s => s.effectiveDate !== effectiveDate);
      localStorage.setItem('pa_shift_schedule', JSON.stringify(updated));
      setShiftSchedule(updated);
    } catch { /* ignore */ }
  };

  const formatTime12h = (timeStr) => {
    if (!timeStr) return '';
    try {
      const [h, m] = timeStr.split(':').map(Number);
      const ampm = h >= 12 ? 'PM' : 'AM';
      const hour12 = h % 12 || 12;
      return `${hour12}:${m.toString().padStart(2, '0')} ${ampm}`;
    } catch { return timeStr; }
  };

  const formatScheduleDate = (dateStr) => {
    try {
      const [y, mo, d] = dateStr.split('-').map(Number);
      return new Date(y, mo - 1, d).toLocaleDateString('default', {
        month: 'short', day: 'numeric', year: 'numeric'
      });
    } catch { return dateStr; }
  };

  const getShiftDuration = () => {
    try {
      const [sh, sm] = shiftStart.split(':').map(Number);
      const [eh, em] = shiftEnd.split(':').map(Number);
      const startMin = sh * 60 + sm;
      const endMin = eh * 60 + em;
      let diff = endMin - startMin;
      if (diff < 0) diff += 24 * 60;
      const hrs = Math.floor(diff / 60);
      const mins = diff % 60;
      return `${hrs}h${mins > 0 ? ` ${mins}m` : ''}`;
    } catch { return '—' }
  };

  const isOvernightShift = () => {
    try {
      const [sh, sm] = shiftStart.split(':').map(Number);
      const [eh, em] = shiftEnd.split(':').map(Number);
      return (eh * 60 + em) < (sh * 60 + sm);
    } catch { return false; }
  };

  const isLocalStorageConfig = !!localStorage.getItem('pa_supabase_url');

  const handlePasswordUpdate = async (e) => {
    e.preventDefault();
    if (!newPassword || !confirmPassword) {
      addToast("Please fill in all password fields", "warning");
      return;
    }
    if (newPassword.length < 6) {
      addToast("Password must be at least 6 characters long", "warning");
      return;
    }
    if (newPassword !== confirmPassword) {
      addToast("Passwords do not match", "warning");
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      addToast("Password updated successfully!", "success");
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      addToast(err.message || "Failed to update password", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = () => {
    if (window.confirm("Are you sure you want to disconnect from this database? Your local storage credentials will be cleared and the app will reload.")) {
      clearSupabaseConfig();
    }
  };

  return (
    <div className="flex-1 p-6 lg:p-10 bg-slate-50 min-h-screen">
      {/* Top Header */}
      <div className="mb-8">
        <h2 className="text-2xl lg:text-3xl font-extrabold text-slate-800 tracking-tight">Profile Settings</h2>
        <p className="text-sm text-slate-500 mt-1">Manage your identity settings, password updates, and database configurations.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* ── User Card ── */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm shadow-slate-100/50 flex flex-col justify-between">
          <div>
            <div className="w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-700 font-bold text-2xl uppercase mb-4 shadow-sm shadow-indigo-100">
              {user?.email ? user.email.charAt(0) : 'U'}
            </div>
            <h3 className="text-base font-bold text-slate-900">{user?.email?.split('@')[0]}</h3>
            <p className="text-xs text-slate-400 mt-0.5">{user?.email}</p>

            <div className="mt-6 space-y-3 pt-6 border-t border-slate-100 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Account Type</span>
                <span className="font-bold text-slate-700 bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md border border-indigo-100">User</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Logged in via</span>
                <span className="font-bold text-slate-700">Password Auth</span>
              </div>
              <div className="flex justify-between items-start gap-4">
                <span className="text-slate-400">User UID</span>
                <span className="font-mono text-slate-500 truncate max-w-[120px]" title={user?.id}>
                  {user?.id}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={signOut}
            className="w-full mt-8 py-2.5 border border-rose-200 text-rose-700 hover:bg-rose-50 font-semibold text-sm rounded-xl transition duration-150"
          >
            Sign Out
          </button>
        </div>

        {/* ── Shift Configuration Card ── */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm shadow-slate-100/50">
          {/* Card header */}
          <div className="flex items-center gap-2.5 mb-6">
            <div className="p-2 bg-indigo-50 rounded-xl text-indigo-600">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 leading-tight">Shift Timings</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Configure your working hours per effective date</p>
            </div>
          </div>

          <form onSubmit={handleShiftUpdate} className="space-y-5">
            {/* Time window row */}
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2.5">Shift Window</p>
              <div className="flex items-end gap-2">
                {/* Start */}
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] font-semibold text-slate-500 mb-1.5">Start</p>
                  <TimePicker
                    value={shiftStart}
                    onChange={(e) => setShiftStart(e.target.value)}
                    placeholder="Start time"
                  />
                </div>

                {/* Arrow divider */}
                <div className="pb-2.5 shrink-0">
                  <ArrowRight className="w-4 h-4 text-slate-300" />
                </div>

                {/* End */}
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] font-semibold text-slate-500 mb-1.5">End</p>
                  <TimePicker
                    value={shiftEnd}
                    onChange={(e) => setShiftEnd(e.target.value)}
                    placeholder="End time"
                  />
                </div>
              </div>

              {/* Duration + overnight badge */}
              {shiftStart && shiftEnd && (
                <div className="flex items-center justify-center gap-2 mt-3">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-50 text-indigo-700 border border-indigo-100 rounded-full text-[11px] font-bold">
                    <Clock className="w-3 h-3 shrink-0" />
                    {getShiftDuration()}
                    {isOvernightShift() && (
                      <span className="ml-0.5 text-indigo-400 font-medium">· Overnight</span>
                    )}
                  </span>
                </div>
              )}
            </div>

            {/* Effective From */}
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2.5">Effective From</p>
              <DatePicker
                value={effectiveFrom}
                onChange={(e) => setEffectiveFrom(e.target.value)}
                placeholder="Pick effective date"
              />
              <p className="text-[10px] text-slate-400 mt-1.5 leading-relaxed">
                The timeline audit uses this date to pick the correct shift for each day.
              </p>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-semibold text-sm rounded-xl shadow-md shadow-indigo-100 transition duration-150"
            >
              Save Shift Timings
            </button>
          </form>

          {/* ── Schedule History ── */}
          {shiftSchedule.length > 0 && (
            <div className="mt-6 pt-5 border-t border-slate-100">
              <div className="flex items-center gap-1.5 mb-3">
                <History className="w-3.5 h-3.5 text-slate-400" />
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Schedule History</p>
              </div>

              <div className="space-y-2">
                {[...shiftSchedule].reverse().map((entry, idx) => {
                  const isLatest = idx === 0;
                  return (
                    <div
                      key={entry.effectiveDate}
                      className={`group flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl border transition ${
                        isLatest
                          ? 'bg-indigo-50/70 border-indigo-100'
                          : 'bg-slate-50/80 border-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${isLatest ? 'bg-indigo-500' : 'bg-slate-300'}`} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`text-xs font-bold ${isLatest ? 'text-indigo-700' : 'text-slate-700'}`}>
                              {formatTime12h(entry.shiftStart)}
                              <span className="mx-1 font-medium opacity-60">–</span>
                              {formatTime12h(entry.shiftEnd)}
                            </span>
                            {isLatest && (
                              <span className="inline-flex px-1.5 py-px text-[9px] font-bold bg-indigo-100 text-indigo-600 rounded-md uppercase tracking-wide">
                                Active
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-400 font-medium mt-0.5">
                            from {formatScheduleDate(entry.effectiveDate)}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveScheduleEntry(entry.effectiveDate)}
                        className="shrink-0 p-1.5 rounded-lg text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition opacity-0 group-hover:opacity-100"
                        title="Remove entry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* ── Change Password Form ── */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm shadow-slate-100/50 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 mb-6">
              <div className="p-2 bg-indigo-50 rounded-xl text-indigo-600">
                <KeyRound className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Change Password</h3>
            </div>

            <form onSubmit={handlePasswordUpdate} className="space-y-4">
              <div>
                <label htmlFor="prof_new_pass" className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  New Password
                </label>
                <div className="mt-1.5 relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    id="prof_new_pass"
                    type={showPassword ? "text" : "password"}
                    required
                    placeholder="At least 6 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="block w-full pl-10 pr-10 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500 outline-none text-sm transition text-slate-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="prof_conf_pass" className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Confirm New Password
                </label>
                <div className="mt-1.5 relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    id="prof_conf_pass"
                    type={showPassword ? "text" : "password"}
                    required
                    placeholder="Re-enter new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="block w-full pl-10 pr-10 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500 outline-none text-sm transition text-slate-600"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm rounded-xl shadow-lg shadow-indigo-100 transition disabled:opacity-50"
              >
                {loading ? 'Updating password...' : 'Update Password'}
              </button>
            </form>
          </div>
        </div>

        {/* ── Database Connection ── */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm shadow-slate-100/50 lg:col-span-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-indigo-50 rounded-2xl text-indigo-700 border border-indigo-100 shrink-0 mt-0.5">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Database Connection Source</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Your application data is synchronized securely with PostgreSQL on Supabase.
                </p>
              </div>
            </div>

            <div>
              {isLocalStorageConfig ? (
                <span className="inline-flex px-3 py-1 bg-amber-50 text-amber-700 border border-amber-200 text-xs font-semibold rounded-full">
                  Configured via browser storage
                </span>
              ) : (
                <span className="inline-flex px-3 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold rounded-full">
                  Configured via System Environment Variables
                </span>
              )}
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 mt-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex gap-3 text-slate-600 text-xs leading-relaxed max-w-xl">
              <ShieldAlert className="w-5 h-5 text-indigo-500 shrink-0 mt-0.5" />
              <p>
                <strong>Security note:</strong> For production rollouts, it is recommended to set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> directly inside your hosting provider (Vercel, Netlify, etc.) or local <code>.env</code> file.
              </p>
            </div>

            {isLocalStorageConfig && (
              <button
                onClick={handleDisconnect}
                className="shrink-0 flex items-center gap-1.5 px-4 py-2 border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-xs rounded-xl transition duration-150"
              >
                <ArrowLeftRight className="w-4 h-4" />
                <span>Disconnect Database</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
