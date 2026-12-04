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
      setQuestFeedback('Quest validated and added to your Quest Board!');
    } else if (res.error) {
      setQuestFeedback(res.error);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <FeatureBanner themeId="mentor">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#061225] border border-[#F59E0B]/45 flex items-center justify-center shrink-0">
              <GoldenWorldTreeEmblem className="w-8 h-8" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#38D9F5] font-semibold uppercase tracking-widest">
                <span className="font-['Cinzel']">Master Eldric</span>
                <span className="text-[#647A9E]" aria-hidden="true">·</span>
                <span className="text-[#94A8C7] normal-case tracking-normal font-medium">
                  AI Fitness &amp; Progression Mentor
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold font-['Cinzel'] text-[#F2F7FF] mt-0.5">
                Sanctuary of Guidance
              </h1>
              <p className="text-xs sm:text-sm text-[#94A8C7] max-w-2xl mt-1 leading-relaxed">
                Private coaching grounded exclusively in your workouts, goals, Skill Tree
                attributes, and recovery habits.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start md:self-auto">
            <button
              type="button"
              disabled={mentorLoading}
              onClick={() => void requestMentorDailyGuidance()}
              className="lq-btn lq-btn-secondary min-h-[42px] px-3.5 py-2 text-xs whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              <CalendarCheck className="w-4 h-4 text-[#38D9F5]" />
              <span>Daily Guidance</span>
            </button>
            <button
              type="button"
              disabled={mentorLoading}
              onClick={() => void requestMentorWorkoutRecommendation()}
              className="lq-btn lq-btn-primary min-h-[42px] px-3.5 py-2 text-xs whitespace-nowrap disabled:opacity-50 cursor-pointer"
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
              <Activity className="w-4 h-4 text-[#C084FC]" />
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

        {/* Safety boundary note */}
        <div className="mt-4 pt-3 border-t border-[#1E3A63] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A8C7]">
          <span className="flex items-center gap-2">
            <ShieldAlert className="w-3.5 h-3.5 text-[#38D9F5] shrink-0" />
            <span>
              Coaching guidance is grounded strictly in your Fitness Intelligence profile ({fitnessIntelState?.analytics?.totalWorkouts || 0} structured sessions) and never replaces medical advice.
            </span>
          </span>
          <button
            type="button"
            onClick={() => setActiveTab('fitness-intelligence')}
            className="text-[#38D9F5] font-semibold hover:underline cursor-pointer"
          >
            Open Fitness Intelligence →
          </button>
        </div>
      </FeatureBanner>

      {/* Personalized Intelligence Panels (Daily Guidance / Workout Recommendation / Deep Progress Analysis) */}
      {(mentorDailyGuidance || mentorWorkoutRec || mentorProgressAnalysis) && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {mentorDailyGuidance && (
            <div className="lq-card rounded-2xl p-5 space-y-2.5 border border-[#1E3A63]">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-[#38D9F5] font-bold uppercase">Daily Guidance</span>
                <span
                  className={
                    mentorDailyGuidance.aiMeta.aiAvailable ? 'text-[#34D399]' : 'text-[#FBBF24]'
                  }
                >
                  {mentorDailyGuidance.aiMeta.aiAvailable
                    ? mentorDailyGuidance.aiMeta.cached
                      ? 'Gemini AI · Cached'
                      : 'Gemini AI'
                    : 'Rule-Based Guidance'}
                </span>
              </div>
              <h3 className="text-sm font-bold text-[#F2F7FF]">{mentorDailyGuidance.guidanceTitle}</h3>
              <p className="text-[11px] font-mono text-[#38D9F5]">{mentorDailyGuidance.readinessLabel}</p>
              <p className="text-xs text-[#94A8C7] leading-relaxed">{mentorDailyGuidance.message}</p>
              <div className="pt-2 border-t border-[#1E3A63]/70 space-y-1 text-xs">
                <p className="text-[#F2F7FF]">
                  <span className="text-[#34D399] font-semibold">Action:</span>{' '}
                  {mentorDailyGuidance.recommendedAction}
                </p>
                <p className="text-[#94A8C7]">
                  <span className="text-[#38D9F5] font-semibold">Recovery:</span>{' '}
                  {mentorDailyGuidance.recoveryTip}
                </p>
                <p className="text-[#94A8C7]">
                  <span className="text-[#FBBF24] font-semibold">Alternative:</span>{' '}
                  {mentorDailyGuidance.alternativeOption}
                </p>
              </div>
              {!mentorDailyGuidance.aiMeta.aiAvailable && mentorDailyGuidance.aiMeta.aiError && (
                <p className="text-[10px] font-mono text-[#FBBF24]">
                  AI offline notice: {mentorDailyGuidance.aiMeta.aiError}
                </p>
              )}
            </div>
          )}

          {mentorWorkoutRec && (
            <div className="lq-card rounded-2xl p-5 space-y-2.5 border border-[#A855F7]/40">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-[#C084FC] font-bold uppercase">Recommended Session</span>
                <span
                  className={
                    mentorWorkoutRec.aiMeta.aiAvailable ? 'text-[#34D399]' : 'text-[#FBBF24]'
                  }
                >
                  {mentorWorkoutRec.aiMeta.aiAvailable ? 'Gemini AI' : 'Rule-Based Guidance'}
                </span>
              </div>
              <h3 className="text-sm font-bold text-[#F2F7FF]">{mentorWorkoutRec.title}</h3>
              <p className="text-[11px] font-mono text-[#94A8C7]">
                {mentorWorkoutRec.focusLabel} · ~{mentorWorkoutRec.estimatedMinutes} min
              </p>
              <p className="text-xs text-[#94A8C7] leading-relaxed">{mentorWorkoutRec.rationale}</p>
              <div className="divide-y divide-[#1E3A63]/70 border-t border-[#1E3A63]/70 text-xs">
                {mentorWorkoutRec.exercises.map(ex => (
                  <div key={ex.exerciseId} className="py-2 space-y-0.5">
                    <div className="flex justify-between font-semibold text-[#F2F7FF]">
                      <span>{ex.exerciseName}</span>
                      <span className="font-mono text-[#38D9F5]">
                        {ex.sets}x · {ex.repsOrDuration}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#94A8C7]">Why: {ex.whyChosen}</p>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-[#34D399]">{mentorWorkoutRec.adaptationNote}</p>
            </div>
          )}

          {mentorProgressAnalysis && (
            <div className="lq-card rounded-2xl p-5 space-y-2.5 border border-[#1E3A63]">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-[#34D399] font-bold uppercase">Progress Analysis</span>
                <span
                  className={
                    mentorProgressAnalysis.aiMeta.aiAvailable ? 'text-[#34D399]' : 'text-[#FBBF24]'
                  }
                >
                  {mentorProgressAnalysis.aiMeta.aiAvailable ? 'Gemini AI' : 'Rule-Based Analysis'}
                </span>
              </div>
              <h3 className="text-sm font-bold text-[#F2F7FF]">{mentorProgressAnalysis.headline}</h3>
              <p className="text-[10px] font-mono text-[#647A9E]">
                {mentorProgressAnalysis.comparisonWindow}
              </p>
              <p className="text-xs text-[#94A8C7] leading-relaxed">
                {mentorProgressAnalysis.summary}
              </p>
              <p className="text-xs text-[#F2F7FF]">
                {mentorProgressAnalysis.volumeAndLoadAssessment}
              </p>
              {mentorProgressAnalysis.nextStepRecommendations.length > 0 && (
                <ul className="list-disc pl-4 text-[11px] text-[#38D9F5] space-y-1">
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
        <div className="rounded-xl bg-[#F43F5E]/12 border border-[#F43F5E]/45 px-4 py-3 text-xs text-[#F2F7FF] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#F43F5E]" />
            <div className="space-y-0.5">
              <p className="text-[#FB7185] font-medium">{mentorError}</p>
              {(mentorError.toLowerCase().includes('api key') ||
                mentorError.toLowerCase().includes('gemini') ||
                mentorError.toLowerCase().includes('503') ||
                mentorError.toLowerCase().includes('unavailable')) && (
                <p className="text-[11px] text-[#94A8C7]">
                  Verify that the server AI service is configured and available so Master Eldric can generate live responses.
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
                className="text-xs font-bold text-[#38D9F5] hover:text-[#F2F7FF] cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                Retry Message
              </button>
            )}
            <button
              type="button"
              onClick={() => void refreshAiMentorState()}
              className="text-xs font-bold text-[#F2F7FF] hover:text-[#38D9F5] cursor-pointer whitespace-nowrap"
            >
              Retry Sync
            </button>
          </div>
        </div>
      )}

      {questFeedback && (
        <div className="rounded-xl bg-[#10B981]/12 border border-[#10B981]/45 px-4 py-3 text-xs text-[#10B981] flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{questFeedback}</span>
          </span>
          <button
            type="button"
            onClick={() => setActiveTab('quests')}
            className="text-xs font-semibold text-[#38D9F5] hover:underline shrink-0"
          >
            Open Quest Board →
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Conversational Coach (8 cols) */}
        <div className="lg:col-span-8 flex flex-col lq-card overflow-hidden min-h-[520px]">
          <div className="px-5 py-3.5 border-b border-[#1E3A63] flex flex-wrap items-center justify-between gap-2 bg-[#061225]">
            <span className="text-xs font-['Cinzel'] font-bold text-[#F2F7FF]">
              Mentor Conversation ({mentorMessages.length})
            </span>
            <span className="text-[11px] text-[#94A8C7] font-mono tabular-nums">
              Lv.{stats.level} · {fitnessSessions.length} workouts · {stats.currentStreak}d streak
            </span>
          </div>

          <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[520px]">
            {mentorMessages.length === 0 ? (
              <div className="py-10 text-center space-y-4">
                <Sparkles className="w-8 h-8 text-[#38D9F5] mx-auto" />
                <div className="space-y-1 max-w-md mx-auto">
                  <p className="text-sm font-['Cinzel'] font-bold text-[#F2F7FF]">
                    Greetings, {user?.username || 'Champion'}.
                  </p>
                  <p className="text-xs text-[#94A8C7]">
                    Ask for workout strategy, recovery balance, weekly review, or a tailored daily
                    quest.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-xl mx-auto pt-2">
                  {SUGGESTED_PROMPTS.map(prompt => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={mentorLoading}
                      onClick={() => void handleSend(prompt)}
                      className="text-left p-3.5 rounded-xl bg-[#061225] hover:bg-[#102440] border border-[#1E3A63] hover:border-[#38D9F5]/55 text-xs text-[#F2F7FF] transition-colors disabled:opacity-60"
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
                        ? 'bg-[#1677FF]/28 border border-[#38D9F5]/45 text-[#F2F7FF]'
                        : 'bg-[#061225] border border-[#1E3A63] text-[#94A8C7]'
                    }`}
                  >
                    <p className="whitespace-pre-wrap leading-relaxed text-[#F2F7FF]">
                      {msg.content}
                    </p>

                    {msg.safetyNotice && (
                      <div className="rounded-lg bg-[#F59E0B]/12 border border-[#F59E0B]/40 px-3 py-2 text-xs text-[#FBBF24] flex items-start gap-2">
                        <HeartPulse className="w-4 h-4 shrink-0 mt-0.5 text-[#F59E0B]" />
                        <span>{msg.safetyNotice}</span>
                      </div>
                    )}

                    {msg.focusAreas && msg.focusAreas.length > 0 && (
                      <div className="pt-1 text-[11px] text-[#38D9F5]">
                        Focus Areas: {msg.focusAreas.join(' · ')}
                      </div>
                    )}

                    {msg.recoveryAdvice && (
                      <div className="text-[11px] text-[#10B981]">
                        Recovery Note: {msg.recoveryAdvice}
                      </div>
                    )}

                    {msg.role === 'mentor' && msg.recommendedQuest && (() => {
                      const syncedQuest =
                        mentorQuests.find(q => q.id === msg.recommendedQuest?.id) ||
                        msg.recommendedQuest;
                      return (
                        <div className="mt-2 pt-2.5 border-t border-white/10 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#FBBF24]">
                              Proposed Quest: {syncedQuest.title}
                            </span>
                            <span className="text-[10px] font-mono text-[#38D9F5] tabular-nums shrink-0">
                              +{syncedQuest.playerXpReward} XP · +{syncedQuest.goldReward}g
                            </span>
                          </div>
                          <p className="text-[11px] text-[#94A8C7]">{syncedQuest.description}</p>
                          <button
                            type="button"
                            disabled={syncedQuest.accepted}
                            onClick={() => void handleAcceptQuest(syncedQuest.id)}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                              syncedQuest.accepted
                                ? 'bg-[#10B981]/12 text-[#10B981] border border-[#10B981]/45 cursor-default'
                                : 'lq-btn lq-btn-primary cursor-pointer'
                            }`}
                          >
                            {syncedQuest.accepted ? 'Added to Quest Board' : 'Accept Quest to Board'}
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
                <div className="rounded-2xl bg-[#061225] border border-[#38D9F5]/35 px-4 py-3 text-xs text-[#38D9F5] flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 animate-pulse shrink-0" />
                  <span>Master Eldric is reviewing your training telemetry...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {mentorMessages.length > 0 && (
            <div className="px-4 py-2 border-t border-[#1E3A63]/70 bg-[#061225]/70 flex flex-wrap gap-1.5">
              {SUGGESTED_PROMPTS.map(prompt => (
                <button
                  key={prompt}
                  type="button"
                  disabled={mentorLoading}
                  onClick={() => void handleSend(prompt)}
                  className="text-[11px] px-2.5 py-1 rounded-lg bg-[#0A1930] hover:bg-[#102440] border border-[#1E3A63] text-[#94A8C7] hover:text-[#F2F7FF] transition-colors cursor-pointer truncate max-w-[260px] disabled:opacity-50"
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
            className="p-3.5 border-t border-[#1E3A63] bg-[#061225] flex items-center gap-2"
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
              className="lq-btn lq-btn-primary px-4 py-2.5 text-xs shrink-0 disabled:opacity-45"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{mentorLoading ? 'Sending...' : 'Ask'}</span>
            </button>
          </form>
        </div>

        {/* Weekly Analysis & Recommended Quests (4 cols — clean hairline-divided panel) */}
        <div className="lg:col-span-4 rounded-2xl border border-[#1E3A63] bg-[#0A1930]/85 divide-y divide-[#1E3A63] self-start">
          {/* Player Context Snapshot */}
          <RpgScrollReveal>
            <div className="p-5 space-y-3">
              <h3 className="font-['Cinzel'] font-bold text-sm text-[#F2F7FF] flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#38D9F5]" />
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
                    className="flex items-baseline justify-between border-b border-white/10 pb-1.5"
                  >
                    <span className="text-[11px] text-[#94A8C7]">{item.label}</span>
                    <span className="font-mono font-bold text-sm text-[#38D9F5] tabular-nums">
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
              <h3 className="font-['Cinzel'] font-bold text-sm text-[#F2F7FF]">
                Weekly Progress Review
              </h3>
              {mentorWeeklyAnalysis ? (
                <div className="space-y-3 text-xs text-[#94A8C7]">
                  <p className="leading-relaxed text-[#F2F7FF]/90">
                    {mentorWeeklyAnalysis.summary}
                  </p>
                  {mentorWeeklyAnalysis.strengths.length > 0 && (
                    <div>
                      <p className="text-[11px] font-bold text-[#10B981] uppercase mb-1">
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
                      <p className="text-[11px] font-bold text-[#38D9F5] uppercase mb-1">
                        Next Week Plan
                      </p>
                      <ul className="list-disc pl-4 space-y-1">
                        {mentorWeeklyAnalysis.realisticPlan.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <p className="text-[11px] text-[#38D9F5]">
                    Recovery: {mentorWeeklyAnalysis.recoveryRecommendation}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[#94A8C7] leading-relaxed">
                  Click &ldquo;Generate Weekly Analysis&rdquo; above to review your recorded workouts,
                  Skill Tree momentum, and recovery rhythm.
                </p>
              )}
            </div>
          </RpgScrollReveal>

          {/* Mentor Recommended Quests */}
          <RpgScrollReveal>
            <div className="p-5 space-y-3">
              <h3 className="font-['Cinzel'] font-bold text-sm text-[#F2F7FF]">
                Mentor Quest Proposals
              </h3>
              {mentorQuests.length === 0 ? (
                <p className="text-xs text-[#94A8C7] leading-relaxed">
                  Personalized quests proposed during coaching appear here for you to accept directly onto your Quest Board.
                </p>
              ) : (
                <div className="space-y-3 divide-y divide-white/10">
                  {mentorQuests.slice(0, 5).map(q => (
                    <div key={q.id} className="pt-3 first:pt-0 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-[#F2F7FF]">{q.title}</p>
                        <span className="text-[10px] font-mono text-[#FBBF24] tabular-nums shrink-0">
                          +{q.playerXpReward} XP · +{q.goldReward}g
                        </span>
                      </div>
                      <p className="text-[11px] text-[#94A8C7] leading-relaxed">{q.description}</p>
                      <button
                        type="button"
                        disabled={q.accepted}
                        onClick={() => void handleAcceptQuest(q.id)}
                        className={`w-full py-2 rounded-lg text-xs font-semibold transition-all ${
                          q.accepted
                            ? 'bg-[#10B981]/12 text-[#10B981] border border-[#10B981]/45 cursor-default'
                            : 'lq-btn lq-btn-primary'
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
