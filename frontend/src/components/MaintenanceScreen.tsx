import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Wrench,
  Clock,
  RefreshCw,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  Lock,
  ShieldCheck,
  Eye,
  EyeOff,
  X,
  LogIn,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import apiClient from '@/api/client';
import { useMaintenanceStore } from '@/store/maintenanceStore';
import { useAuthStore } from '@/store/authStore';

export const MaintenanceScreen: React.FC = () => {
  const {
    maintenanceMode,
    summary,
    estimatedEnd,
    etaMinutes,
    apologyMessage,
    bannerMessage,
    fetchMaintenanceStatus,
    isLoading,
  } = useMaintenanceStore();
  const { user, setAuth } = useAuthStore();
  const navigate = useNavigate();

  const [timeLeft, setTimeLeft] = useState<{ hours: number; minutes: number; seconds: number; isOverdue: boolean }>({
    hours: 0,
    minutes: etaMinutes || 45,
    seconds: 0,
    isOverdue: false,
  });
  const [justRestored, setJustRestored] = useState<boolean>(false);

  // Admin Login Modal State
  const [showAdminModal, setShowAdminModal] = useState<boolean>(false);
  const [adminUsername, setAdminUsername] = useState<string>('');
  const [adminPassword, setAdminPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isSubmittingAdmin, setIsSubmittingAdmin] = useState<boolean>(false);

  // Poll maintenance status every 15 seconds
  useEffect(() => {
    fetchMaintenanceStatus();
    const interval = setInterval(() => {
      fetchMaintenanceStatus();
    }, 15000);
    return () => clearInterval(interval);
  }, [fetchMaintenanceStatus]);

  // When maintenance toggles from true to false while viewing this screen
  useEffect(() => {
    if (!maintenanceMode && !justRestored) {
      setJustRestored(true);
    }
  }, [maintenanceMode, justRestored]);

  // Live countdown timer calculation
  useEffect(() => {
    if (!estimatedEnd) {
      // Fallback: estimate from etaMinutes
      setTimeLeft({
        hours: Math.floor((etaMinutes || 60) / 60),
        minutes: (etaMinutes || 60) % 60,
        seconds: 0,
        isOverdue: false,
      });
      return;
    }

    const calculateTime = () => {
      const targetTime = new Date(estimatedEnd).getTime();
      const now = Date.now();
      const difference = targetTime - now;

      if (difference <= 0) {
        setTimeLeft({ hours: 0, minutes: 0, seconds: 0, isOverdue: true });
        return;
      }

      const hours = Math.floor(difference / (1000 * 60 * 60));
      const minutes = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((difference % (1000 * 60)) / 1000);

      setTimeLeft({ hours, minutes, seconds, isOverdue: false });
    };

    calculateTime();
    const timer = setInterval(calculateTime, 1000);
    return () => clearInterval(timer);
  }, [estimatedEnd, etaMinutes]);

  // Handle direct Admin Login from Maintenance Screen
  const handleAdminLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUsername.trim() || !adminPassword) {
      toast.error('Please enter both admin username/email and password');
      return;
    }

    setIsSubmittingAdmin(true);
    try {
      const form = new URLSearchParams();
      form.append('username', adminUsername.trim());
      form.append('password', adminPassword);

      const { data } = await apiClient.post('/auth/login', form, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });

      if (data.user?.role !== 'admin') {
        toast.error('Access Denied: Account lacks Administrator privileges.');
        setIsSubmittingAdmin(false);
        return;
      }

      setAuth(data.user, data.access_token, data.refresh_token);
      toast.success(`Welcome Admin: ${data.user.username}. Maintenance bypassed.`);
      setShowAdminModal(false);
      navigate('/admin');
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      let msg = 'Invalid administrative credentials';
      if (typeof detail === 'string') {
        msg = detail;
      } else if (Array.isArray(detail) && detail.length > 0) {
        msg = detail.map((d: any) => d.msg || JSON.stringify(d)).join(' • ');
      }
      toast.error(msg);
    } finally {
      setIsSubmittingAdmin(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F8FAFC] text-slate-900 flex flex-col justify-between relative overflow-hidden font-sans select-none">
      {/* Background Ambient Glows & Grid */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-red-500/[0.02] rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 right-1/4 w-96 h-96 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />

      {/* Top Banner (Admin Notification or Custom Announcement) */}
      <div className="relative z-10 w-full">
        {user?.role === 'admin' && (
          <div className="bg-amber-50 border-b border-amber-200/90 px-4 py-2 text-center text-xs font-bold text-amber-800 flex items-center justify-center gap-2 shadow-2xs">
            <Lock className="w-3.5 h-3.5 text-amber-600" />
            <span>Administrator Session Detected</span>
            <Link
              to="/admin"
              className="ml-2 underline hover:text-amber-950 font-extrabold inline-flex items-center gap-1"
            >
              Open Admin Control Center <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
        )}

        {bannerMessage && (
          <div className="bg-red-50 border-b border-red-200/90 px-4 py-2 text-center text-xs font-semibold text-red-800">
            {bannerMessage}
          </div>
        )}

        {/* Brand Header */}
        <header className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex items-center justify-between border-b border-slate-200/60 bg-white/70 backdrop-blur-md">
          <Link to="/" className="flex items-center gap-3 group">
            <img
              src="/logo.png"
              alt="ConvertXAI Logo"
              className="w-10 h-10 object-contain drop-shadow-xs group-hover:scale-105 transition-transform"
            />
            <div className="text-xl font-black tracking-tight text-slate-900">
              ConvertX<span className="text-red-600">AI</span>
            </div>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Status Refresh Button */}
            <button
              onClick={() => fetchMaintenanceStatus()}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-all cursor-pointer active:scale-95 shadow-2xs"
              title="Refresh platform status"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-red-500' : 'text-slate-400'}`} />
              <span className="hidden sm:inline">Check Status</span>
            </button>

            {/* Admin Login Gateway Button */}
            {user?.role === 'admin' ? (
              <Link
                to="/admin"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950 transition-all shadow-sm active:scale-95 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin Panel</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setShowAdminModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-red-50 hover:bg-red-100 text-red-700 border border-red-200/90 transition-all shadow-2xs active:scale-95 cursor-pointer"
                title="Administrator Access Gateway"
              >
                <Lock className="w-3.5 h-3.5 text-red-600" />
                <span>Admin Login</span>
              </button>
            )}
          </div>
        </header>
      </div>

      {/* Main Center Hero */}
      <main className="relative z-10 max-w-3xl mx-auto px-4 sm:px-6 py-10 text-center flex flex-col items-center my-auto w-full">
        <AnimatePresence mode="wait">
          {justRestored ? (
            /* Restoration Card (Maintenance Completed State) */
            <motion.div
              key="restored-card"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="bg-white border border-emerald-300 rounded-3xl p-6 sm:p-10 shadow-xl backdrop-blur-xl max-w-xl w-full"
            >
              <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto mb-5 text-emerald-600 shadow-md shadow-emerald-500/10">
                <CheckCircle2 className="w-10 h-10" />
              </div>

              <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 mb-3 shadow-2xs">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> ALL SYSTEMS OPERATIONAL
              </span>

              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mb-3">
                Maintenance Completed!
              </h2>

              <p className="text-slate-600 text-sm leading-relaxed mb-6">
                All cloud conversion engines, PDF tools, media processors, and AI workflows have been successfully
                calibrated and restored. Thank you for your patience!
              </p>

              <button
                onClick={() => window.location.reload()}
                className="w-full py-3 text-sm font-bold bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-600/25 flex items-center justify-center gap-2 rounded-xl transition-all active:scale-98 cursor-pointer"
              >
                <span>Enter ConvertXAI Platform</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </motion.div>
          ) : (
            /* Active Maintenance Card */
            <motion.div
              key="maintenance-card"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="w-full flex flex-col items-center"
            >
              {/* Pulsing Status Pill */}
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200/90 mb-5 shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                <Wrench className="w-3.5 h-3.5 text-amber-600" />
                <span>Scheduled Platform Maintenance In Progress</span>
              </div>

              {/* Main Headline */}
              <h1 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight mb-4 leading-tight">
                Upgrading ConvertX<span className="text-red-600">AI</span> for You
              </h1>

              {/* Regret the Inconvenience & Work Summary Statement */}
              <div className="bg-white border border-slate-200/90 rounded-3xl p-5 sm:p-7 max-w-xl w-full text-left mb-6 shadow-xl shadow-slate-200/60 backdrop-blur-md">
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-2xl bg-red-50 border border-red-200/80 flex items-center justify-center flex-shrink-0 mt-0.5 text-red-600 shadow-2xs">
                    <ShieldAlert className="w-5 h-5 text-red-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-xs font-bold text-red-600 uppercase tracking-wider mb-1">
                      Maintenance Work Summary
                    </h3>
                    <p className="text-sm sm:text-base font-bold text-slate-900 leading-snug mb-2">
                      {summary || 'Scheduled server enhancements and infrastructure optimization.'}
                    </p>
                    <div className="border-t border-slate-100 pt-2.5 mt-2.5">
                      <p className="text-xs text-slate-500 leading-relaxed italic">
                        {apologyMessage ||
                          'We sincerely regret any inconvenience caused to your workflow. Our engineers are actively optimizing system speed and stability.'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Live Countdown Timer Section */}
              <div className="mb-8 w-full max-w-md">
                <div className="flex items-center justify-center gap-1.5 text-xs text-slate-500 font-semibold mb-3">
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  <span>
                    {etaMinutes === 0
                      ? 'Countdown finalized by administrator'
                      : timeLeft.isOverdue
                      ? 'Finalizing deployment & verifying health...'
                      : 'Estimated time remaining:'}
                  </span>
                </div>

                {etaMinutes === 0 ? (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-center shadow-xs">
                    <div className="flex items-center justify-center gap-2 text-emerald-800 font-bold text-sm">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Restoration Imminent — Services Resuming</span>
                    </div>
                    <p className="text-[11px] text-emerald-700 mt-1 font-medium">
                      Admin stopped countdown timer. Final cluster verification underway — access will unlock momentarily.
                    </p>
                  </div>
                ) : !timeLeft.isOverdue ? (
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { label: 'Hours', val: timeLeft.hours },
                      { label: 'Minutes', val: timeLeft.minutes },
                      { label: 'Seconds', val: timeLeft.seconds },
                    ].map((slot) => (
                      <div
                        key={slot.label}
                        className="bg-white border border-slate-200/90 rounded-2xl p-3 sm:p-4 text-center shadow-md shadow-slate-100"
                      >
                        <div className="text-2xl sm:text-4xl font-black text-slate-900 font-mono tracking-tight">
                          {String(slot.val).padStart(2, '0')}
                        </div>
                        <div className="text-[10px] sm:text-xs font-bold text-slate-400 uppercase tracking-wider mt-1">
                          {slot.label}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-center text-xs font-bold text-amber-800 flex items-center justify-center gap-2 shadow-2xs">
                    <AlertTriangle className="w-4 h-4 text-amber-600 animate-pulse" />
                    <span>Wrapping up final checks. Access will unlock momentarily!</span>
                  </div>
                )}
              </div>

              {/* Auto-Polling Live Indicator */}
              <div className="flex items-center gap-2 text-xs text-slate-400 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Live status checks running every 15 seconds</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer Details */}
      <footer className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-5 border-t border-slate-200/80 text-center text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-3 w-full bg-white/50 backdrop-blur-xs">
        <div>
          ConvertXAI Technologies • Hyderabad, India
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={() => setShowAdminModal(true)}
            className="text-slate-600 hover:text-red-600 font-semibold underline transition-colors cursor-pointer"
          >
            Administrator Login Gateway
          </button>
          <span>•</span>
          <a href="mailto:support@convertxai.com" className="text-slate-600 hover:text-slate-900 underline">
            support@convertxai.com
          </a>
        </div>
      </footer>

      {/* ─── Dedicated Admin Login Modal ─────────────────────────────────────── */}
      <AnimatePresence>
        {showAdminModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowAdminModal(false)}
              className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-md bg-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-200/90 z-10"
            >
              {/* Close Button */}
              <button
                onClick={() => setShowAdminModal(false)}
                className="absolute top-5 right-5 text-slate-400 hover:text-slate-700 p-1.5 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="text-center mb-6">
                <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center mx-auto mb-3 shadow-2xs">
                  <img src="/logo.png" alt="ConvertXAI" className="w-7 h-7 object-contain" />
                </div>
                <h3 className="text-xl font-black text-slate-900 tracking-tight">Admin Access Gateway</h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Sign in with administrative credentials to bypass maintenance mode and open the control center.
                </p>
              </div>

              <form onSubmit={handleAdminLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                    Admin Username or Email
                  </label>
                  <input
                    type="text"
                    required
                    value={adminUsername}
                    onChange={(e) => setAdminUsername(e.target.value)}
                    placeholder="admin@convertxai.com"
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all font-medium pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingAdmin}
                  className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-md shadow-red-600/20 transition-all cursor-pointer active:scale-98 mt-2"
                >
                  {isSubmittingAdmin ? (
                    <RefreshCw className="w-4 h-4 animate-spin text-white" />
                  ) : (
                    <>
                      <LogIn className="w-4 h-4" />
                      <span>Unlock & Enter Admin Panel</span>
                    </>
                  )}
                </button>

                <div className="text-center pt-2 border-t border-slate-100">
                  <Link
                    to="/admin/login"
                    onClick={() => setShowAdminModal(false)}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors inline-flex items-center gap-1"
                  >
                    <span>Prefer full login page? Go to /admin/login</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
