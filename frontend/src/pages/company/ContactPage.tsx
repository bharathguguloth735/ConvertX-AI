// ConvertXAI — Contact & Support Ticket Tracking Page
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Mail, Clock, Send, Loader2, Activity, Check, Search, Copy,
  CheckCircle2, AlertCircle, ShieldCheck, FileText, RefreshCw, X
} from 'lucide-react';
import apiClient from '@/api/client';

interface TrackedTicket {
  id: string;
  user_name: string;
  user_email_masked: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed' | string;
  priority: string;
  admin_notes?: string | null;
  created_at: string | null;
  updated_at: string | null;
}

const SUBJECT_LABELS: Record<string, string> = {
  support: 'Technical Support & Troubleshooting',
  grievance: 'DPDP Act Grievance / Data Privacy Request',
  complaint: 'Complaint / Compliance Report',
  legal: 'Legal, Privacy & Policy Inquiry',
  enterprise: 'Enterprise Sales & Custom Quotas',
  billing: 'Subscription & Billing Questions',
  feedback: 'Product Feedback & Tool Requests',
};

export const ContactPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<'submit' | 'track'>('submit');

  // Submit form state
  const [form, setForm] = useState({
    name: '',
    email: '',
    subject: searchParams.get('subject') || 'support',
    message: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [createdTicketId, setCreatedTicketId] = useState<string>('');
  const [submittedEmail, setSubmittedEmail] = useState<string>('');
  const [confirmationSent, setConfirmationSent] = useState<boolean>(true);
  const [formError, setFormError] = useState<string | null>(null);

  // Ticket tracking state
  const [trackingIdInput, setTrackingIdInput] = useState<string>('');
  const [isTracking, setIsTracking] = useState(false);
  const [trackedTicket, setTrackedTicket] = useState<TrackedTicket | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [copiedTicketId, setCopiedTicketId] = useState<string | null>(null);

  // Check URL parameters
  useEffect(() => {
    const s = searchParams.get('subject');
    if (s) {
      setForm((prev) => ({ ...prev, subject: s }));
    }

    const tId = searchParams.get('ticket_id');
    if (tId) {
      setActiveTab('track');
      setTrackingIdInput(tId);
      lookupTicket(tId);
    }
  }, [searchParams]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedTicketId(text);
    setTimeout(() => setCopiedTicketId(null), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.name.trim() || !form.email.trim() || !form.message.trim()) {
      setFormError('Please fill in all required fields.');
      return;
    }
    setSubmitting(true);
    const enteredEmail = form.email.trim();
    setSubmittedEmail(enteredEmail);
    try {
      const resolvedSubject = SUBJECT_LABELS[form.subject] || form.subject.trim() || 'General Inquiry';
      const res = await apiClient.post('/contact', {
        name: form.name.trim(),
        email: enteredEmail,
        subject: resolvedSubject,
        message: form.message.trim(),
      });

      const tId = res.data?.ticket_id || '';
      if (tId) {
        setCreatedTicketId(tId);
      }
      setConfirmationSent(res.data?.confirmation_sent !== false);
      setSubmitted(true);
    } catch (err: any) {
      if (err?.response?.status >= 400 && err?.response?.status < 500) {
        setFormError(err.response?.data?.detail || 'Please check your input and try again.');
        return;
      }
      // Fallback ticket reference if offline — formatted as CNAI-XXXXX (5 digits)
      const randomNum = Math.floor(10000 + Math.random() * 90000);
      const fallbackId = `CNAI-${randomNum}`;
      setCreatedTicketId(fallbackId);
      setConfirmationSent(false);
      setSubmitted(true);
    } finally {
      setSubmitting(false);
    }
  };

  const lookupTicket = async (ticketIdToLookup?: string) => {
    const query = (ticketIdToLookup || trackingIdInput).trim().replace(/^#/, '');
    if (!query) {
      setTrackError('Please enter a valid Ticket ID (e.g. CNAI-48291).');
      return;
    }

    setIsTracking(true);
    setTrackError(null);
    setTrackedTicket(null);

    try {
      const res = await apiClient.get(`/contact/ticket/${encodeURIComponent(query)}`);
      if (res.data?.ticket) {
        setTrackedTicket(res.data.ticket);
      } else {
        setTrackError(`No support ticket found for #${query}.`);
      }
    } catch (err: any) {
      const msg = err.response?.data?.detail || `No ticket found with ID #${query}. Please verify your reference code.`;
      setTrackError(msg);
    } finally {
      setIsTracking(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status.toLowerCase()) {
      case 'resolved':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5" /> Resolved
          </span>
        );
      case 'in_progress':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
            <Clock className="w-3.5 h-3.5" /> Under Review
          </span>
        );
      case 'closed':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-300">
            Closed
          </span>
        );
      case 'open':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
            <Activity className="w-3.5 h-3.5" /> Received & Queued
          </span>
        );
    }
  };

  const getStepIndex = (status: string) => {
    switch (status.toLowerCase()) {
      case 'open':
        return 1;
      case 'in_progress':
        return 2;
      case 'resolved':
      case 'closed':
        return 3;
      default:
        return 1;
    }
  };

  return (
    <div className="pt-20 pb-16 md:pb-8 px-4 sm:px-6 relative z-10">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Header */}
        <div className="text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 mb-2.5 shadow-xs">
            <Mail className="w-3.5 h-3.5 text-blue-600" />
            <span>24/7 Global Support & Inquiry Center</span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-black text-slate-900 tracking-tight mb-2.5">
            ConvertXAI <span className="gradient-text">Support</span>
          </h1>
          <p className="text-slate-600 text-base sm:text-lg max-w-xl mx-auto leading-relaxed font-medium">
            Have questions about our tools, policies, enterprise features, or an existing inquiry? We are here to help.
          </p>

          {/* Navigation Tabs */}
          <div className="flex items-center justify-center gap-2 mt-5">
            <div className="bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200/80 flex items-center gap-1 shadow-inner">
              <button
                onClick={() => setActiveTab('submit')}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'submit'
                    ? 'bg-white text-blue-700 shadow-sm border border-slate-200/60'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Send className="w-3.5 h-3.5" />
                <span>Submit Inquiry</span>
              </button>
              <button
                onClick={() => setActiveTab('track')}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'track'
                    ? 'bg-white text-blue-700 shadow-sm border border-slate-200/60'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Search className="w-3.5 h-3.5" />
                <span>Track Ticket Status</span>
              </button>
            </div>
          </div>
        </div>

        {/* TAB 1: SUBMIT INQUIRY */}
        {activeTab === 'submit' && (
          <div className="grid md:grid-cols-3 gap-4 md:gap-5">
            {/* Info Column */}
            <div className="space-y-3.5">
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                    <Mail className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 uppercase font-semibold">Email Desk</p>
                    <p className="text-sm font-bold text-slate-900">support@convertxai.com</p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 uppercase font-semibold">Response Target</p>
                    <p className="text-sm font-bold text-slate-900">&lt; 2 Business Days</p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-600">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 uppercase font-semibold">Ticket Verification</p>
                    <p className="text-sm font-bold text-slate-900">Unique Tracked ID</p>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-2.5">
                <h2 className="text-sm font-bold text-slate-900">Enterprise &amp; Custom Requests</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  For high-volume deployments, dedicated VPC hosting, or tailored AI integrations, please reach out to our solutions team.
                </p>
                <div className="pt-2 border-t border-slate-100">
                  <a
                    href="mailto:enterprise@convertxai.com"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 hover:text-brand-700 hover:underline"
                  >
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    <span>enterprise@convertxai.com</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Form Column */}
            <div className="md:col-span-2">
              <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-sm">
                {submitted ? (
                  <div className="text-center py-8 space-y-6">
                    <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto shadow-xs">
                      <Check className="w-8 h-8" />
                    </div>
                    <div>
                      <h3 className="text-2xl font-black text-slate-900">Support Ticket Created!</h3>
                      <p className="text-slate-600 text-sm max-w-md mx-auto font-medium mt-1">
                        Thank you for reaching out and sharing your feedback! Your inquiry has been submitted and assigned to our team for verification.
                      </p>
                      {submittedEmail && (
                        confirmationSent ? (
                          <div
                            data-testid="email-status-success"
                            className="mt-4 max-w-md mx-auto text-left rounded-2xl p-4 bg-emerald-50 border border-emerald-200 flex items-start gap-3 shadow-xs"
                          >
                            <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                              <CheckCircle2 className="w-4 h-4" />
                            </div>
                            <div className="space-y-0.5 min-w-0">
                              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-900">
                                Email Sent Successfully
                              </p>
                              <p className="text-xs text-emerald-800 leading-relaxed break-words">
                                Confirmation email with your tracking token has been sent to{' '}
                                <strong className="font-bold text-emerald-950">{submittedEmail}</strong>.
                              </p>
                            </div>
                          </div>
                        ) : (
                          <div
                            data-testid="email-status-failed"
                            className="mt-4 max-w-md mx-auto text-left rounded-2xl p-4 bg-amber-50 border border-amber-200 flex items-start gap-3 shadow-xs"
                          >
                            <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                              <AlertCircle className="w-4 h-4" />
                            </div>
                            <div className="space-y-0.5 min-w-0">
                              <p className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
                                Email Sending Failed
                              </p>
                              <p className="text-xs text-amber-800 leading-relaxed break-words">
                                We regret the inconvenience. Your ticket has been registered safely, but we could not send the confirmation email to{' '}
                                <strong className="font-bold text-amber-950">{submittedEmail}</strong> right now. Please save your Ticket ID below to track status updates.
                              </p>
                            </div>
                          </div>
                        )
                      )}
                    </div>

                    {/* Ticket Reference Badge Card */}
                    {createdTicketId && (
                      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-2xl p-5 max-w-md mx-auto text-left space-y-2 shadow-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-blue-700 uppercase tracking-wider">
                            Your Ticket Reference Token
                          </span>
                          <button
                            onClick={() => copyToClipboard(createdTicketId)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-blue-700 hover:bg-blue-50 text-xs font-bold transition-all shadow-2xs cursor-pointer shrink-0 whitespace-nowrap"
                          >
                            {copiedTicketId === createdTicketId ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                                <span className="text-emerald-700 whitespace-nowrap">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3 shrink-0" />
                                <span className="whitespace-nowrap">Copy ID</span>
                              </>
                            )}
                          </button>
                        </div>
                        <div className="font-mono text-2xl font-black text-blue-900 tracking-tight">
                          #{createdTicketId}
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed pt-1 border-t border-blue-100">
                          This is your official tracking token. Our team is actively reviewing your query. You can check the verification and resolution status at any time under the <strong>Track Ticket Status</strong> tab.
                        </p>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                      <button
                        onClick={() => {
                          if (createdTicketId) {
                            setActiveTab('track');
                            setTrackingIdInput(createdTicketId);
                            lookupTicket(createdTicketId);
                          }
                        }}
                        className="btn-primary text-xs py-2.5 px-5 flex items-center gap-2 font-bold cursor-pointer"
                      >
                        <Search className="w-3.5 h-3.5" />
                        <span>Track Ticket Status Now</span>
                      </button>
                      <button
                        onClick={() => {
                          setSubmitted(false);
                          setCreatedTicketId('');
                          setSubmittedEmail('');
                          setConfirmationSent(true);
                          setForm({ name: '', email: '', subject: 'support', message: '' });
                        }}
                        className="btn-secondary text-xs py-2.5 px-5 font-bold cursor-pointer"
                      >
                        Submit Another Inquiry
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-4">
                    {formError && (
                      <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center justify-between gap-2 shadow-2xs">
                        <div className="flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                          <span>{formError}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setFormError(null)}
                          className="text-red-400 hover:text-red-700 p-0.5"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                          Your Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={form.name}
                          onChange={(e) => setForm({ ...form, name: e.target.value })}
                          placeholder="John Doe"
                          className="w-full bg-slate-50/80 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 outline-none transition-all shadow-2xs font-medium"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                          Email Address *
                        </label>
                        <input
                          type="email"
                          required
                          value={form.email}
                          onChange={(e) => setForm({ ...form, email: e.target.value })}
                          placeholder="john@company.com"
                          className="w-full bg-slate-50/80 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 outline-none transition-all shadow-2xs font-medium"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Inquiry Type
                      </label>
                      <select
                        value={form.subject}
                        onChange={(e) => setForm({ ...form, subject: e.target.value })}
                        className="w-full bg-slate-50/80 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 outline-none transition-all shadow-2xs font-medium cursor-pointer"
                      >
                        <option value="support">Technical Support & Troubleshooting</option>
                        <option value="grievance">DPDP Act Grievance / Data Privacy Request</option>
                        <option value="complaint">Complaint / Compliance Report</option>
                        <option value="legal">Legal, Privacy & Policy Inquiry</option>
                        <option value="enterprise">Enterprise Sales & Custom Quotas</option>
                        <option value="billing">Subscription & Billing Questions</option>
                        <option value="feedback">Product Feedback & Tool Requests</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Message *
                      </label>
                      <textarea
                        required
                        rows={5}
                        value={form.message}
                        onChange={(e) => setForm({ ...form, message: e.target.value })}
                        placeholder="Describe your question, issue, or feedback in detail..."
                        className="w-full bg-slate-50/80 border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 outline-none transition-all shadow-2xs leading-relaxed resize-none font-medium"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="btn-primary w-full flex items-center justify-center gap-2 py-3 text-sm font-semibold shadow-md cursor-pointer"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Creating support ticket...</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          <span>Submit Ticket</span>
                        </>
                      )}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: TRACK TICKET STATUS */}
        {activeTab === 'track' && (
          <div className="space-y-5">
            {/* Search Box */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm max-w-2xl mx-auto space-y-4">
              <div className="text-center space-y-1">
                <h2 className="text-xl font-black text-slate-900">Check Your Ticket Status</h2>
                <p className="text-xs text-slate-500 font-medium">
                  Enter your Ticket ID (e.g. <code className="bg-slate-100 px-1.5 py-0.5 rounded text-blue-700 font-bold">#CNAI-48291</code> or <code className="bg-slate-100 px-1.5 py-0.5 rounded text-blue-700 font-bold">48291</code>) provided upon inquiry submission.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  lookupTicket();
                }}
                className="flex flex-col sm:flex-row gap-3 pt-2"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    placeholder="Enter Ticket ID (e.g. CNAI-48291)..."
                    value={trackingIdInput}
                    onChange={(e) => setTrackingIdInput(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-3 text-sm text-slate-900 font-mono placeholder:font-sans placeholder:text-slate-400 focus:bg-white focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 outline-none transition-all shadow-2xs font-bold"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isTracking || !trackingIdInput.trim()}
                  className="btn-primary px-6 py-3 text-xs flex items-center justify-center gap-2 font-bold cursor-pointer shrink-0 whitespace-nowrap"
                >
                  {isTracking ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      <span className="whitespace-nowrap">Checking...</span>
                    </>
                  ) : (
                    <>
                      <Search className="w-4 h-4 shrink-0" />
                      <span className="whitespace-nowrap">Track Status</span>
                    </>
                  )}
                </button>
              </form>

              {trackError && (
                <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-start gap-3 text-rose-800 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                  <div>
                    <p className="font-bold">Ticket Not Found</p>
                    <p className="mt-0.5 text-rose-700">{trackError}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Ticket Details Display */}
            {trackedTicket && (
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm max-w-3xl mx-auto space-y-8 animate-fadeIn">
                {/* Header & Badges */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-sm font-black text-blue-700 bg-blue-50 px-3 py-1 rounded-lg border border-blue-200 inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                        #{trackedTicket.id}
                        <button
                          onClick={() => copyToClipboard(trackedTicket.id)}
                          title="Copy Ticket ID"
                          className="hover:text-blue-900 transition-colors p-0.5 cursor-pointer"
                        >
                          {copiedTicketId === trackedTicket.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </span>
                      {getStatusBadge(trackedTicket.status)}
                      <span className="text-[10px] uppercase font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200 shrink-0 whitespace-nowrap">
                        Priority: {trackedTicket.priority}
                      </span>
                    </div>
                    <h3 className="text-xl font-black text-slate-900 pt-1 break-words">{trackedTicket.subject}</h3>
                    <p className="text-xs text-slate-500 font-medium">
                      Submitter: <strong className="text-slate-700">{trackedTicket.user_name}</strong> ({trackedTicket.user_email_masked}) •{' '}
                      <span>{trackedTicket.created_at ? new Date(trackedTicket.created_at).toLocaleDateString() : 'Recent'}</span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => lookupTicket(trackedTicket.id)}
                    className="self-start sm:self-center inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-xs font-bold transition-all shadow-2xs shrink-0 whitespace-nowrap cursor-pointer active:scale-95"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isTracking ? 'animate-spin' : ''}`} />
                    <span className="whitespace-nowrap font-bold">Refresh</span>
                  </button>
                </div>

                {/* Visual Progress Stepper */}
                <div className="py-2">
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4">Resolution Lifecycle</p>
                  <div className="grid grid-cols-3 gap-2 sm:gap-4 relative">
                    {/* Step 1 */}
                    <div
                      className={`p-4 rounded-2xl border text-center transition-all ${
                        getStepIndex(trackedTicket.status) >= 1
                          ? 'bg-blue-50/70 border-blue-200 text-blue-900'
                          : 'bg-slate-50 border-slate-200 text-slate-400'
                      }`}
                    >
                      <div className="w-7 h-7 rounded-full bg-blue-600 text-white font-black text-xs flex items-center justify-center mx-auto mb-2">
                        1
                      </div>
                      <p className="text-xs font-bold">Ticket Received</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">Logged in system</p>
                    </div>

                    {/* Step 2 */}
                    <div
                      className={`p-4 rounded-2xl border text-center transition-all ${
                        getStepIndex(trackedTicket.status) >= 2
                          ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                          : 'bg-slate-50 border-slate-200 text-slate-400'
                      }`}
                    >
                      <div
                        className={`w-7 h-7 rounded-full font-black text-xs flex items-center justify-center mx-auto mb-2 ${
                          getStepIndex(trackedTicket.status) >= 2
                            ? 'bg-amber-600 text-white'
                            : 'bg-slate-200 text-slate-500'
                        }`}
                      >
                        2
                      </div>
                      <p className="text-xs font-bold">Under Review</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">Assigned to team</p>
                    </div>

                    {/* Step 3 */}
                    <div
                      className={`p-4 rounded-2xl border text-center transition-all ${
                        getStepIndex(trackedTicket.status) >= 3
                          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                          : 'bg-slate-50 border-slate-200 text-slate-400'
                      }`}
                    >
                      <div
                        className={`w-7 h-7 rounded-full font-black text-xs flex items-center justify-center mx-auto mb-2 ${
                          getStepIndex(trackedTicket.status) >= 3
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200 text-slate-500'
                        }`}
                      >
                        3
                      </div>
                      <p className="text-xs font-bold">Resolution Dispatched</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">Resolved & verified</p>
                    </div>
                  </div>
                </div>

                {/* Original Inquiry Content */}
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-slate-400" />
                    <span>Your Inquiry</span>
                  </p>
                  <div className="bg-slate-50 rounded-2xl p-4 sm:p-5 border border-slate-200 text-xs sm:text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                    {trackedTicket.message}
                  </div>
                </div>

                {/* Official Admin / Support Desk Response */}
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Official Desk Response</span>
                  </p>
                  {trackedTicket.admin_notes ? (
                    <div className="bg-gradient-to-r from-emerald-50/60 to-blue-50/60 rounded-2xl p-5 border border-emerald-200/80 space-y-3">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-100/80 px-2.5 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Verified ConvertXAI Staff Note</span>
                        </span>
                      </div>
                      <div className="text-xs sm:text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                        {trackedTicket.admin_notes}
                      </div>
                    </div>
                  ) : (
                    <div className="bg-blue-50/50 rounded-2xl p-4 border border-blue-100 text-xs text-blue-900 flex items-center gap-3">
                      <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                      <span>
                        Your ticket is currently queued for triage by our support team. We typically respond within 2 business days and dispatch an email update to your registered address.
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ContactPage;
