// ConvertXAI — Official Razorpay Payment Gateway Modal
import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShieldCheck, X, Loader2, ArrowRight, Lock,
  Copy, Check, CheckCircle2, GraduationCap,
  Receipt
} from 'lucide-react';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import toast from 'react-hot-toast';

export interface PaymentPlan {
  id: string;
  name: string;
  price: number;
  period?: string;
  features?: { label: string; included: boolean }[];
  limits?: any;
}

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  plan: PaymentPlan;
  onPaymentSuccess: (transactionData: any) => void;
  onOpenStudentModal?: () => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  onClose,
  plan,
  onPaymentSuccess,
  onOpenStudentModal,
}) => {
  const { user, setUser } = useAuthStore();

  // Billing details
  const [billingName, setBillingName] = useState(user?.full_name || user?.username || 'Valued Customer');
  const [billingEmail, setBillingEmail] = useState(user?.email || '');
  const [billingPhone, setBillingPhone] = useState<string>('');

  // Processing & Order state
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStep, setProcessingStep] = useState<string>('');
  const [orderData, setOrderData] = useState<any>(null);
  const [isCreatingOrder, setIsCreatingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [orderRetryNonce, setOrderRetryNonce] = useState(0);

  // Completed Payment / Receipt state to maintain & display Payment ID and Transaction ID
  const [completedPayment, setCompletedPayment] = useState<any>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const lastSyncedUserIdRef = useRef<string | null>(user?.id ?? null);

  // Student plan is ₹99 (never accidentally ₹9)
  const totalAmount = plan.id === 'student' ? (plan.price >= 99 ? plan.price : 99) : plan.price;
  const subtotal = Math.round((totalAmount / 1.18) * 100) / 100;
  const gstAmount = Math.round((totalAmount - subtotal) * 100) / 100;

  // Sync customer billing fields from latest user profile (and reset if account switched)
  useEffect(() => {
    if (!isOpen || !user) return;
    const switchedAccount = lastSyncedUserIdRef.current !== user.id;
    lastSyncedUserIdRef.current = user.id;
    if (switchedAccount) {
      setBillingName(user.full_name || user.username || 'Valued Customer');
      setBillingEmail(user.email || '');
      return;
    }
    setBillingName((prev) => (!prev || prev === 'Valued Customer' ? user.full_name || user.username || prev : prev));
    setBillingEmail((prev) => (!prev ? user.email || '' : prev));
  }, [isOpen, user]);

  // Initialize secure order token and Razorpay order ID on modal open
  useEffect(() => {
    if (!isOpen) {
      setCompletedPayment(null);
      setOrderData(null);
      setOrderError(null);
      setIsProcessing(false);
      return;
    }

    let isMounted = true;
    setOrderData(null);
    setOrderError(null);
    setIsCreatingOrder(true);

    apiClient
      .post('/payments/create-order', {
        plan_id: plan.id,
        billing_name: billingName,
        billing_email: billingEmail,
      })
      .then(({ data }) => {
        if (!isMounted) return;
        if (!data?.razorpay_order_id) {
          setOrderData(null);
          setOrderError(
            data?.razorpay_order_error ||
              'Unable to initialize live Razorpay order right now. Please retry.'
          );
        } else {
          setOrderData(data);
          setOrderError(null);
        }
        setIsCreatingOrder(false);
      })
      .catch((err) => {
        console.error('Failed to create Razorpay order:', err);
        if (!isMounted) return;
        const detail =
          err?.response?.data?.detail ||
          err?.message ||
          'Failed to initialize Razorpay payment order. Please try again.';
        setOrderData(null);
        setOrderError(detail);
        setIsCreatingOrder(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, plan.id, orderRetryNonce]);

  if (!isOpen) return null;

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(label);
    toast.success(`${label} copied to clipboard!`);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if ((window as any).Razorpay) {
        resolve(true);
        return;
      }
      const existing = document.querySelector<HTMLScriptElement>('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
      if (existing) {
        existing.remove();
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(Boolean((window as any).Razorpay));
      script.onerror = () => {
        script.remove();
        resolve(false);
      };
      document.body.appendChild(script);
    });
  };

  const finalizeUpgradedUserState = (resultData: any) => {
    if (user) {
      const mergedUser = resultData?.user
        ? { ...user, ...resultData.user, conversions_used: resultData.user.conversions_used ?? 0, ai_requests_used: resultData.user.ai_requests_used ?? 0 }
        : { ...user, plan: plan.id as any, conversions_used: 0, ai_requests_used: 0 };
      setUser(mergedUser);
      if (typeof (apiClient as any).refreshSession === 'function') {
        void (apiClient as any).refreshSession({ force: true, retryTransient: false }).catch(() => {});
      }
    } else {
      localStorage.setItem('convertxai_active_plan', plan.id);
    }
    window.dispatchEvent(new Event('convertxai_plan_changed'));
  };

  const handleLaunchRazorpay = async () => {
    setIsProcessing(true);
    setProcessingStep('Initializing Razorpay Checkout SDK...');

    const isLoaded = await loadRazorpayScript();
    if (!isLoaded) {
      setIsProcessing(false);
      toast.error('Unable to load Razorpay Checkout SDK. Please check your internet connection.');
      return;
    }

    try {
      let currentOrder = orderData;
      if (!currentOrder?.razorpay_order_id) {
        setProcessingStep('Creating cryptographic order with Razorpay...');
        const orderRes = await apiClient.post('/payments/create-order', {
          plan_id: plan.id,
          billing_name: billingName,
          billing_email: billingEmail,
        });
        currentOrder = orderRes.data;
        if (!currentOrder?.razorpay_order_id) {
          const errMsg =
            currentOrder?.razorpay_order_error ||
            'Unable to create live Razorpay order. Please verify gateway settings or try again.';
          setOrderData(null);
          setOrderError(errMsg);
          setIsProcessing(false);
          toast.error(errMsg);
          return;
        }
        setOrderData(currentOrder);
        setOrderError(null);
      }

      const razorpayKey = currentOrder?.razorpay_key_id || import.meta.env.VITE_RAZORPAY_KEY_ID;
      if (!razorpayKey) {
        setIsProcessing(false);
        toast.error('Payment gateway is not configured for this environment.');
        return;
      }

      const reportPaymentFailure = async (failurePayload: {
        order_id: string;
        transaction_id?: string;
        error_code?: string;
        error_description?: string;
        error_reason?: string;
        error_step?: string;
        error_source?: string;
      }) => {
        try {
          await apiClient.post('/payments/record-failure', {
            ...failurePayload,
            plan_id: plan.id,
            amount: totalAmount,
            currency: 'INR',
            payment_method: 'Razorpay',
            billing_name: billingName,
            billing_email: billingEmail,
          });
        } catch {
          // Best-effort failure logging must never block error feedback to the user.
        }
      };

      const cleanPhone = billingPhone.trim();
      const prefill: Record<string, string> = {
        name: billingName.trim() || 'Valued Customer',
        email: billingEmail.trim(),
      };
      if (cleanPhone) {
        prefill.contact = cleanPhone;
      }

      const options = {
        key: razorpayKey,
        amount: Math.round(totalAmount * 100),
        currency: 'INR',
        name: 'ConvertXAI',
        description: `${plan.name} Subscription`,
        order_id: currentOrder.razorpay_order_id,
        prefill,
        notes: {
          plan_id: plan.id,
          order_id: currentOrder?.order_id,
        },
        theme: {
          color: '#4f46e5',
        },
        modal: {
          ondismiss: async () => {
            // Mobile UPI / app-switch recovery: verify with Razorpay API before assuming cancellation
            if (currentOrder?.razorpay_order_id && typeof (apiClient as any).get === 'function') {
              setIsProcessing(true);
              setProcessingStep('Confirming payment status...');
              try {
                const statusRes = await apiClient.get(`/payments/status/${currentOrder.razorpay_order_id}`);
                const st = statusRes?.data;
                if (st?.status === 'paid') {
                  const recoveredDetails = {
                    payment_id: st.transaction_id,
                    order_id: st.order_id || currentOrder.razorpay_order_id,
                    transaction_id: st.transaction_id,
                    invoice_number: `INV-CNTAI-2026-${String(st.transaction_id || '').slice(-6).toUpperCase()}`,
                    amount: st.amount || totalAmount,
                    plan_name: plan.name,
                    plan_id: plan.id,
                    date: st.timestamp || new Date().toLocaleString(),
                    billing_name: billingName,
                    billing_email: billingEmail,
                  };
                  setCompletedPayment(recoveredDetails);
                  finalizeUpgradedUserState(st);
                  setIsProcessing(false);
                  onPaymentSuccess(st);
                  toast.success(`Payment confirmed! Welcome to ConvertXAI ${plan.name}.`);
                  return;
                }
              } catch {
                // Ignore status lookup error and treat modal dismiss as cancelled
              }
            }
            setIsProcessing(false);
            toast('Payment checkout cancelled', { icon: 'ℹ️' });
          },
        },
        handler: async function (response: any) {
          setIsProcessing(true);
          setProcessingStep('Verifying cryptographic Razorpay payment authorization...');
          try {
            const verifyRes = await apiClient.post('/payments/verify', {
              order_id: currentOrder?.order_id || response.razorpay_order_id,
              order_token: currentOrder?.order_token,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              transaction_id: response.razorpay_payment_id,
              plan_id: plan.id,
              amount: totalAmount,
              payment_method: 'Razorpay',
              billing_name: billingName,
              billing_email: billingEmail,
            });

            const result = verifyRes.data;

            // Maintain and store payment details
            const paymentDetails = {
              payment_id: response.razorpay_payment_id,
              order_id: response.razorpay_order_id || currentOrder?.razorpay_order_id,
              transaction_id: result.transaction_id || response.razorpay_payment_id,
              signature: response.razorpay_signature,
              invoice_number: result.invoice_number,
              amount: totalAmount,
              plan_name: plan.name,
              plan_id: plan.id,
              date: result.timestamp || new Date().toLocaleString(),
              billing_name: billingName,
              billing_email: billingEmail,
            };

            setCompletedPayment(paymentDetails);
            finalizeUpgradedUserState(result);

            setIsProcessing(false);
            onPaymentSuccess(result);
            toast.success(`Payment verified via Razorpay! Welcome to ConvertXAI ${plan.name}.`);
          } catch (err: any) {
            await reportPaymentFailure({
              order_id: response?.razorpay_order_id || currentOrder?.razorpay_order_id || currentOrder?.order_id || `CNTAI_FAIL_${Date.now()}`,
              transaction_id: response?.razorpay_payment_id,
              error_code: 'VERIFICATION_FAILED',
              error_description: err.response?.data?.detail || 'Payment verification failed on server',
              error_step: 'payment_verification',
              error_source: 'backend',
            });
            setIsProcessing(false);
            toast.error(err.response?.data?.detail || 'Verification error with Razorpay. Please contact support.');
          }
        },
      };

      setIsProcessing(false);
      const rzpInstance = new (window as any).Razorpay(options);
      rzpInstance.on('payment.failed', function (resp: any) {
        setIsProcessing(false);
        const errInfo = resp?.error || {};
        void reportPaymentFailure({
          order_id: errInfo?.metadata?.order_id || currentOrder?.razorpay_order_id || currentOrder?.order_id || `CNTAI_FAIL_${Date.now()}`,
          transaction_id: errInfo?.metadata?.payment_id,
          error_code: errInfo?.code || 'GATEWAY_FAILED',
          error_description: errInfo?.description || 'Payment was declined or failed',
          error_reason: errInfo?.reason,
          error_step: errInfo?.step,
          error_source: errInfo?.source || 'razorpay',
        });
        toast.error(errInfo?.description || 'Payment was declined or cancelled');
      });
      rzpInstance.open();
    } catch (err: any) {
      const errDetail = err?.response?.data?.detail || 'Failed to launch Razorpay checkout';
      setOrderError(errDetail);
      setIsProcessing(false);
      toast.error(errDetail);
    }
  };

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !isProcessing) onClose();
      }}
      className="fixed inset-0 z-[999] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className="relative w-full max-w-[700px] bg-white border border-slate-200/90 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] my-auto text-slate-800"
      >
        {/* Top Header */}
        <div className="bg-gradient-to-r from-slate-50 via-white to-slate-50 px-4 sm:px-6 py-3 sm:py-3.5 border-b border-slate-200/80 flex items-center justify-between gap-3 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 shrink-0 rounded-xl bg-gradient-to-br from-indigo-600 via-brand-600 to-indigo-700 flex items-center justify-center shadow-md text-white">
              <ShieldCheck className="w-5 h-5 shrink-0" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="font-extrabold text-slate-900 text-base sm:text-lg tracking-tight leading-tight block">
                ConvertXAI Checkout
              </span>
              <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-0.5 leading-snug">
                Official Razorpay Gateway • Instant Tier Activation
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={isProcessing}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-xl bg-slate-100 hover:bg-slate-200 transition-colors disabled:opacity-30 shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Processing State Overlay */}
        <AnimatePresence>
          {isProcessing && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-30 bg-white/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center"
            >
              <div className="w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center justify-center mb-5 shadow-lg">
                <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
              </div>
              <h3 className="text-xl font-black text-slate-900 mb-2">Connecting to Razorpay</h3>
              <p className="text-indigo-700 text-xs sm:text-sm font-semibold max-w-sm mb-4">
                {processingStep}
              </p>
              <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 px-3.5 py-1.5 rounded-full border border-slate-200 shadow-xs">
                <Lock className="w-3.5 h-3.5 text-emerald-600" />
                <span className="font-medium">Encrypted Session • Do not close or refresh</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Content Body: Receipt Screen vs Checkout Screen */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-white">
          {completedPayment ? (
            /* ── SUCCESS RECEIPT SCREEN (Maintains Payment ID & Transaction ID) ── */
            <div className="space-y-5 animate-fade-in">
              <div className="text-center space-y-2">
                <div className="w-16 h-16 rounded-2xl bg-emerald-100 border border-emerald-300 flex items-center justify-center mx-auto text-emerald-600 shadow-md">
                  <CheckCircle2 className="w-9 h-9" />
                </div>
                <h3 className="text-2xl font-black text-slate-900">Payment Successfully Verified!</h3>
                <p className="text-sm text-slate-600 max-w-md mx-auto">
                  Your payment was captured by <strong className="text-indigo-700">Razorpay</strong>. Your account has been upgraded to the <strong className="text-slate-900">{completedPayment.plan_name}</strong> tier.
                </p>
              </div>

              {/* Official Tax Invoice & Transaction Credentials Card */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div className="flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-indigo-600" />
                    <span className="text-xs font-black uppercase tracking-wider text-slate-700">Official Payment Receipt</span>
                  </div>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                    Status: PAID
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {/* Razorpay Payment ID */}
                  <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-xs">
                    <div className="flex items-center justify-between text-slate-500 mb-1">
                      <span className="font-medium">Razorpay Payment ID</span>
                      <button
                        onClick={() => copyToClipboard(completedPayment.payment_id, 'Payment ID')}
                        className="text-indigo-600 hover:text-indigo-800 p-1 rounded"
                        title="Copy Payment ID"
                      >
                        {copiedField === 'Payment ID' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <p className="font-mono font-bold text-slate-900 break-all">{completedPayment.payment_id}</p>
                  </div>

                  {/* Razorpay Order ID */}
                  <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-xs">
                    <div className="flex items-center justify-between text-slate-500 mb-1">
                      <span className="font-medium">Razorpay Order ID</span>
                      <button
                        onClick={() => copyToClipboard(completedPayment.order_id, 'Order ID')}
                        className="text-indigo-600 hover:text-indigo-800 p-1 rounded"
                        title="Copy Order ID"
                      >
                        {copiedField === 'Order ID' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <p className="font-mono font-bold text-slate-900 break-all">{completedPayment.order_id || 'N/A'}</p>
                  </div>

                  {/* Transaction ID */}
                  <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-xs">
                    <div className="flex items-center justify-between text-slate-500 mb-1">
                      <span className="font-medium">Transaction ID</span>
                      <button
                        onClick={() => copyToClipboard(completedPayment.transaction_id, 'Transaction ID')}
                        className="text-indigo-600 hover:text-indigo-800 p-1 rounded"
                        title="Copy Transaction ID"
                      >
                        {copiedField === 'Transaction ID' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <p className="font-mono font-bold text-slate-900 break-all">{completedPayment.transaction_id}</p>
                  </div>

                  {/* Invoice Number */}
                  <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-xs">
                    <div className="flex items-center justify-between text-slate-500 mb-1">
                      <span className="font-medium">Invoice Number</span>
                      <button
                        onClick={() => copyToClipboard(completedPayment.invoice_number, 'Invoice Number')}
                        className="text-indigo-600 hover:text-indigo-800 p-1 rounded"
                        title="Copy Invoice Number"
                      >
                        {copiedField === 'Invoice Number' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <p className="font-mono font-bold text-slate-900 break-all">{completedPayment.invoice_number}</p>
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span>Amount Paid: <strong className="text-slate-900 text-sm font-black">₹{completedPayment.amount}.00 INR</strong></span>
                  <span>Date: <strong className="text-slate-800">{completedPayment.date}</strong></span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-md transition-all text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Continue to Workspace</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            /* ── DIRECT RAZORPAY CHECKOUT SCREEN ── */
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5 items-stretch">
                {/* Left: Plan Summary & Price Details */}
                <div className="md:col-span-6 bg-slate-50 border border-slate-200/90 rounded-2xl p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-[11px] uppercase tracking-wider text-slate-500 font-bold">Selected Subscription</span>
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200 shadow-xs">
                        Monthly Plan
                      </span>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-3 mb-2.5 shadow-xs">
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <div>
                          <h4 className="font-black text-slate-900 text-base">{plan.name}</h4>
                          <p className="text-[11px] text-slate-500 font-medium">30 days full premium access</p>
                        </div>
                        <span className="font-black text-xl text-slate-900 whitespace-nowrap">₹{totalAmount}</span>
                      </div>

                      {plan.id === 'student' && plan.price > 99 && (
                        <div className="mt-2.5 pt-2.5 border-t border-amber-200 bg-amber-50 -mx-3.5 -mb-3.5 p-3 rounded-b-xl">
                          <div className="flex items-start gap-2">
                            <GraduationCap className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                            <div>
                              <p className="text-[11px] font-bold text-amber-900">Student Program Available</p>
                              <p className="text-[11px] text-amber-800 leading-snug mt-0.5">
                                Verified students pay just <strong className="text-emerald-700 font-bold">₹99 / month</strong>!
                              </p>
                              {onOpenStudentModal && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onOpenStudentModal();
                                  }}
                                  className="mt-1 text-[11px] font-bold text-amber-700 hover:text-amber-900 underline inline-flex items-center gap-1"
                                >
                                  Verify Student ID (Get for ₹99) →
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {plan.id === 'student' && plan.price <= 99 && (
                        <div className="mt-2.5 pt-2 border-t border-emerald-200 text-[11px] text-emerald-800 flex items-center gap-1.5 font-semibold">
                          <span>✓ Verified Student Discount: ₹99/mo applied</span>
                        </div>
                      )}
                    </div>

                    {/* Price Breakdown */}
                    <div className="space-y-1.5 text-xs text-slate-600 border-b border-slate-200 pb-2.5 mb-2.5">
                      <div className="flex justify-between">
                        <span>Base Plan Price</span>
                        <span className="text-slate-800 font-semibold">₹{subtotal.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>GST (18% Included)</span>
                        <span className="text-slate-800 font-semibold">₹{gstAmount.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-emerald-700 font-medium">
                        <span>Payment Processing Fee</span>
                        <span className="font-bold">FREE</span>
                      </div>
                    </div>

                    {/* Total Amount */}
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-slate-800">Total Payable</span>
                      <span className="text-2xl font-black text-indigo-700 tracking-tight whitespace-nowrap">₹{totalAmount}.00</span>
                    </div>
                  </div>

                  <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl px-3 py-2 text-[11px] font-medium text-emerald-900 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="min-[380px]:whitespace-nowrap leading-snug">Instant activation • 7-day refund guarantee</span>
                  </div>
                </div>

                {/* Right: Customer Billing Details & Razorpay Launch */}
                <div className="md:col-span-6 flex flex-col justify-between gap-3">
                  <div className="space-y-2.5">
                    <span className="text-[11px] uppercase tracking-wider text-slate-500 font-bold block">
                      Customer Billing Information
                    </span>

                    <div className="space-y-2">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-0.5">Full Name</label>
                        <input
                          type="text"
                          value={billingName}
                          onChange={(e) => setBillingName(e.target.value)}
                          placeholder="Your full name"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-slate-900 text-xs focus:bg-white focus:border-indigo-500 outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-0.5">Billing Email (For Tax Invoice)</label>
                        <input
                          type="email"
                          value={billingEmail}
                          onChange={(e) => setBillingEmail(e.target.value)}
                          placeholder="billing.email@example.com"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-slate-900 text-xs focus:bg-white focus:border-indigo-500 outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-0.5">Phone Number (Optional — for Payment OTP)</label>
                        <input
                          type="tel"
                          value={billingPhone}
                          onChange={(e) => setBillingPhone(e.target.value)}
                          placeholder="Optional mobile number (e.g. +91 98XXXXXXXX)"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-slate-900 text-xs focus:bg-white focus:border-indigo-500 outline-none"
                        />
                      </div>
                    </div>

                    {/* What's supported in Razorpay */}
                    <div className="bg-gradient-to-br from-indigo-50/70 to-slate-50 border border-indigo-100 rounded-xl p-2.5 sm:p-3 text-xs space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-800 text-[11px]">Channels Supported by Razorpay:</span>
                        <span className="font-mono text-[10px] text-indigo-700 font-bold bg-white/90 px-2 py-0.5 rounded-md border border-indigo-200/70 whitespace-nowrap shrink-0">
                          PCI-DSS L1
                        </span>
                      </div>
                      <div className="grid grid-cols-1 min-[440px]:grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] text-slate-600 font-medium">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span className="truncate">UPI, GPay &amp; PhonePe</span>
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span className="truncate">Credit &amp; Debit Cards</span>
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span className="truncate">50+ NetBanking</span>
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span className="truncate">Wallets &amp; PayLater</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Order Error Banner */}
                  {orderError && !isCreatingOrder && (
                    <div
                      role="alert"
                      className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800 space-y-1.5"
                    >
                      <p className="font-semibold leading-snug">{orderError}</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setOrderRetryNonce((n) => n + 1)}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700 transition-colors cursor-pointer"
                        >
                          Retry Order
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Primary Razorpay Action Button */}
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={handleLaunchRazorpay}
                      disabled={isProcessing || isCreatingOrder || (Boolean(orderError) && !orderData?.razorpay_order_id)}
                      className="w-full py-3 bg-gradient-to-r from-indigo-600 via-brand-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white font-black rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 text-sm cursor-pointer active:scale-[0.99] disabled:opacity-50"
                    >
                      {isCreatingOrder ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Preparing Razorpay Checkout...</span>
                        </>
                      ) : (
                        <>
                          <span>Pay ₹{totalAmount} with Razorpay</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                    <p className="text-center text-[10px] text-slate-400 mt-1.5 leading-snug">
                      Secured by 256-bit encryption • Live test credentials active
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </div>,
    document.body
  );
};
