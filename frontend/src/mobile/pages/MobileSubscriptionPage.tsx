// ConvertXAI — Mobile Subscription Screen
import React from 'react';
import { motion } from 'framer-motion';
import { Check, Crown, Star, Zap, ArrowRight } from 'lucide-react';
import { MobileLayout } from '../components/MobileLayout';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { getPlanTierIndex } from '@/utils/tools';

interface PlanFeature {
  text: string;
  included: boolean;
}

interface Plan {
  id: string;
  name: string;
  icon: React.ReactNode;
  color: string;
  bg: string;
  features: PlanFeature[];
  highlighted?: boolean;
  badge?: string;
}

const plans: Plan[] = [
  {
    id: 'free',
    name: 'FREE',
    icon: <Star className="w-6 h-6" />,
    color: '#64748b',
    bg: '#f1f5f9',
    features: [
      { text: '10 files per day', included: true },
      { text: '50 MB per file', included: true },
      { text: 'Basic tools', included: true },
      { text: 'Standard speed', included: true },
      { text: 'AI tools', included: false },
      { text: 'Priority processing', included: false },
    ],
  },
  {
    id: 'student',
    name: 'STUDENT',
    icon: <Star className="w-6 h-6" />,
    color: '#d97706',
    bg: '#fffbeb',
    features: [
      { text: '100 files / month', included: true },
      { text: '50 MB per file', included: true },
      { text: '50 AI requests / month', included: true },
      { text: '5 GB storage', included: true },
      { text: 'Batch Zip processing', included: true },
      { text: 'REST API access', included: false },
    ],
  },
  {
    id: 'pro',
    name: 'PRO',
    icon: <Zap className="w-6 h-6" />,
    color: '#dc2626',
    bg: '#fef2f2',
    highlighted: true,
    badge: 'Most Popular',
    features: [
      { text: '1,000 files / month', included: true },
      { text: '200 MB per file', included: true },
      { text: 'AI tools', included: true },
      { text: 'Priority processing', included: true },
      { text: '25 GB storage', included: true },
      { text: 'Team access', included: false },
    ],
  },
  {
    id: 'business',
    name: 'BUSINESS',
    icon: <Crown className="w-6 h-6" />,
    color: '#0f172a',
    bg: '#f1f5f9',
    features: [
      { text: 'Unlimited files', included: true },
      { text: '500 MB per file', included: true },
      { text: 'All AI models', included: true },
      { text: 'Fastest processing', included: true },
      { text: '100 GB storage', included: true },
      { text: 'Team access', included: true },
    ],
  },
  {
    id: 'enterprise',
    name: 'ENTERPRISE',
    icon: <Crown className="w-6 h-6" />,
    color: '#b91c1c',
    bg: '#fef2f2',
    features: [
      { text: 'Unlimited VIP SLA', included: true },
      { text: '1 GB+ per file', included: true },
      { text: 'Unlimited AI credits', included: true },
      { text: 'Dedicated REST API', included: true },
      { text: '200 GB storage', included: true },
      { text: 'Team access', included: true },
    ],
  },
];

const MobileSubscriptionPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const currentPlan = (user?.plan || 'free').toLowerCase();
  const activeTierIdx = getPlanTierIndex(currentPlan);

  return (
    <MobileLayout title="Subscription" showBack>
      <div className="mobile-subscription-page">
        {/* Plan Cards */}
        <div className="mobile-sub-cards">
          {plans.map((plan, i) => {
            const isCurrent = currentPlan === plan.id;
            const isLocked = isCurrent || currentPlan === 'enterprise' || getPlanTierIndex(plan.id) < activeTierIdx;

            return (
              <motion.div
                key={plan.id}
                className={`mobile-sub-card ${plan.highlighted ? 'highlighted' : ''} ${isCurrent ? 'current' : ''}`}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: i * 0.1 }}
              >
                {plan.badge && (
                  <div className="mobile-sub-badge" style={{ background: plan.color }}>
                    {plan.badge}
                  </div>
                )}
                {isCurrent && (
                  <div className="mobile-sub-current-badge">Already Current Plan</div>
                )}
                <div className="mobile-sub-card-header">
                  <div className="mobile-sub-icon" style={{ background: plan.bg, color: plan.color }}>
                    {plan.icon}
                  </div>
                  <h3 className="mobile-sub-plan-name" style={{ color: plan.color }}>{plan.name}</h3>
                </div>
                <div className="mobile-sub-price">
                  <span className="mobile-sub-period">
                    {isCurrent ? 'Already current plan' : isLocked ? `Included in ${currentPlan.toUpperCase()} tier` : 'Available upgrade'}
                  </span>
                </div>
                <div className="mobile-sub-features">
                  {plan.features.map((f, fi) => (
                    <div key={fi} className={`mobile-sub-feature ${f.included ? '' : 'disabled'}`}>
                      <Check className={`w-4 h-4 ${f.included ? 'text-green-500' : 'text-slate-300'}`} />
                      <span>{f.text}</span>
                    </div>
                  ))}
                </div>
                <button
                  className={`mobile-sub-cta ${plan.highlighted ? 'primary' : ''} ${isLocked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
                  style={plan.highlighted && !isLocked ? { background: 'linear-gradient(135deg, #dc2626, #ea580c)' } : {}}
                  onClick={() => {
                    if (!isLocked) navigate('/dashboard/subscription');
                  }}
                  disabled={isLocked}
                >
                  {isCurrent
                    ? 'Already Current Plan'
                    : isLocked
                      ? `Included in ${currentPlan.toUpperCase()} Tier`
                      : `Upgrade to ${plan.name}`}
                  {!isLocked && <ArrowRight className="w-4 h-4" />}
                </button>
              </motion.div>
            );
          })}
        </div>
      </div>
    </MobileLayout>
  );
};

export default MobileSubscriptionPage;
