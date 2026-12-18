import React, { useEffect, useRef, useState } from 'react';
import { useGame } from '../../context/GameContext';
import { GoldenWorldTreeEmblem } from '../Brand/GoldenWorldTreeEmblem';
import { FeatureBanner } from '../Theme/FeatureThemePrimitives';
import { AnimatedCounter, RpgScrollReveal } from '../Motion/RpgMotionPrimitives';
import {
  Activity,
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  Compass,
  Dumbbell,
  HeartPulse,
  Send,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react';

const SUGGESTED_PROMPTS = [
  'Analyze my recent workouts and tell me where to focus this week.',
  'Suggest a balanced 20-minute workout that fits my current goals.',
  'How can I stay consistent on low-energy or busy days?',
  'What recovery habits will best support my current training load?',
];

export const AiMentorView: React.FC = () => {
  const {
    user,
    stats,
    skillTreeState,
    fitnessSessions,
    mentorMessages,
    mentorQuests,
    mentorWeeklyAnalysis,
    mentorWorkoutRec,
    mentorProgressAnalysis,
    mentorDailyGuidance,
    fitnessIntelState,
    mentorLoading,
    mentorError,
    refreshAiMentorState,
    sendAiMentorMessage,
    requestMentorWeeklyAnalysis,
    requestMentorWorkoutRecommendation,
    requestMentorProgressAnalysis,
    requestMentorDailyGuidance,
    acceptMentorQuest,
    setActiveTab,
  } = useGame();

  const [input, setInput] = useState('');
  const [failedPrompt, setFailedPrompt] = useState<string | null>(null);
  const [questFeedback, setQuestFeedback] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (user?.id) {
      void refreshAiMentorState();
    }
  }, [user?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [mentorMessages.length, mentorLoading]);

  const handleSend = async (promptText?: string) => {
    const clean = (promptText ?? input).trim();
    if (!clean || mentorLoading) return;
    const isTypedInput = !promptText;
    setFailedPrompt(null);
    const res = await sendAiMentorMessage(clean);
    if (res.success) {
      if (isTypedInput) setInput('');
    } else {
      setFailedPrompt(clean);
    }
  };

  const handleAcceptQuest = async (questId: string) => {
    setQuestFeedback(null);
    const res = await acceptMentorQuest(questId);
    if (res.success) {
      setQuestFeedback('Quest validated and added to your Quest Board.');
    } else if (res.error) {
      setQuestFeedback(res.error);
    }
  };

  return (
    <div className="lq-mentor-view space-y-6 pb-14 max-w-[1320px] mx-auto">
      {/* Header */}
      <FeatureBanner themeId="mentor">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#0D111A] border border-[#06B6D4]/45 flex items-center justify-center shrink-0">
              <GoldenWorldTreeEmblem className="w-8 h-8" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#22D3EE] font-semibold uppercase tracking-widest">
                <span className="font-['Space_Grotesk']">Master Eldric</span>
                <span className="text-[#64748B]" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#CBD5E1] normal-case tracking-normal font-medium">
                  AI Fitness &amp; Progression Mentor
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold font-['Space_Grotesk'] text-[#F8FAFC] mt-0.5 tracking-tight">
                AI Coaching Sanctuary
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start lg:self-auto">
            <button
              type="button"
              disabled={mentorLoading}
              onClick={() => void requestMentorDailyGuidance()}
              className="lq-btn lq-btn-secondary min-h-[42px] px-3.5 py-2 text-xs whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              <CalendarCheck className="w-4 h-4 text-[#22D3EE]" />
              <span>Daily Guidance</span>
            </button>
            <button
              type="button"
              disabled={mentorLoading}
              onClick={() => void requestMentorWorkoutRecommendation()}
              className="lq-btn min-h-[42px] px-3.5 py-2 text-xs whitespace-nowrap disabled:opacity-50 cursor-pointer bg-gradient-to-r from-[#06B6D4] to-[#3B82F6] text-[#07090F] font-bold shadow-md shadow-[#06B6D4]/20 hover:brightness-110"
            >
              <Dumbbell className="w-4 h-4" />
              <span>Recommend Workout</span>
            </button>
            <button
              type="button"
              disabled={mentorLoading}
              onClick={() => void requestMentorProgressAnalysis()}
              className="lq-btn lq-btn-secondary min-h-[42px] px-3.5 py-2 text-xs whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              <Activity className="w-4 h-4 text-[#22D3EE]" />
              <span>Progress Analysis</span>
            </button>
            <button
              type="button"
              disabled={mentorLoading}
              onClick={() => void requestMentorWeeklyAnalysis()}
              className="lq-btn lq-btn-gold min-h-[42px] px-3.5 py-2 text-xs whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              <TrendingUp className="w-4 h-4" />
              <span>{mentorLoading ? 'Analyzing...' : 'Weekly Review'}</span>
            </button>
          </div>
        </div>

        {/* Grounding & safety note */}
        <div className="mt-4 pt-3 border-t border-[#222B3B] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#CBD5E1]">
          <span className="flex items-center gap-2">
            <ShieldAlert className="w-3.5 h-3.5 text-[#22D3EE] shrink-0" />
            <span>
              Grounded in your training data ({fitnessIntelState?.analytics?.totalWorkouts || 0}{' '}
              sessions); not medical advice.
            </span>
          </span>
          <button
            type="button"
            onClick={() => setActiveTab('fitness-intelligence')}
            className="text-[#22D3EE] font-semibold hover:underline cursor-pointer"
          >
            Open Fitness Intelligence →
          </button>
        </div>
      </FeatureBanner>

      {/* Personalized Intelligence Panels */}
      {(mentorDailyGuidance || mentorWorkoutRec || mentorProgressAnalysis) && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {mentorDailyGuidance && (
            <div className="lq-card rounded-2xl p-5 space-y-2.5 border border-[#1C2935]">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-[#00E5FF] font-bold uppercase">Daily Guidance</span>
                <span
                  className={
                    mentorDailyGuidance.aiMeta.aiAvailable ? 'text-[#A3FF12]' : 'text-[#FFB547]'
                  }
                >
                  {mentorDailyGuidance.aiMeta.aiAvailable
                    ? mentorDailyGuidance.aiMeta.cached
                      ? 'Gemini AI · Cached'
                      : 'Gemini AI'
                    : 'Rule-Based Guidance'}
                </span>
              </div>
              <h3 className="text-sm font-bold text-[#F5F7FA] font-['Space_Grotesk']">
                {mentorDailyGuidance.guidanceTitle}
              </h3>
              <p className="text-[11px] font-mono text-[#00E5FF]">
                {mentorDailyGuidance.readinessLabel}
              </p>
              <p className="text-xs text-[#A3AFBF] leading-relaxed">{mentorDailyGuidance.message}</p>
              <div className="pt-2 border-t border-[#1C2935] space-y-1 text-xs">
                <p className="text-[#F5F7FA]">
                  <span className="text-[#A3FF12] font-semibold">Action:</span>{' '}
                  {mentorDailyGuidance.recommendedAction}
                </p>
                <p className="text-[#A3AFBF]">
                  <span className="text-[#00E5FF] font-semibold">Recovery:</span>{' '}
                  {mentorDailyGuidance.recoveryTip}
                </p>
                <p className="text-[#A3AFBF]">
                  <span className="text-[#FFB547] font-semibold">Alternative:</span>{' '}
                  {mentorDailyGuidance.alternativeOption}
                </p>
              </div>
              {!mentorDailyGuidance.aiMeta.aiAvailable && mentorDailyGuidance.aiMeta.aiError && (
                <p className="text-[10px] font-mono text-[#FFB547]">
                  AI offline notice: {mentorDailyGuidance.aiMeta.aiError}
                </p>
              )}
            </div>
          )}

          {mentorWorkoutRec && (
            <div className="lq-card rounded-2xl p-5 space-y-2.5 border border-[#00E5FF]/35">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-[#00E5FF] font-bold uppercase">Recommended Session</span>
                <span
                  className={
                    mentorWorkoutRec.aiMeta.aiAvailable ? 'text-[#A3FF12]' : 'text-[#FFB547]'
                  }
                >
                  {mentorWorkoutRec.aiMeta.aiAvailable ? 'Gemini AI' : 'Rule-Based Guidance'}
                </span>
              </div>
              <h3 className="text-sm font-bold text-[#F5F7FA] font-['Space_Grotesk']">
                {mentorWorkoutRec.title}
              </h3>
              <p className="text-[11px] font-mono text-[#A3AFBF] tabular-nums">
                {mentorWorkoutRec.focusLabel} · ~{mentorWorkoutRec.estimatedMinutes} min
              </p>
              <p className="text-xs text-[#A3AFBF] leading-relaxed">{mentorWorkoutRec.rationale}</p>
              <div className="divide-y divide-[#1C2935] border-t border-[#1C2935] text-xs">
                {mentorWorkoutRec.exercises.map(ex => (
                  <div key={ex.exerciseId} className="py-2 space-y-0.5">
                    <div className="flex justify-between font-semibold text-[#F5F7FA]">
                      <span>{ex.exerciseName}</span>
                      <span className="font-mono text-[#00E5FF] tabular-nums">
                        {ex.sets}x · {ex.repsOrDuration}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#A3AFBF]">Why: {ex.whyChosen}</p>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-[#A3FF12]">{mentorWorkoutRec.adaptationNote}</p>
            </div>
          )}

          {mentorProgressAnalysis && (
            <div className="lq-card rounded-2xl p-5 space-y-2.5 border border-[#1C2935]">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-[#A3FF12] font-bold uppercase">Progress Analysis</span>
                <span
                  className={
                    mentorProgressAnalysis.aiMeta.aiAvailable ? 'text-[#A3FF12]' : 'text-[#FFB547]'
                  }
                >
                  {mentorProgressAnalysis.aiMeta.aiAvailable ? 'Gemini AI' : 'Rule-Based Analysis'}
                </span>
              </div>
              <h3 className="text-sm font-bold text-[#F5F7FA] font-['Space_Grotesk']">
                {mentorProgressAnalysis.headline}
              </h3>
              <p className="text-[10px] font-mono text-[#687586]">
                {mentorProgressAnalysis.comparisonWindow}
              </p>
              <p className="text-xs text-[#A3AFBF] leading-relaxed">
                {mentorProgressAnalysis.summary}
              </p>
              <p className="text-xs text-[#F5F7FA]">
                {mentorProgressAnalysis.volumeAndLoadAssessment}
              </p>
              {mentorProgressAnalysis.nextStepRecommendations.length > 0 && (
                <ul className="list-disc pl-4 text-[11px] text-[#00E5FF] space-y-1">
                  {mentorProgressAnalysis.nextStepRecommendations.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {mentorError && (
        <div className="rounded-xl bg-[#FF5263]/12 border border-[#FF5263]/45 px-4 py-3 text-xs text-[#F5F7FA] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#FF5263]" />
            <div className="space-y-0.5">
              <p className="text-[#FF5263] font-medium">{mentorError}</p>
              {(mentorError.toLowerCase().includes('api key') ||
                mentorError.toLowerCase().includes('gemini') ||
                mentorError.toLowerCase().includes('503') ||
                mentorError.toLowerCase().includes('unavailable')) && (
                <p className="text-[11px] text-[#A3AFBF]">
                  Verify that the server AI service is configured and available so Master Eldric can
                  generate live responses.
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {failedPrompt && (
              <button
                type="button"
                disabled={mentorLoading}
                onClick={() => void handleSend(failedPrompt)}
                className="text-xs font-bold text-[#00E5FF] hover:text-[#F5F7FA] cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                Retry Message
              </button>
            )}
            <button
              type="button"
              onClick={() => void refreshAiMentorState()}
              className="text-xs font-bold text-[#F5F7FA] hover:text-[#00E5FF] cursor-pointer whitespace-nowrap"
            >
              Retry Sync
            </button>
          </div>
        </div>
      )}

      {questFeedback && (
        <div className="rounded-xl bg-[#A3FF12]/12 border border-[#A3FF12]/45 px-4 py-3 text-xs text-[#A3FF12] flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{questFeedback}</span>
          </span>
          <button
            type="button"
            onClick={() => setActiveTab('quests')}
            className="text-xs font-semibold text-[#00E5FF] hover:underline shrink-0 cursor-pointer"
          >
            Open Quest Board →
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Conversational Coach (8 cols) */}
        <div className="lg:col-span-8 flex flex-col rounded-2xl bg-[#111A24] border border-[#1C2935] overflow-hidden min-h-[540px]">
          <div className="px-5 py-3.5 border-b border-[#1C2935] flex flex-wrap items-center justify-between gap-2 bg-[#0B1018]">
            <span className="text-xs font-['Space_Grotesk'] font-bold text-[#F5F7FA]">
              Mentor Conversation ({mentorMessages.length})
            </span>
            <span className="text-[11px] text-[#A3AFBF] font-mono tabular-nums">
              Lv.{stats.level} · {fitnessSessions.length} workouts · {stats.currentStreak}d streak
            </span>
          </div>

          <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[540px]">
            {mentorMessages.length === 0 ? (
              <div className="py-10 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-[#15202B] border border-[#1C2935] flex items-center justify-center mx-auto">
                  <Sparkles className="w-6 h-6 text-[#00E5FF]" />
                </div>
                <p className="text-base font-['Space_Grotesk'] font-bold text-[#F5F7FA]">
                  Greetings, {user?.username || 'Champion'}.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-xl mx-auto pt-2">
                  {SUGGESTED_PROMPTS.map(prompt => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={mentorLoading}
                      onClick={() => void handleSend(prompt)}
                      className="text-left p-3.5 rounded-xl bg-[#0B1018] hover:bg-[#15202B] border border-[#1C2935] hover:border-[#00E5FF]/55 text-xs text-[#F5F7FA] transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              mentorMessages.map(msg => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3 text-xs sm:text-sm space-y-2 ${
                      msg.role === 'user'
                        ? 'bg-[#00E5FF]/15 border border-[#00E5FF]/40 text-[#F5F7FA]'
                        : 'bg-[#0B1018] border border-[#1C2935] text-[#A3AFBF]'
                    }`}
                  >
                    <p className="whitespace-pre-wrap leading-relaxed text-[#F5F7FA]">
                      {msg.content}
                    </p>

                    {msg.safetyNotice && (
                      <div className="rounded-lg bg-[#FFB547]/12 border border-[#FFB547]/40 px-3 py-2 text-xs text-[#FFB547] flex items-start gap-2">
                        <HeartPulse className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{msg.safetyNotice}</span>
                      </div>
                    )}

                    {msg.focusAreas && msg.focusAreas.length > 0 && (
                      <div className="pt-1 text-[11px] text-[#00E5FF]">
                        Focus Areas: {msg.focusAreas.join(' · ')}
                      </div>
                    )}

                    {msg.recoveryAdvice && (
                      <div className="text-[11px] text-[#A3FF12]">
                        Recovery Note: {msg.recoveryAdvice}
                      </div>
                    )}

                    {msg.role === 'mentor' &&
                      msg.recommendedQuest &&
                      (() => {
                        const syncedQuest =
                          mentorQuests.find(q => q.id === msg.recommendedQuest?.id) ||
                          msg.recommendedQuest;
                        return (
                          <div className="mt-2 pt-2.5 border-t border-[#1C2935] space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-[#FFB547]">
                                Proposed Quest: {syncedQuest.title}
                              </span>
                              <span className="text-[10px] font-mono text-[#00E5FF] tabular-nums shrink-0">
                                +{syncedQuest.playerXpReward} XP · +{syncedQuest.goldReward}g
                              </span>
                            </div>
                            <p className="text-[11px] text-[#A3AFBF]">{syncedQuest.description}</p>
                            <button
                              type="button"
                              disabled={syncedQuest.accepted}
                              onClick={() => void handleAcceptQuest(syncedQuest.id)}
                              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                                syncedQuest.accepted
                                  ? 'bg-[#A3FF12]/12 text-[#A3FF12] border border-[#A3FF12]/45 cursor-default'
                                  : 'lq-btn lq-btn-primary cursor-pointer'
                              }`}
                            >
                              {syncedQuest.accepted
                                ? 'Added to Quest Board'
                                : 'Accept Quest to Board'}
                            </button>
                          </div>
                        );
                      })()}
                  </div>
                </div>
              ))
            )}
            {mentorLoading && (
              <div className="flex items-start">
                <div className="rounded-2xl bg-[#0B1018] border border-[#00E5FF]/35 px-4 py-3 text-xs text-[#00E5FF] flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 animate-pulse shrink-0" />
                  <span>Master Eldric is reviewing your training telemetry...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {mentorMessages.length > 0 && (
            <div className="px-4 py-2 border-t border-[#1C2935] bg-[#0B1018]/75 flex flex-wrap gap-1.5">
              {SUGGESTED_PROMPTS.map(prompt => (
                <button
                  key={prompt}
                  type="button"
                  disabled={mentorLoading}
                  onClick={() => void handleSend(prompt)}
                  className="text-[11px] px-2.5 py-1 rounded-lg bg-[#111A24] hover:bg-[#15202B] border border-[#1C2935] text-[#A3AFBF] hover:text-[#F5F7FA] transition-colors cursor-pointer truncate max-w-[260px] disabled:opacity-50"
                  title={prompt}
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={e => {
              e.preventDefault();
              void handleSend();
            }}
            className="p-3.5 border-t border-[#1C2935] bg-[#0B1018] flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Ask Master Eldric about training, consistency, recovery, or quests..."
              className="lq-input flex-1"
            />
            <button
              type="submit"
              disabled={mentorLoading || input.trim().length < 2}
              className="lq-btn lq-btn-primary px-4 py-2.5 text-xs shrink-0 disabled:opacity-45 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{mentorLoading ? 'Sending...' : 'Ask'}</span>
            </button>
          </form>
        </div>

        {/* Context, Weekly Analysis & Recommended Quests (4 cols) */}
        <div className="lg:col-span-4 rounded-2xl border border-[#1C2935] bg-[#111A24] divide-y divide-[#1C2935] self-start">
          {/* Player Context Snapshot */}
          <RpgScrollReveal>
            <div className="p-5 space-y-3">
              <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA] flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#00E5FF]" />
                <span>Coaching Snapshot</span>
              </h3>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                {[
                  { label: 'Strength', level: skillTreeState.attributes.strength.level },
                  { label: 'Endurance', level: skillTreeState.attributes.endurance.level },
                  { label: 'Discipline', level: skillTreeState.attributes.discipline.level },
                  { label: 'Vitality', level: skillTreeState.attributes.vitality.level },
                ].map(item => (
                  <div
                    key={item.label}
                    className="flex items-baseline justify-between border-b border-[#1C2935]/70 pb-1.5"
                  >
                    <span className="text-[11px] text-[#A3AFBF]">{item.label}</span>
                    <span className="font-mono font-bold text-sm text-[#00E5FF] tabular-nums">
                      Lv.<AnimatedCounter value={item.level} />
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </RpgScrollReveal>

          {/* Weekly Analysis */}
          <RpgScrollReveal>
            <div className="p-5 space-y-3">
              <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                Weekly Progress Review
              </h3>
              {mentorWeeklyAnalysis ? (
                <div className="space-y-3 text-xs text-[#A3AFBF]">
                  <p className="leading-relaxed text-[#F5F7FA]/90">
                    {mentorWeeklyAnalysis.summary}
                  </p>
                  {mentorWeeklyAnalysis.strengths.length > 0 && (
                    <div>
                      <p className="text-[11px] font-bold text-[#A3FF12] uppercase mb-1">
                        Strengths
                      </p>
                      <ul className="list-disc pl-4 space-y-1">
                        {mentorWeeklyAnalysis.strengths.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {mentorWeeklyAnalysis.realisticPlan.length > 0 && (
                    <div>
                      <p className="text-[11px] font-bold text-[#00E5FF] uppercase mb-1">
                        Next Week Plan
                      </p>
                      <ul className="list-disc pl-4 space-y-1">
                        {mentorWeeklyAnalysis.realisticPlan.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <p className="text-[11px] text-[#00E5FF]">
                    Recovery: {mentorWeeklyAnalysis.recoveryRecommendation}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[#A3AFBF]">Run Weekly Review above to generate.</p>
              )}
            </div>
          </RpgScrollReveal>

          {/* Mentor Recommended Quests */}
          <RpgScrollReveal>
            <div className="p-5 space-y-3">
              <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">
                Mentor Quest Proposals
              </h3>
              {mentorQuests.length === 0 ? (
                <p className="text-xs text-[#A3AFBF]">Coach quest proposals appear here.</p>
              ) : (
                <div className="space-y-3 divide-y divide-[#1C2935]">
                  {mentorQuests.slice(0, 5).map(q => (
                    <div key={q.id} className="pt-3 first:pt-0 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-[#F5F7FA]">{q.title}</p>
                        <span className="text-[10px] font-mono text-[#FFB547] tabular-nums shrink-0">
                          +{q.playerXpReward} XP · +{q.goldReward}g
                        </span>
                      </div>
                      <p className="text-[11px] text-[#A3AFBF] leading-relaxed">{q.description}</p>
                      <button
                        type="button"
                        disabled={q.accepted}
                        onClick={() => void handleAcceptQuest(q.id)}
                        className={`w-full py-2 rounded-lg text-xs font-semibold transition-all ${
                          q.accepted
                            ? 'bg-[#A3FF12]/12 text-[#A3FF12] border border-[#A3FF12]/45 cursor-default'
                            : 'lq-btn lq-btn-primary cursor-pointer'
                        }`}
                      >
                        {q.accepted ? 'Added to Quest Board' : 'Accept Quest to Board'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </RpgScrollReveal>
        </div>
      </div>
    </div>
  );
};
