import React from 'react';
import { useGame } from '../../context/GameContext';
import {
  ScrollText,
  RefreshCw,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Compass,
  Flame,
  Dumbbell,
  Apple,
  Clock,
  Shield,
  ArrowRight,
} from 'lucide-react';

export const DailyQuestReportView: React.FC = () => {
  const {
    dailyReport,
    isGeneratingDailyReport,
    dailyReportError,
    generateTodaysDailyReport,
    setProgressionSubTab,
    user,
  } = useGame();

  return (
    <div className="space-y-6 animate-in fade-in pb-12">
      {/* Banner */}
      <div className="rounded-2xl border border-[#1C2935] bg-[#111A24] p-6 shadow-[0_12px_32px_rgba(5,6,9,0.65)]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs mb-1.5">
              <span className="font-['Space_Grotesk'] font-bold uppercase tracking-widest text-[#FFB547]">
                Performance Summary
              </span>
              <span className="text-[#687586]" aria-hidden="true">·</span>
              <span className="text-[#A3AFBF]">
                Grounded solely in {user?.username || 'Player'}&apos;s real recorded activity
              </span>
            </div>
            <h2 className="font-['Space_Grotesk'] font-black text-xl sm:text-2xl text-[#F5F7FA] tracking-wide">
              DAILY QUEST REPORT
            </h2>
            <p className="text-xs sm:text-sm text-[#A3AFBF] mt-1 max-w-2xl">
              An honest daily progression analysis of yesterday&apos;s efforts, strengths, areas to refine, and a grounded plan for today.
            </p>
          </div>

          <button
            type="button"
            disabled={isGeneratingDailyReport}
            onClick={() => generateTodaysDailyReport(Boolean(dailyReport))}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#00E5FF] hover:brightness-110 disabled:opacity-60 text-[#050609] font-['Space_Grotesk'] font-bold text-xs tracking-wider shadow-[0_0_18px_rgba(0,229,255,0.28)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isGeneratingDailyReport ? 'animate-spin' : ''}`} />
            <span>
              {isGeneratingDailyReport
                ? 'Generating Report...'
                : dailyReport
                ? 'Refresh Today’s Report'
                : 'Generate Daily Report'}
            </span>
          </button>
        </div>

        {dailyReportError && (
          <div className="mt-4 rounded-xl border border-[#FF5263]/40 bg-[#FF5263]/15 p-3.5 flex items-center justify-between gap-3 text-xs text-[#FF5263]">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#FF5263] shrink-0" />
              <span>{dailyReportError}</span>
            </div>
            <button
              type="button"
              onClick={() => generateTodaysDailyReport(true)}
              className="px-3 py-1.5 rounded-lg bg-[#FF5263]/20 hover:bg-[#FF5263]/30 text-[#F5F7FA] font-semibold whitespace-nowrap shrink-0"
            >
              Retry
            </button>
          </div>
        )}
      </div>

      {/* Empty State before first generation */}
      {!dailyReport && !isGeneratingDailyReport && (
        <div className="rounded-2xl border border-[#1C2935] bg-[#111A24] p-8 text-center shadow-[0_12px_32px_rgba(5,6,9,0.65)]">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#0B1018] border border-[#FFB547]/40 flex items-center justify-center mb-4">
            <ScrollText className="w-7 h-7 text-[#FFB547]" />
          </div>
          <h3 className="font-['Space_Grotesk'] font-bold text-lg text-[#F5F7FA]">
            Your Daily Progression Report Awaits
          </h3>
          <p className="text-xs sm:text-sm text-[#A3AFBF] max-w-lg mx-auto mt-2">
            Review yesterday&apos;s recorded habits, quests, workouts, and meals and prepare focused guidance for today.
          </p>
          <button
            type="button"
            onClick={() => generateTodaysDailyReport(false)}
            className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#00E5FF] hover:brightness-110 text-[#050609] font-['Space_Grotesk'] font-bold text-xs tracking-wider shadow-[0_0_18px_rgba(0,229,255,0.28)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            Generate Today&apos;s Report
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {isGeneratingDailyReport && (
        <div className="rounded-2xl border border-[#1C2935] bg-[#111A24] p-8 text-center space-y-3">
          <div className="w-10 h-10 mx-auto rounded-full border-2 border-[#00E5FF] border-t-transparent animate-spin" />
          <p className="font-['Space_Grotesk'] text-sm font-bold text-[#00E5FF]">
            Evaluating your recorded logs...
          </p>
          <p className="text-xs text-[#A3AFBF]">
            Analyzing genuine quests, habits, workouts, and nutrition without fabricating progress.
          </p>
        </div>
      )}

      {/* Report Content */}
      {dailyReport && !isGeneratingDailyReport && (
        <div className="space-y-6">
          {/* 1. Yesterday's Performance */}
          <section className="rounded-2xl border border-[#1C2935] bg-[#111A24] p-6 shadow-[0_12px_32px_rgba(5,6,9,0.65)]">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#1C2935]">
              <div>
                <p className="text-[11px] font-['Space_Grotesk'] uppercase tracking-widest text-[#00E5FF]">
                  Section I · Yesterday&apos;s Performance ({dailyReport.yesterdayDate})
                </p>
                <h3 className="font-['Space_Grotesk'] font-bold text-lg text-[#F5F7FA] mt-0.5">
                  {dailyReport.headline}
                </h3>
              </div>
              <div className="text-right">
                <span className="text-xs text-[#A3AFBF] block">Consistency Score</span>
                <span className="font-mono font-bold text-xl text-[#00E5FF] tabular-nums">
                  {dailyReport.yesterdayPerformance.consistencyScore}%
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-4 tabular-nums">
              <div className="rounded-xl bg-[#0B1018] border border-[#1C2935] p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] text-[#A3AFBF]">
                  <ScrollText className="w-3.5 h-3.5 text-[#00E5FF]" />
                  <span>Quests</span>
                </div>
                <div className="font-mono font-bold text-lg text-[#F5F7FA] mt-1">
                  {dailyReport.yesterdayPerformance.questsCompleted}/{dailyReport.yesterdayPerformance.questsTotal}
                </div>
              </div>

              <div className="rounded-xl bg-[#0B1018] border border-[#1C2935] p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] text-[#A3AFBF]">
                  <Flame className="w-3.5 h-3.5 text-[#FFB547]" />
                  <span>Habits</span>
                </div>
                <div className="font-mono font-bold text-lg text-[#F5F7FA] mt-1">
                  {dailyReport.yesterdayPerformance.habitsCompleted}
                </div>
              </div>

              <div className="rounded-xl bg-[#0B1018] border border-[#1C2935] p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] text-[#A3AFBF]">
                  <Dumbbell className="w-3.5 h-3.5 text-[#FF5263]" />
                  <span>Workouts</span>
                </div>
                <div className="font-mono font-bold text-lg text-[#F5F7FA] mt-1">
                  {dailyReport.yesterdayPerformance.workoutsLogged}
                </div>
              </div>

              <div className="rounded-xl bg-[#0B1018] border border-[#1C2935] p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] text-[#A3AFBF]">
                  <Apple className="w-3.5 h-3.5 text-[#A3FF12]" />
                  <span>Meals</span>
                </div>
                <div className="font-mono font-bold text-lg text-[#F5F7FA] mt-1">
                  {dailyReport.yesterdayPerformance.mealsLogged}
                </div>
              </div>

              <div className="rounded-xl bg-[#0B1018] border border-[#1C2935] p-3.5 col-span-2 sm:col-span-1">
                <div className="flex items-center gap-1.5 text-[11px] text-[#A3AFBF]">
                  <Sparkles className="w-3.5 h-3.5 text-[#FFB547]" />
                  <span>XP &amp; Gold</span>
                </div>
                <div className="font-mono font-bold text-sm text-[#FFB547] mt-1.5">
                  +{dailyReport.yesterdayPerformance.playerXpEarned} XP · +{dailyReport.yesterdayPerformance.goldEarned}g
                </div>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-[#A3AFBF] leading-relaxed mt-4">
              {dailyReport.yesterdayPerformance.summary}
            </p>
          </section>

          {/* 2 & 3. Strengths & Areas for Improvement */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="rounded-2xl border border-[#A3FF12]/25 bg-[#111A24] p-5">
              <p className="text-[11px] font-['Space_Grotesk'] uppercase tracking-widest text-[#A3FF12]">
                Section II · Personal Strengths
              </p>
              <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA] mt-0.5 mb-3">
                What You Carried Well
              </h3>
              <div className="space-y-3">
                {dailyReport.personalStrengths.map((s, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-[#A3FF12]/10 border border-[#A3FF12]/25 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-[#A3FF12] flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-[#A3FF12] shrink-0" />
                        {s.title}
                      </span>
                      <span className="text-[11px] font-mono text-[#A3FF12]/80 uppercase">
                        {s.category}
                      </span>
                    </div>
                    <p className="text-xs text-[#A3AFBF] mt-1.5 leading-relaxed">{s.detail}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-[#1C2935] bg-[#111A24] p-5">
              <p className="text-[11px] font-['Space_Grotesk'] uppercase tracking-widest text-[#00E5FF]">
                Section III · Areas for Improvement
              </p>
              <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA] mt-0.5 mb-3">
                Gentle Next Adjustments
              </h3>
              <div className="space-y-3">
                {dailyReport.areasForImprovement.map((area, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-[#0B1018] border border-[#1C2935] p-3.5"
                  >
                    <div className="font-semibold text-sm text-[#F5F7FA] flex items-center gap-1.5">
                      <Compass className="w-4 h-4 text-[#00E5FF] shrink-0" />
                      {area.area}
                    </div>
                    <p className="text-xs text-[#A3AFBF] mt-1 leading-relaxed">{area.observation}</p>
                    <p className="text-xs text-[#00E5FF] mt-2 font-medium">
                      Next step: {area.gentleAction}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* 4. Today's Recommendations */}
          <section className="rounded-2xl border border-[#1C2935] bg-[#111A24] p-6 shadow-[0_12px_32px_rgba(5,6,9,0.65)]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <p className="text-[11px] font-['Space_Grotesk'] uppercase tracking-widest text-[#FFB547]">
                  Section IV · Today&apos;s Recommendations
                </p>
                <h3 className="font-['Space_Grotesk'] font-bold text-lg text-[#F5F7FA] mt-0.5">
                  Primary Focus: {dailyReport.todayRecommendations.primaryFocus}
                </h3>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#A3AFBF] tabular-nums">
                <Clock className="w-3.5 h-3.5 text-[#00E5FF]" />
                ~{dailyReport.todayRecommendations.suggestedMinutes} min suggested
              </span>
            </div>

            <ul className="space-y-2 mt-3">
              {dailyReport.todayRecommendations.realisticGoals.map((goal, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-xs sm:text-sm text-[#A3AFBF]"
                >
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#FFB547] shrink-0" />
                  <span>{goal}</span>
                </li>
              ))}
            </ul>

            <div className="mt-4 rounded-xl bg-[#0B1018] border border-[#1C2935] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-[#A3AFBF]">
                <span className="font-semibold text-[#FFB547]">Special Challenge Focus: </span>
                {dailyReport.todayRecommendations.specialChallengeAdvice}
              </div>
              <button
                type="button"
                onClick={() => setProgressionSubTab('quests')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#15202B] hover:bg-[#1C2935] border border-[#1C2935] hover:border-[#00E5FF]/50 text-xs font-semibold text-[#F5F7FA] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <span>Open Quest Board</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#00E5FF]" />
              </button>
            </div>
          </section>

          {/* 5. Daily RPG Evaluation */}
          <section className="rounded-2xl border border-[#FFB547]/30 bg-[#111A24] p-6 shadow-[0_12px_32px_rgba(5,6,9,0.65)]">
            <div className="flex items-center gap-2 text-xs text-[#FFB547] font-['Space_Grotesk'] font-bold uppercase tracking-widest mb-1">
              <Shield className="w-4 h-4" />
              <span>Section V · Daily Performance Evaluation</span>
            </div>
            <h3 className="font-['Space_Grotesk'] font-bold text-lg text-[#F5F7FA]">
              {dailyReport.dailyRpgEvaluation.mentorTitle}
            </h3>
            <p className="text-xs sm:text-sm text-[#A3AFBF] leading-relaxed mt-2">
              {dailyReport.dailyRpgEvaluation.narrative}
            </p>
            <p className="text-xs text-[#00E5FF] mt-3 pt-3 border-t border-[#1C2935]">
              Long-Term Character Growth: {dailyReport.dailyRpgEvaluation.longTermConnection}
            </p>
          </section>
        </div>
      )}
    </div>
  );
};
