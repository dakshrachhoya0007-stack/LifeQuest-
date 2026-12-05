import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Monitor,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  FeedbackCategory,
  FeedbackDeviceInfo,
  FeedbackPriority,
  FeedbackReportRecord,
} from '../../types/game';
import {
  FEEDBACK_CATEGORY_OPTIONS,
  FEEDBACK_PRIORITY_OPTIONS,
  captureDeviceInfoSnapshot,
  submitFeedbackReport,
} from '../../services/feedbackService';
import { CATEGORY_META } from './feedbackUiUtils';
import { LQ_EASE } from '../Motion/RpgMotionPrimitives';
import { pushCyberToast } from '../../utils/cyberToastBus';

interface FeedbackSubmitFormProps {
  userId?: string;
  username?: string;
  initialCategory?: FeedbackCategory;
  onSubmitted: (report: FeedbackReportRecord) => void;
  onViewMyReports: () => void;
}

export const FeedbackSubmitForm: React.FC<FeedbackSubmitFormProps> = ({
  userId,
  username,
  initialCategory,
  onSubmitted,
  onViewMyReports,
}) => {
  const prefersReduced = useReducedMotion();
  const [category, setCategory] = useState<FeedbackCategory>(
    initialCategory || 'Bug Report'
  );
  const [priority, setPriority] = useState<FeedbackPriority>('Medium');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  // Optional structured bug/repro fields
  const [showOptionalDetails, setShowOptionalDetails] = useState(
    !initialCategory || initialCategory === 'Bug Report'
  );
  const [reproductionSteps, setReproductionSteps] = useState('');
  const [expectedBehavior, setExpectedBehavior] = useState('');
  const [actualBehavior, setActualBehavior] = useState('');

  // Optional device info capture (opt-out supported)
  const [includeDeviceInfo, setIncludeDeviceInfo] = useState(true);
  const [deviceInfo] = useState<FeedbackDeviceInfo>(() => captureDeviceInfoSnapshot());

  // Optional screenshot attachment
  const [attachmentDataUrl, setAttachmentDataUrl] = useState<string | null>(null);
  const [attachmentFilename, setAttachmentFilename] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedReport, setConfirmedReport] = useState<FeedbackReportRecord | null>(null);

  useEffect(() => {
    if (initialCategory) {
      setCategory(initialCategory);
      setConfirmedReport(null);
      setShowOptionalDetails(CATEGORY_META[initialCategory]?.isBugLike ?? false);
    }
  }, [initialCategory]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedMimes = new Set(['image/png', 'image/jpeg', 'image/webp']);
    if (!allowedMimes.has(file.type)) {
      setErrorMsg('Unsupported screenshot format. Please choose PNG, JPEG, or WebP.');
      e.target.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setErrorMsg('Screenshot exceeds the 2 MB limit.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachmentDataUrl(reader.result);
        setAttachmentFilename(file.name);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const clearAttachment = () => {
    setAttachmentDataUrl(null);
    setAttachmentFilename(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;

    const cleanTitle = title.trim();
    const cleanDesc = description.trim();

    if (cleanTitle.length < 3) {
      setErrorMsg('Please enter a concise title (at least 3 characters).');
      return;
    }
    if (cleanDesc.length < 10) {
      setErrorMsg('Please provide meaningful details (at least 10 characters).');
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await submitFeedbackReport({
        userId,
        username,
        category,
        priority,
        status: 'Pending',
        title: cleanTitle,
        description: cleanDesc,
        reproductionSteps: reproductionSteps.trim() || null,
        expectedBehavior: expectedBehavior.trim() || null,
        actualBehavior: actualBehavior.trim() || null,
        deviceInfo: includeDeviceInfo ? deviceInfo : null,
        attachmentDataUrl,
        attachmentFilename,
      });

      if (!res.success || !res.report) {
        setErrorMsg(res.error || 'Could not record your submission.');
        return;
      }

      setTitle('');
      setDescription('');
      setReproductionSteps('');
      setExpectedBehavior('');
      setActualBehavior('');
      clearAttachment();
      setConfirmedReport(res.report);
      onSubmitted(res.report);

      pushCyberToast({
        title: `Ticket ${res.report.ticketNumber} Received`,
        message: `Logged under ${res.report.category}. Track updates anytime in My Feedback.`,
        rarity: 'rare',
      });
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  if (confirmedReport) {
    return (
      <motion.div
        initial={prefersReduced ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: LQ_EASE }}
        className="rounded-2xl border border-[#E7B94F]/45 bg-gradient-to-br from-[#1C1232]/95 via-[#130D24]/95 to-[#100D1C]/95 p-6 sm:p-8 space-y-6 shadow-[0_24px_60px_-18px_rgba(102,56,184,0.45)]"
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 border-b border-[#6638B8]/30 pb-5">
          <div className="w-12 h-12 rounded-xl bg-[#35D69A]/15 border border-[#35D69A]/45 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6 text-[#35D69A]" />
          </div>
          <div className="space-y-1">
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#E7B94F] font-bold">
              Submission Confirmed
            </div>
            <h2 className="font-['Cinzel'] text-xl sm:text-2xl font-black text-[#F6F1FF]">
              Ticket {confirmedReport.ticketNumber}
            </h2>
            <p className="text-xs text-[#C4B7E0]">
              Your {confirmedReport.category} report is saved with status{' '}
              <span className="font-semibold text-[#FFD978]">{confirmedReport.status}</span>. Moderator replies and status updates appear live in your in-app notifications.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#9A8BB8]">Subject</div>
            <div className="mt-1 font-semibold text-[#F6F1FF]">{confirmedReport.title}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#9A8BB8]">Category · Priority</div>
            <div className="mt-1 font-semibold text-[#D6B8FF]">
              {confirmedReport.category} · {confirmedReport.priority}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#9A8BB8]">Submission ID</div>
            <div className="mt-1 font-mono text-[#FFD978] tabular-nums">{confirmedReport.ticketNumber}</div>
            <div className="mt-0.5 font-mono text-[10px] text-[#8E7FB0] truncate" title={confirmedReport.id}>
              {confirmedReport.id}
            </div>
          </div>
        </div>

        {confirmedReport.category === 'Feature Request' && (
          <div className="rounded-xl border border-[#A875FF]/35 bg-[#24143D]/60 px-4 py-3 text-xs text-[#D6C8F2]">
            Feature Requests remain private until reviewed and approved by an administrator for the public Community Feature Requests board.
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={onViewMyReports}
            className="rounded-xl bg-gradient-to-r from-[#E7B94F] to-[#FFD978] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#150E26] shadow-lg shadow-[#E7B94F]/20 hover:brightness-105 transition cursor-pointer"
          >
            Track in My Feedback
          </button>
          <button
            type="button"
            onClick={() => setConfirmedReport(null)}
            className="rounded-xl border border-[#6638B8]/50 bg-[#24143D]/70 px-5 py-2.5 text-xs font-semibold text-[#E8DEFF] hover:border-[#A875FF] transition cursor-pointer"
          >
            Submit Another Report
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-[#6638B8]/40 bg-[#140E26]/92 p-5 sm:p-7 space-y-6 shadow-[0_24px_60px_-20px_rgba(16,13,28,0.95)]"
    >
      {/* Category Grid */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <label className="text-xs font-['Cinzel'] font-bold uppercase tracking-wider text-[#FFD978]">
            Category
          </label>
          <span className="text-[11px] text-[#9A8BB8]">
            {CATEGORY_META[category]?.subtitle}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {FEEDBACK_CATEGORY_OPTIONS.map(opt => {
            const active = category === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  setCategory(opt);
                  setShowOptionalDetails(CATEGORY_META[opt].isBugLike);
                }}
                className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'border-[#E7B94F]/80 bg-gradient-to-br from-[#6638B8]/45 to-[#E7B94F]/15 text-[#FFF7E0] shadow-[0_0_20px_-6px_rgba(231,185,79,0.5)]'
                    : 'border-[#3C2566]/60 bg-[#1A1230]/75 text-[#B9ABD4] hover:border-[#A875FF]/55 hover:text-white'
                }`}
              >
                <span className="block truncate">{opt}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Title & Optional Priority */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_200px] gap-4">
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="feedback-title"
              className="text-xs font-bold uppercase tracking-wider text-[#D8CCF2]"
            >
              Subject <span className="text-[#E7B94F]">*</span>
            </label>
            <span className="font-mono text-[10px] text-[#8E7FB0] tabular-nums">
              {title.trim().length} / 140
            </span>
          </div>
          <input
            id="feedback-title"
            type="text"
            maxLength={140}
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder={
              category === 'Feature Request'
                ? 'e.g., Add guild raid training calendar sync'
                : 'e.g., Dungeon boss parry timer desyncs on Floor 4'
            }
            className="w-full rounded-xl border border-[#492D7A] bg-[#0E0A1B] px-3.5 py-2.5 text-sm text-white placeholder-[#6D5F8A] focus:border-[#E7B94F] focus:outline-none"
            required
          />
        </div>

        <div>
          <label
            htmlFor="feedback-priority"
            className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#D8CCF2]"
          >
            Priority <span className="text-[10px] font-normal text-[#8E7FB0]">(Optional)</span>
          </label>
          <select
            id="feedback-priority"
            value={priority}
            onChange={e => setPriority(e.target.value as FeedbackPriority)}
            className="w-full rounded-xl border border-[#492D7A] bg-[#0E0A1B] px-3.5 py-2.5 text-sm font-semibold text-white focus:border-[#E7B94F] focus:outline-none"
          >
            {FEEDBACK_PRIORITY_OPTIONS.map(p => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Detailed Description */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label
            htmlFor="feedback-description"
            className="text-xs font-bold uppercase tracking-wider text-[#D8CCF2]"
          >
            Message <span className="text-[#E7B94F]">*</span>
          </label>
          <span className="font-mono text-[10px] text-[#8E7FB0] tabular-nums">
            {description.trim().length} / 4000
          </span>
        </div>
        <textarea
          id="feedback-description"
          rows={5}
          maxLength={4000}
          value={description}
          onChange={e => setDescription(e.target.value)}
          placeholder={
            category === 'Feature Request'
              ? 'Describe the feature idea, how it fits LIFEQUEST, and why it improves player progression...'
              : 'Explain clearly what happened, where in LIFEQUEST it occurred, and any helpful context...'
          }
          className="w-full rounded-xl border border-[#492D7A] bg-[#0E0A1B] px-3.5 py-2.5 text-sm text-white placeholder-[#6D5F8A] focus:border-[#E7B94F] focus:outline-none"
          required
        />
      </div>

      {/* Optional Bug Diagnostics (Collapsible) */}
      <div className="border-t border-[#492D7A]/40 pt-4">
        <button
          type="button"
          onClick={() => setShowOptionalDetails(v => !v)}
          className="inline-flex items-center gap-2 text-xs font-bold text-[#D6B8FF] hover:text-[#FFD978] transition cursor-pointer"
        >
          {showOptionalDetails ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
          <span>Optional Reproduction &amp; Behaviour Details</span>
        </button>

        {showOptionalDetails && (
          <div className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="feedback-steps"
                className="mb-1 block text-xs font-semibold text-[#C4B7E0]"
              >
                Steps to Reproduce <span className="text-[10px] text-[#7D6E9E]">(Optional)</span>
              </label>
              <textarea
                id="feedback-steps"
                rows={3}
                maxLength={3000}
                value={reproductionSteps}
                onChange={e => setReproductionSteps(e.target.value)}
                placeholder="1. Open Dungeons -> 2. Enter Floor 4 -> 3. Trigger heavy parry..."
                className="w-full rounded-xl border border-[#3E266B] bg-[#0E0A1B] px-3.5 py-2 text-xs text-white placeholder-[#6D5F8A] focus:border-[#A875FF] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="feedback-expected"
                  className="mb-1 block text-xs font-semibold text-[#C4B7E0]"
                >
                  Expected Behaviour <span className="text-[10px] text-[#7D6E9E]">(Optional)</span>
                </label>
                <textarea
                  id="feedback-expected"
                  rows={2}
                  maxLength={1500}
                  value={expectedBehavior}
                  onChange={e => setExpectedBehavior(e.target.value)}
                  placeholder="What should happen normally?"
                  className="w-full rounded-xl border border-[#3E266B] bg-[#0E0A1B] px-3.5 py-2 text-xs text-white placeholder-[#6D5F8A] focus:border-[#A875FF] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="feedback-actual"
                  className="mb-1 block text-xs font-semibold text-[#C4B7E0]"
                >
                  Actual Behaviour <span className="text-[10px] text-[#7D6E9E]">(Optional)</span>
                </label>
                <textarea
                  id="feedback-actual"
                  rows={2}
                  maxLength={1500}
                  value={actualBehavior}
                  onChange={e => setActualBehavior(e.target.value)}
                  placeholder="What actually occurred instead?"
                  className="w-full rounded-xl border border-[#3E266B] bg-[#0E0A1B] px-3.5 py-2 text-xs text-white placeholder-[#6D5F8A] focus:border-[#A875FF] focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Screenshot Upload + Device Context Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
        {/* Screenshot */}
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#492D7A]/45 bg-[#0E0A1B]/80 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ImageIcon className="w-4 h-4 text-[#E7B94F] shrink-0" />
              <div>
                <div className="text-xs font-bold text-white">Screenshot Attachment</div>
                <div className="text-[11px] text-[#8E7FB0]">Optional · PNG, JPEG, or WebP up to 2 MB</div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                ref={fileInputRef}
                id="feedback-screenshot-input"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
              <label
                htmlFor="feedback-screenshot-input"
                className="cursor-pointer rounded-lg border border-[#E7B94F]/45 bg-[#E7B94F]/10 px-3 py-1.5 text-[11px] font-bold text-[#FFD978] hover:bg-[#E7B94F]/20 transition"
              >
                {attachmentFilename ? 'Replace' : 'Attach'}
              </label>
              {attachmentDataUrl && (
                <button
                  type="button"
                  onClick={clearAttachment}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#F05B70]/45 bg-[#F05B70]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#FF8C9C] hover:bg-[#F05B70]/20 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Remove
                </button>
              )}
            </div>
          </div>

          {attachmentDataUrl && (
            <div className="flex items-center gap-3 pt-1">
              <img
                src={attachmentDataUrl}
                alt="Attachment preview"
                className="h-14 w-20 rounded-lg border border-[#6638B8]/40 object-cover"
              />
              <div className="min-w-0 text-xs">
                <div className="truncate font-semibold text-white">{attachmentFilename}</div>
                <div className="text-[11px] text-[#35D69A]">Private upload ready</div>
              </div>
            </div>
          )}
        </div>

        {/* Device Snapshot Opt-in */}
        <div className="flex flex-col justify-between gap-2 rounded-xl border border-[#492D7A]/45 bg-[#0E0A1B]/80 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Monitor className="w-4 h-4 text-[#A875FF] shrink-0" />
              <div>
                <div className="text-xs font-bold text-white">Device &amp; Browser Context</div>
                <div className="text-[11px] text-[#8E7FB0]">
                  {includeDeviceInfo
                    ? `${deviceInfo.browser || 'Browser'} · ${deviceInfo.platform || 'OS'} · ${deviceInfo.viewport || ''}`
                    : 'Excluded from this submission'}
                </div>
              </div>
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#D6B8FF] cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={includeDeviceInfo}
                onChange={e => setIncludeDeviceInfo(e.target.checked)}
                className="accent-[#E7B94F] cursor-pointer"
              />
              Include
            </label>
          </div>
          <div className="text-[11px] text-[#7D6E9E]">
            Only visible to moderators reviewing your report. Never shared publicly.
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#F05B70]/50 bg-[#5A1424]/40 px-4 py-3 text-xs text-[#FF99A7]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#F05B70]" />
          <span>{errorMsg}</span>
        </div>
      )}

      {category === 'Feature Request' && (
        <div className="flex items-center gap-2 text-[11px] text-[#C4B7E0]">
          <Sparkles className="w-3.5 h-3.5 text-[#E7B94F] shrink-0" />
          <span>
            New Feature Requests are reviewed privately first before becoming eligible for Community Upvoting.
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#492D7A]/40 pt-4">
        <span className="text-[11px] text-[#8E7FB0]">
          {userId ? (
            <>
              Submitted securely as{' '}
              <span className="text-[#E8DEFF] font-semibold">{username || userId}</span>
            </>
          ) : (
            <>
              Submitting as <span className="text-[#E8DEFF] font-semibold">Guest</span> (User ID optional · sign in to track updates)
            </>
          )}
        </span>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#E7B94F] via-[#F2C967] to-[#FFD978] px-6 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#170F29] shadow-[0_10px_28px_-8px_rgba(231,185,79,0.55)] hover:brightness-105 disabled:opacity-50 transition cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          {submitting ? 'Submitting...' : 'Submit Ticket'}
        </button>
      </div>
    </form>
  );
};
