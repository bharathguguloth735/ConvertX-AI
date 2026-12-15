
/**
 * @fileoverview Post-Conversion User Rating and Feedback Modal Component.
 * Allows users to submit star ratings (1-5) and qualitative feedback after completing
 * file conversions, triggering celebratory animations and API persistence.
 */
import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Star, X, MessageSquare, Send, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { ratingApi } from '@/api/ratingApi';

/**
 * Props for configuring the `RatingModal` dialog component.
 */
export interface RatingModalProps {
  /**
   * The identifier of the conversion tool just utilized (e.g., 'pdf_merge', 'video_cut').
   */
  toolType: string;

  /**
   * Optional broad tool category (e.g., 'pdf', 'audio', 'video', 'ai').
   */
  category?: string;

  /**
   * Optional anonymous session or job identifier for correlating feedback.
   */
  sessionId?: string;

  /**
   * Callback invoked when the modal is closed, dismissed, or auto-completed.
   */
  onDismiss: () => void;
}

const STAR_LABELS = ['', 'Poor', 'Fair', 'Good', 'Great', 'Excellent!'];

/**
 * `RatingModal` Component
 *
 * Renders an animated modal dialog prompting the user to submit an interactive star rating (1-5)
 * and optional qualitative feedback after completing a file processing action.
 *
 * @param {RatingModalProps} props - Component properties.
 * @returns {React.ReactElement} The accessible feedback modal.
 *
 * @example
 * ```tsx
 * {showRating && (
 *   <RatingModal
 *     toolType="pdf_compress"
 *     category="pdf"
 *     sessionId={currentJobId}
 *     onDismiss={() => setShowRating(false)}
 *   />
 * )}
 * ```
 */
const RatingModal: React.FC<RatingModalProps> = ({
  toolType,
  category,
  sessionId,
  onDismiss,
}) => {
  const [hovered, setHovered] = useState(0);
  const [selected, setSelected] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = useCallback(async () => {
    if (selected === 0) {
      toast.error('Please select a star rating first');
      return;
    }
    setSubmitting(true);
    try {
      await ratingApi.submitRating({
        tool_type: toolType,
        category,
        stars: selected,
        comment: comment.trim() || undefined,
        session_id: sessionId,
      });
      setSubmitted(true);
      // Auto-dismiss after showing thank-you state
      setTimeout(onDismiss, 2200);
    } catch {
      toast.error('Could not submit rating. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }, [selected, comment, toolType, category, sessionId, onDismiss]);

  const activeStars = hovered || selected;
  const starColor = (i: number) => {
    if (i <= activeStars) {
      if (activeStars <= 2) return '#ef4444'; // red for 1-2
      if (activeStars === 3) return '#f59e0b'; // amber for 3
      return '#10b981'; // emerald for 4-5
    }
    return 'transparent';
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 28, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 16, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 300, damping: 28 }}
      className="relative rounded-2xl overflow-hidden border border-slate-200 shadow-xl bg-white"
      id="rating-modal"
    >
      {/* Gradient top bar */}
      <div className="h-1 w-full bg-gradient-to-r from-brand-500 via-accent-500 to-emerald-400" />

      {/* Dismiss button */}
      {!submitted && (
        <button
          onClick={onDismiss}
          className="absolute top-3 right-3 text-slate-400 hover:text-slate-600 transition-colors p-1 rounded-lg hover:bg-slate-100"
          id="rating-dismiss-btn"
          aria-label="Dismiss rating"
        >
          <X className="w-4 h-4" />
        </button>
      )}

      <AnimatePresence mode="wait">
        {submitted ? (
          /* ── Thank You State ── */
          <motion.div
            key="thankyou"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 22 }}
            className="flex flex-col items-center justify-center py-8 px-6 text-center"
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.1, type: 'spring', stiffness: 300, damping: 18 }}
              className="w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center mb-4"
            >
              <CheckCircle2 className="w-7 h-7 text-emerald-600" />
            </motion.div>
            <h3 className="text-slate-900 font-bold text-lg mb-1">Thank you! 🎉</h3>
            <p className="text-slate-500 text-sm">
              Your feedback helps us improve ConvertXAI.
            </p>
            {/* Stars replay animation */}
            <motion.div
              className="flex gap-1.5 mt-4"
              initial="hidden"
              animate="visible"
              variants={{ visible: { transition: { staggerChildren: 0.08 } } }}
            >
              {Array.from({ length: selected }, (_, i) => (
                <motion.div
                  key={i}
                  variants={{
                    hidden: { opacity: 0, scale: 0.4, rotate: -20 },
                    visible: { opacity: 1, scale: 1, rotate: 0 },
                  }}
                  transition={{ type: 'spring', stiffness: 280, damping: 18 }}
                >
                  <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
                </motion.div>
              ))}
            </motion.div>
          </motion.div>
        ) : (
          /* ── Rating State ── */
          <motion.div
            key="rating"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="p-5"
          >
            {/* Header */}
            <div className="flex items-center gap-2 mb-1">
              <div className="w-7 h-7 rounded-lg bg-brand-50 flex items-center justify-center">
                <MessageSquare className="w-3.5 h-3.5 text-brand-600" />
              </div>
              <p className="text-slate-900 font-bold text-sm">Rate your experience</p>
            </div>
            <p className="text-slate-500 text-xs mb-4 pl-9">
              How did the conversion go? Your rating takes 5 seconds.
            </p>

            {/* Star picker */}
            <div className="flex items-center justify-center gap-2 mb-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <motion.button
                  key={i}
                  id={`rating-star-${i}`}
                  whileHover={{ scale: 1.25, rotate: i % 2 === 0 ? 8 : -8 }}
                  whileTap={{ scale: 0.9 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 20 }}
                  onMouseEnter={() => setHovered(i)}
                  onMouseLeave={() => setHovered(0)}
                  onClick={() => setSelected(i)}
                  className="focus:outline-none"
                  aria-label={`Rate ${i} star${i > 1 ? 's' : ''}`}
                >
                  <Star
                    className="w-9 h-9 transition-colors duration-150"
                    style={{
                      fill: starColor(i),
                      color: i <= activeStars ? starColor(i) : '#cbd5e1',
                      filter:
                        i <= activeStars
                          ? `drop-shadow(0 0 6px ${starColor(i)}88)`
                          : 'none',
                    }}
                  />
                </motion.button>
              ))}
            </div>

            {/* Label */}
            <AnimatePresence mode="wait">
              <motion.p
                key={activeStars}
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.15 }}
                className="text-center text-xs font-semibold mb-4 h-4"
                style={{ color: activeStars ? starColor(activeStars) : '#94a3b8' }}
              >
                {STAR_LABELS[activeStars] || 'Tap a star to rate'}
              </motion.p>
            </AnimatePresence>

            {/* Comment box — slides in after a star is selected */}
            <AnimatePresence>
              {selected > 0 && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.25 }}
                  className="mb-4 overflow-hidden"
                >
                  <div className="relative">
                    <MessageSquare className="absolute left-3 top-3 w-3.5 h-3.5 text-slate-400" />
                    <textarea
                      id="rating-comment"
                      value={comment}
                      onChange={(e) => setComment(e.target.value.slice(0, 500))}
                      placeholder="Optional: tell us what went well or what we can improve…"
                      rows={2}
                      className="w-full pl-8 pr-3 py-2.5 text-xs rounded-xl border border-slate-200 bg-slate-50 text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-400 focus:border-brand-300 resize-none transition-all"
                    />
                    {comment.length > 0 && (
                      <span className="absolute bottom-2 right-3 text-[10px] text-slate-400">
                        {comment.length}/500
                      </span>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Action buttons */}
            <div className="flex gap-2">
              <button
                onClick={onDismiss}
                className="flex-1 py-2 text-xs text-slate-500 hover:text-slate-700 border border-slate-200 rounded-xl hover:bg-slate-50 transition-all font-medium"
                id="rating-skip-btn"
              >
                Skip
              </button>
              <motion.button
                id="rating-submit-btn"
                onClick={handleSubmit}
                disabled={selected === 0 || submitting}
                whileTap={{ scale: 0.96 }}
                className={`flex-1 py-2 text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-all ${selected > 0
                    ? 'bg-gradient-to-r from-brand-500 to-accent-500 text-white shadow-md shadow-brand-500/25 hover:shadow-lg hover:shadow-brand-500/30'
                    : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  }`}
              >
                {submitting ? (
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 0.8, ease: 'linear' }}
                    className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full"
                  />
                ) : (
                  <>
                    <Send className="w-3 h-3" />
                    Submit
                  </>
                )}
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export default RatingModal;
