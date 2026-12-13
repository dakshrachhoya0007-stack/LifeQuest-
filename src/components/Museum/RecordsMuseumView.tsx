import React, { useEffect, useState } from 'react';
import { useGame } from '../../context/GameContext';
import { recordsMuseumHallImg } from '../../assets/images';
import { MUSEUM_CATEGORY_META, MUSEUM_LOCKED_MILESTONES } from '../../data/ecosystemData';
import type { MuseumCategory, MuseumRarity, MuseumRecord } from '../../types/game';
import { GoldenWorldTreeEmblem } from '../Brand/GoldenWorldTreeEmblem';
import { syncMuseumPrivacyServer } from '../../services/ecosystemService';
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  Eye,
  EyeOff,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  AnimatedCounter,
  RpgModalWrapper,
  RpgScrollReveal,
  RpgStaggerGrid,
  RpgStaggerItem,
} from '../Motion/RpgMotionPrimitives';

const RARITY_COLOR: Record<MuseumRarity, string> = {
  Common: 'text-[#A3AFBF]',
  Rare: 'text-[#00E5FF]',
  Epic: 'text-[#FF3CAC]',
  Legendary: 'text-[#FFB547]',
  Mythic: 'text-[#FF5263]',
};

export const RecordsMuseumView: React.FC = () => {
  const {
    user,
    museumData,
    museumLoading,
    fitnessIntelState,
    refreshMuseumRecords,
    reconcileMuseum,
    setActiveTab,
  } = useGame();

  const [category, setCategory] = useState<MuseumCategory | 'all'>('all');
  const [pbOnly, setPbOnly] = useState<boolean>(false);
  const [search, setSearch] = useState<string>('');
  const [sort, setSort] = useState<'newest' | 'oldest' | 'rarity' | 'value'>('newest');
  const [page, setPage] = useState<number>(1);
  const [selectedRecord, setSelectedRecord] = useState<MuseumRecord | null>(null);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  useEffect(() => {
    void refreshMuseumRecords({ category, pbOnly, search, sort, page });
  }, [category, pbOnly, sort, page]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    void refreshMuseumRecords({ category, pbOnly, search, sort, page: 1 });
  };

  const handleReconcileMuseum = async () => {
    if (syncing) return;
    setSyncing(true);
    setSyncNotice(null);
    try {
      const res = await reconcileMuseum();
      if (res.ok) {
        setSyncNotice(
          res.reconciledCount && res.reconciledCount > 0
            ? `Enshrined ${res.reconciledCount} historical milestone records.`
            : 'Museum archive and personal bests are fully synchronized.'
        );
      } else {
        setSyncNotice('Could not synchronize historical records right now.');
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleToggleMuseumPrivacy = async () => {
    if (!user?.id || syncing) return;
    setSyncing(true);
    try {
      const nextAllow = !(museumData?.allowPublic ?? true);
      await syncMuseumPrivacyServer(user.id, nextAllow);
      await refreshMuseumRecords({ category, pbOnly, search, sort, page });
    } finally {
      setSyncing(false);
    }
  };

  const records = museumData?.records || [];
  const personalBests = museumData?.personalBests || [];
  const counts = museumData?.categoryCounts || { all: 0 };
  const totalPages = museumData?.totalPages || 1;
  const totalRecords = museumData?.totalRecords || 0;
  const authoritativePbCount = museumData?.personalBestCount ?? personalBests.length;
  const authoritativeArchiveCount = museumData?.archiveCount ?? counts.all ?? 0;

  const archivedTitles = new Set(records.map(r => r.title.toLowerCase()));
  const unlockedPbTitles = new Set(personalBests.map(r => r.title.toLowerCase()));

  return (
    <div className="space-y-6 pb-12 max-w-[1360px] mx-auto">
      {/* AAA Museum Exhibition Header */}
      <div className="lq-card border-[#FFB547]/45 relative rounded-2xl overflow-hidden">
        <div className="relative h-56 sm:h-64 overflow-hidden">
          <img
            src={recordsMuseumHallImg}
            alt="Personal Records Museum Hall"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center brightness-85"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050609] via-[#0B1018]/75 to-transparent" />
          <div className="absolute bottom-5 left-5 right-5 flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="flex items-start gap-3.5 max-w-2xl">
              <div className="w-11 h-11 rounded-xl bg-[#050609]/90 border border-[#FFB547]/50 flex items-center justify-center shrink-0">
                <GoldenWorldTreeEmblem className="w-7 h-7" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#00E5FF] font-semibold uppercase tracking-widest">
                  <span className="font-['Space_Grotesk']">Permanent Archive</span>
                  <span className="text-[#687586]" aria-hidden="true">·</span>
                  <span className="tabular-nums font-mono">
                    <AnimatedCounter value={authoritativeArchiveCount} /> Enshrined Records
                  </span>
                  <span className="text-[#687586]" aria-hidden="true">·</span>
                  <span className="tabular-nums font-mono">
                    <AnimatedCounter value={authoritativePbCount} /> Active Personal Bests
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-black font-['Space_Grotesk'] text-[#F5F7FA] mt-0.5">
                  Personal Records Museum
                </h1>
                <p className="text-xs sm:text-sm text-[#A3AFBF] mt-1">
                  Every verified workout milestone, skill breakthrough, boss victory, and Personal Best—preserved chronologically.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={syncing}
                onClick={() => void handleToggleMuseumPrivacy()}
                className="lq-btn lq-btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {museumData?.allowPublic === false || user?.privacySettings?.personalRecords === 'nobody' ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5 text-[#00E5FF]" />
                    Museum Hidden
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5 text-[#A3FF12]" />
                    Showcase Public
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={syncing || museumLoading}
                onClick={() => void handleReconcileMuseum()}
                className="lq-btn lq-btn-primary px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#050609] ${syncing ? 'animate-spin' : ''}`} />
                Sync History
              </button>
            </div>
          </div>
        </div>
      </div>

      {syncNotice && (
        <div className="rounded-xl bg-[#A3FF12]/10 border border-[#A3FF12]/45 px-4 py-2.5 text-xs text-[#A3FF12] flex items-center justify-between gap-2">
          <span>{syncNotice}</span>
          <button
            type="button"
            onClick={() => setSyncNotice(null)}
            className="text-[#A3FF12]/80 hover:text-[#F5F7FA] cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Personal Best Trophy Showcase */}
      <RpgScrollReveal className="lq-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA] flex items-center gap-2">
            <Crown className="w-4 h-4 text-[#FFB547]" />
            Active Personal Best Trophy Case
          </h2>
          <div className="flex items-center gap-3">
            {fitnessIntelState && fitnessIntelState.personalRecords.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('fitness-intelligence')}
                className="text-xs font-semibold text-[#00E5FF] hover:underline cursor-pointer"
              >
                {fitnessIntelState.personalRecords.length} Fitness PRs Tracked →
              </button>
            )}
            <span className="text-[11px] text-[#A3AFBF]">
              Previous PBs remain preserved in the archive below
            </span>
          </div>
        </div>

        {personalBests.length === 0 ? (
          <p className="text-xs text-[#A3AFBF] py-4">
            Complete verified workouts, streak milestones, or raid strikes to enshrine your first Personal Best trophy.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {personalBests.slice(0, 8).map(pb => (
              <button
                key={pb.id}
                type="button"
                onClick={() => setSelectedRecord(pb)}
                className="lq-surface border-[#FFB547]/45 lq-card-interactive text-left rounded-xl p-4 space-y-1.5 cursor-pointer"
              >
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
                  <span className="text-[#FFB547]">Personal Best</span>
                  <span className={RARITY_COLOR[pb.rarity]}>{pb.rarity}</span>
                </div>
                <p className="text-sm font-bold text-[#F5F7FA] truncate">{pb.title}</p>
                <p className="text-xl font-black font-mono text-[#FFB547] tabular-nums">
                  {pb.displayValue}
                </p>
                <p className="text-[10px] text-[#A3AFBF] tabular-nums">
                  {new Date(pb.achievedAt).toLocaleDateString()}
                </p>
              </button>
            ))}
          </div>
        )}
      </RpgScrollReveal>

      {/* Filter Tabs + Search & Sort Controls */}
      <div className="lq-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 max-w-md">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#A3AFBF] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search museum records..."
                className="lq-input w-full pl-9 pr-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="lq-btn lq-btn-primary px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Filter
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#050609] rounded-xl border border-[#1C2935]">
              <button
                type="button"
                onClick={() => {
                  setPbOnly(false);
                  setPage(1);
                }}
                className={`lq-btn px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  !pbOnly ? 'lq-btn-primary' : 'text-[#A3AFBF] hover:text-[#F5F7FA]'
                }`}
              >
                Full History Archive
              </button>
              <button
                type="button"
                onClick={() => {
                  setPbOnly(true);
                  setPage(1);
                }}
                className={`lq-btn px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  pbOnly ? 'bg-[#FFB547] text-[#050609] font-bold' : 'text-[#A3AFBF] hover:text-[#F5F7FA]'
                }`}
              >
                Active PBs Only ({authoritativePbCount})
              </button>
            </div>
            <label className="text-xs text-[#A3AFBF]">Sort:</label>
            <select
              value={sort}
              onChange={e => {
                setSort(e.target.value as 'newest' | 'oldest' | 'rarity' | 'value');
                setPage(1);
              }}
              className="lq-input px-3 py-2 text-xs"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="rarity">Highest Rarity</option>
              <option value="value">Highest Value</option>
            </select>
          </div>
        </div>

        {/* Category Filter Buttons */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              setCategory('all');
              setPage(1);
            }}
            className={`lq-btn px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              category === 'all' ? 'lq-btn-primary font-bold' : 'lq-btn-secondary text-[#A3AFBF]'
            }`}
          >
            All ({counts.all || 0})
          </button>
          {(Object.keys(MUSEUM_CATEGORY_META) as MuseumCategory[]).map(catKey => (
            <button
              key={catKey}
              type="button"
              onClick={() => {
                setCategory(catKey);
                setPage(1);
              }}
              className={`lq-btn px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                category === catKey ? 'lq-btn-primary font-bold' : 'lq-btn-secondary text-[#A3AFBF]'
              }`}
            >
              {MUSEUM_CATEGORY_META[catKey].label} ({counts[catKey] || 0})
            </button>
          ))}
        </div>

        {/* Exhibition Grid */}
        {museumLoading ? (
          <div className="py-10 text-center text-xs text-[#A3AFBF]">Loading museum exhibits...</div>
        ) : records.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#A3AFBF]">
            No archived records match this filter yet.
          </div>
        ) : (
          <RpgStaggerGrid key={`${category}-${pbOnly}-${sort}-${page}`} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {records.map(rec => (
              <RpgStaggerItem key={rec.id}>
                <button
                  type="button"
                  onClick={() => setSelectedRecord(rec)}
                  className={`${
                    rec.isPersonalBest ? 'lq-card border-[#FFB547]/45' : 'lq-surface'
                  } lq-card-interactive text-left w-full h-full rounded-xl p-4 space-y-2 cursor-pointer`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[#00E5FF]">
                      {MUSEUM_CATEGORY_META[rec.category]?.label || rec.category}
                    </span>
                    <span className={`font-bold ${RARITY_COLOR[rec.rarity]}`}>
                      {rec.rarity}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-[#F5F7FA]">{rec.title}</p>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-lg font-black font-mono text-[#F5F7FA] tabular-nums">
                      {rec.displayValue}
                    </span>
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-wider ${
                        rec.isPersonalBest ? 'text-[#FFB547]' : 'text-[#687586]'
                      }`}
                    >
                      {rec.isPersonalBest ? 'Active Personal Best' : 'Historical Record'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#A3AFBF] line-clamp-2">{rec.description}</p>
                  <div className="pt-1 border-t border-[#1C2935] flex items-center justify-between text-[10px] text-[#687586]">
                    <span className="flex items-center gap-1 text-[#A3FF12]">
                      <ShieldCheck className="w-3 h-3" /> Verified
                    </span>
                    <span className="tabular-nums">
                      {new Date(rec.achievedAt).toLocaleDateString()}
                    </span>
                  </div>
                </button>
              </RpgStaggerItem>
            ))}
          </RpgStaggerGrid>
        )}

        {/* Pagination */}
        {totalRecords > 0 && (
          <div className="flex items-center justify-between pt-2 border-t border-[#1C2935] text-xs text-[#A3AFBF]">
            <span className="tabular-nums">Showing page {page} of {totalPages} ({totalRecords} total)</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}
                className="lq-btn lq-btn-secondary p-1.5 rounded-lg disabled:opacity-35 cursor-pointer"
                aria-label="Previous page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                className="lq-btn lq-btn-secondary p-1.5 rounded-lg disabled:opacity-35 cursor-pointer"
                aria-label="Next page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Locked Milestone Previews */}
      <RpgScrollReveal className="lq-card rounded-2xl p-5 space-y-4">
        <h2 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA] flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#00E5FF]" />
          Locked Milestone Exhibits Preview
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {MUSEUM_LOCKED_MILESTONES.map(m => {
            const isUnlocked =
              archivedTitles.has(m.title.toLowerCase()) ||
              unlockedPbTitles.has(m.title.toLowerCase());
            return (
              <div
                key={m.id}
                className={`rounded-xl p-3.5 border space-y-1.5 ${
                  isUnlocked
                    ? 'bg-[#A3FF12]/10 border-[#A3FF12]/40'
                    : 'lq-surface opacity-85'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-bold uppercase">
                  <span className={RARITY_COLOR[m.rarity]}>{m.rarity}</span>
                  <span className={isUnlocked ? 'text-[#A3FF12]' : 'text-[#687586]'}>
                    {isUnlocked ? 'Enshrined' : 'Locked'}
                  </span>
                </div>
                <p className="text-xs font-bold text-[#F5F7FA]">{m.title}</p>
                <p className="text-[11px] text-[#A3AFBF]">{m.requirementText}</p>
              </div>
            );
          })}
        </div>
      </RpgScrollReveal>

      {/* Detail Inspection Modal */}
      <RpgModalWrapper
        isOpen={Boolean(selectedRecord)}
        onClose={() => setSelectedRecord(null)}
        panelClassName="w-full max-w-md"
      >
        {selectedRecord && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={selectedRecord.title}
            className="lq-card border-[#FFB547]/45 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#00E5FF]">
                  {MUSEUM_CATEGORY_META[selectedRecord.category]?.label} · {selectedRecord.rarity}
                </p>
                <h3 className="text-lg font-['Space_Grotesk'] font-bold text-[#F5F7FA] mt-0.5">
                  {selectedRecord.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="lq-btn lq-btn-secondary p-1.5 rounded-lg text-[#A3AFBF] hover:text-[#F5F7FA] cursor-pointer"
                aria-label="Close record details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="lq-surface rounded-xl p-4 space-y-2">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-[#A3AFBF]">Recorded Value</span>
                <span className="text-2xl font-black font-mono text-[#FFB547] tabular-nums">
                  {selectedRecord.displayValue}
                </span>
              </div>
              <p className="text-xs text-[#A3AFBF]">{selectedRecord.description}</p>
            </div>

            <div className="space-y-1.5 text-xs text-[#A3AFBF]">
              <div className="flex justify-between">
                <span>Archive Status</span>
                <span className="font-semibold text-[#F5F7FA]">
                  {selectedRecord.isPersonalBest ? 'Current Personal Best' : 'Preserved Historical Record'}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Verification</span>
                <span className="text-[#A3FF12] font-semibold">Server-Verified Activity</span>
              </div>
              <div className="flex justify-between">
                <span>Source Reference</span>
                <span className="font-mono text-[11px]">{selectedRecord.sourceActivityRef}</span>
              </div>
              <div className="flex justify-between">
                <span>Achieved On</span>
                <span className="tabular-nums">
                  {new Date(selectedRecord.achievedAt).toLocaleString()}
                </span>
              </div>
            </div>
          </div>
        )}
      </RpgModalWrapper>
    </div>
  );
};
