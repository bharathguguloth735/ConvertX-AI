// DocuFlow AI — Mobile Subscription Screen
import React from 'react';
import { motion } from 'framer-motion';
import { Check, Crown, Star, Zap, ArrowRight } from 'lucide-react';
import { MobileLayout } from '../components/MobileLayout';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';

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
    id: 'pro',
    name: 'PRO',
    icon: <Zap className="w-6 h-6" />,
    color: '#6366f1',
    bg: '#eef2ff',
    highlighted: true,
    badge: 'Most Popular',
    features: [
      { text: '100 files per day', included: true },
      { text: '200 MB per file', included: true },
      { text: 'AI tools', included: true },
      { text: 'Priority processing', included: true },
      { text: '10 GB storage', included: true },
      { text: 'Team access', included: false },
    ],
  },
  {
    id: 'business',
    name: 'BUSINESS',
    icon: <Crown className="w-6 h-6" />,
    color: '#f59e0b',
    bg: '#fffbeb',
    features: [
      { text: 'Unlimited files', included: true },
      { text: '500 MB per file', included: true },
      { text: 'All AI models', included: true },
      { text: 'Fastest processing', included: true },
      { text: '100 GB storage', included: true },
      { text: 'Team access', included: true },
    ],
  },
];

const MobileSubscriptionPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const currentPlan = user?.plan || 'free';

  return (
    <MobileLayout title="Subscription" showBack>
      <div className="mobile-subscription-page">
        {/* Plan Cards */}
        <div className="mobile-sub-cards">
          {plans.map((plan, i) => (
            <motion.div
              key={plan.id}
              className={`mobile-sub-card ${plan.highlighted ? 'highlighted' : ''} ${currentPlan === plan.id ? 'current' : ''}`}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: i * 0.1 }}
            >
              {plan.badge && (
                <div className="mobile-sub-badge" style={{ background: plan.color }}>
                  {plan.badge}
                </div>
              )}
              {currentPlan === plan.id && (
                <div className="mobile-sub-current-badge">Current Plan</div>
              )}
              <div className="mobile-sub-card-header">
                <div className="mobile-sub-icon" style={{ background: plan.bg, color: plan.color }}>
                  {plan.icon}
                </div>
                <h3 className="mobile-sub-plan-name" style={{ color: plan.color }}>{plan.name}</h3>
              </div>
              <div className="mobile-sub-price">
                <span className="mobile-sub-period">
                  {currentPlan === plan.id ? 'Current plan' : 'Available'}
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
                className={`mobile-sub-cta ${plan.highlighted ? 'primary' : ''}`}
                style={plan.highlighted ? { background: `linear-gradient(135deg, ${plan.color}, #a855f7)` } : {}}
                onClick={() => navigate('/dashboard/subscription')}
                disabled={currentPlan === plan.id}
              >
                {currentPlan === plan.id ? 'Current Plan' : 'Upgrade'}
                {currentPlan !== plan.id && <ArrowRight className="w-4 h-4" />}
              </button>
            </motion.div>
          ))}
        </div>
      </div>
    </MobileLayout>
  );
};

export default MobileSubscriptionPage;
