import React, { useEffect, useMemo, useState } from 'react';
import { useGame } from '../../context/GameContext';
import {
  CARD_COLLECTION_ACHIEVEMENTS,
  CARD_PACKS_CATALOG,
  COLLECTIBLE_CARDS_CATALOG,
  DUPLICATE_CARD_GOLD_RATES,
} from '../../data/aaaGamingData';
import type {
  CollectibleCardCategory,
  CollectibleCardDef,
  CollectibleCardRarity,
} from '../../types/game';
import { CollectibleCardArtwork } from '../Character/Character2DAvatar';
import {
  Award,
  Coins,
  Eye,
  Heart,
  Layers,
  PackageOpen,
  X,
} from 'lucide-react';
import { FeatureBanner, FeatureTabBar } from '../Theme/FeatureThemePrimitives';
import {
  AnimatedCounter,
  RpgModalWrapper,
  RpgStaggerGrid,
  RpgStaggerItem,
  RpgSubTabTransition,
} from '../Motion/RpgMotionPrimitives';

const RARITY_COLORS: Record<CollectibleCardRarity, string> = {
  Common: 'text-[#A3AFBF]',
  Rare: 'text-[#00E5FF]',
  Epic: 'text-[#FF3CAC]',
  Legendary: 'text-[#FFB547]',
  Mythic: 'text-[#FF5263]',
};

const CATEGORY_LABELS: Record<CollectibleCardCategory | 'all', string> = {
  all: 'All Categories',
  fitness_milestone: 'Fitness Milestones',
  seasonal_theme: 'Seasonal',
  community_event: 'Community Events',
  mythic_hero: 'Mythic Heroes',
};

export const CollectibleCardsView: React.FC = () => {
  const {
    stats,
    walletState,
    cardsState,
    refreshCardsState,
    openCardPack,
    setFavoriteCards,
    claimCardAchievement,
  } = useGame();

  const [subTab, setSubTab] = useState<'binder' | 'packs' | 'achievements'>('binder');
  const [categoryFilter, setCategoryFilter] = useState<CollectibleCardCategory | 'all'>('all');
  const [rarityFilter, setRarityFilter] = useState<CollectibleCardRarity | 'all'>('all');
  const [ownershipFilter, setOwnershipFilter] = useState<'all' | 'owned' | 'unowned'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [inspectedCard, setInspectedCard] = useState<CollectibleCardDef | null>(null);
  const [drawnModalCards, setDrawnModalCards] = useState<Array<{
    card: CollectibleCardDef;
    isNew: boolean;
    bonusGoldGranted: number;
  }> | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    void refreshCardsState();
  }, []);

  const flash = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 3400);
  };

  const ownedMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of cardsState?.ownedCards || []) {
      map.set(entry.cardId, entry.quantity);
    }
    return map;
  }, [cardsState?.ownedCards]);

  const favoriteIds = cardsState?.favoriteCardIds || [];
  const goldBalance = walletState?.goldBalance ?? stats.gold;

  const rarityBreakdown = useMemo(() => {
    return (['Common', 'Rare', 'Epic', 'Legendary', 'Mythic'] as CollectibleCardRarity[]).map(r => {
      const total = COLLECTIBLE_CARDS_CATALOG.filter(c => c.rarity === r).length;
      const owned = COLLECTIBLE_CARDS_CATALOG.filter(c => c.rarity === r && ownedMap.has(c.id)).length;
      return { rarity: r, owned, total };
    });
  }, [ownedMap]);

  const filteredCards = useMemo(() => {
    return COLLECTIBLE_CARDS_CATALOG.filter(c => {
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      if (rarityFilter !== 'all' && c.rarity !== rarityFilter) return false;
      const isOwned = ownedMap.has(c.id);
      if (ownershipFilter === 'owned' && !isOwned) return false;
      if (ownershipFilter === 'unowned' && isOwned) return false;
      return true;
    });
  }, [categoryFilter, rarityFilter, ownershipFilter, ownedMap]);

  const handleToggleFavorite = async (cardId: string) => {
    if (!ownedMap.has(cardId)) return;
    const exists = favoriteIds.includes(cardId);
    if (!exists && favoriteIds.length >= 3) {
      flash('error', 'Profile showcase supports up to 3 favorite cards. Remove one first.');
      return;
    }
    const next = exists ? favoriteIds.filter(id => id !== cardId) : [...favoriteIds, cardId];
    setBusyId(`fav-${cardId}`);
    const res = await setFavoriteCards(next);
    setBusyId(null);
    if (res.success) flash('success', exists ? 'Removed from favorite showcase.' : 'Added to favorite showcase!');
    else flash('error', res.error || 'Could not update favorites.');
  };

  const handleOpenPack = async (packId: string) => {
    setBusyId(`pack-${packId}`);
    const res = await openCardPack(packId, 'gold');
    setBusyId(null);
    if (!res.success || !res.drawnCards) {
      flash('error', res.error || 'Could not open card pack.');
      return;
    }
    const resolved = res.drawnCards
      .map(d => {
        const card = COLLECTIBLE_CARDS_CATALOG.find(c => c.id === d.cardId);
        return card ? { card, isNew: d.isNew, bonusGoldGranted: d.bonusGoldGranted } : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    setDrawnModalCards(resolved);
    if ((res.totalBonusGoldGranted || 0) > 0) {
      flash('success', `Converted duplicate draws into +${res.totalBonusGoldGranted} Bonus Gold.`);
    }
  };

  const handleClaimAchievement = async (achievementId: string) => {
    setBusyId(`ach-${achievementId}`);
    const res = await claimCardAchievement(achievementId);
    setBusyId(null);
    if (res.success) flash('success', 'Card collection achievement claimed!');
    else flash('error', res.error || 'Requirements not met yet.');
  };

  return (
    <div className="space-y-6 pb-12 max-w-[1360px] mx-auto">
      {/* Header Summary */}
      <FeatureBanner
        themeId="character"
        className="flex flex-col xl:flex-row xl:items-center justify-between gap-5"
      >
        <div className="space-y-2">
          <div className="text-xs font-['Space_Grotesk'] font-bold uppercase tracking-widest text-[#00E5FF]">
            2D Collectible Chronicle Binder
          </div>
          <h2 className="text-2xl font-black font-['Space_Grotesk'] text-[#F5F7FA]">
            Card Collection
          </h2>
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#A3AFBF] tabular-nums">
            <span>
              <strong className="text-[#F5F7FA]">
                <AnimatedCounter value={ownedMap.size} />
              </strong>{' '}
              / {COLLECTIBLE_CARDS_CATALOG.length} Cards Owned ({cardsState?.completionPercent || 0}%)
            </span>
            <span aria-hidden="true" className="text-[#687586]">·</span>
            <span className="text-[#FFB547] font-mono">
              <AnimatedCounter value={goldBalance} /> Gold
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] tabular-nums">
            {rarityBreakdown.map(r => (
              <span key={r.rarity} className={RARITY_COLORS[r.rarity]}>
                {r.rarity}: {r.owned}/{r.total}
              </span>
            ))}
          </div>
        </div>

        <FeatureTabBar
          themeId="character"
          layoutId="cards-subtab-pill"
          ariaLabel="Card collection sections"
          activeId={subTab}
          onSelect={id => setSubTab(id)}
          tabs={[
            { id: 'binder', label: 'Card Binder', icon: Layers },
            { id: 'packs', label: 'Card Packs', icon: PackageOpen },
            { id: 'achievements', label: 'Deck Honors', icon: Award },
          ]}
        />
      </FeatureBanner>

      {notice && (
        <div
          className={`rounded-xl px-4 py-3 text-xs border ${
            notice.type === 'success'
              ? 'bg-[#A3FF12]/10 border-[#A3FF12]/45 text-[#A3FF12]'
              : 'bg-[#FF5263]/12 border-[#FF5263]/45 text-[#FF5263]'
          }`}
        >
          {notice.text}
        </div>
      )}

      <RpgSubTabTransition tabKey={subTab}>
        {/* BINDER TAB */}
        {subTab === 'binder' && (
          <div className="space-y-5">
            {/* Favorites Showcase Strip */}
            <div className="lq-card rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA] flex items-center gap-2">
                  <Heart className="w-4 h-4 text-[#FF3CAC]" />
                  Pinned Profile Favorite Cards ({favoriteIds.length} / 3)
                </h3>
                <span className="text-xs text-[#A3AFBF]">Shown on your Public Champion Profile</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[0, 1, 2].map(slot => {
                  const cid = favoriteIds[slot];
                  const card = cid ? COLLECTIBLE_CARDS_CATALOG.find(c => c.id === cid) : null;
                  return card ? (
                    <div
                      key={card.id}
                      className="lq-surface border-[#FFB547]/45 rounded-xl p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className={`text-[11px] font-semibold ${RARITY_COLORS[card.rarity]}`}>{card.rarity}</p>
                        <p className="font-['Space_Grotesk'] font-bold text-xs text-[#F5F7FA] truncate">{card.name}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleToggleFavorite(card.id)}
                        className="lq-btn px-2.5 py-1 rounded-lg bg-[#050609] hover:bg-[#FF5263]/15 border border-[#1C2935] hover:border-[#FF5263]/50 text-[11px] text-[#FF5263] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <div
                      key={slot}
                      className="rounded-xl bg-[#050609]/70 border border-dashed border-[#1C2935] p-3 text-xs text-[#687586] flex items-center justify-center"
                    >
                      Favorite Slot {slot + 1} Empty
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Filter Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'fitness_milestone', 'seasonal_theme', 'community_event', 'mythic_hero'] as const).map(
                  cat => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`lq-btn px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                        categoryFilter === cat ? 'lq-btn-primary' : 'lq-btn-secondary text-[#A3AFBF]'
                      }`}
                    >
                      {CATEGORY_LABELS[cat]}
                    </button>
                  )
                )}
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={rarityFilter}
                  onChange={e => setRarityFilter(e.target.value as CollectibleCardRarity | 'all')}
                  className="lq-input px-3 py-1.5 text-xs"
                >
                  <option value="all">All Rarities</option>
                  {(['Common', 'Rare', 'Epic', 'Legendary', 'Mythic'] as CollectibleCardRarity[]).map(r => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <select
                  value={ownershipFilter}
                  onChange={e => setOwnershipFilter(e.target.value as 'all' | 'owned' | 'unowned')}
                  className="lq-input px-3 py-1.5 text-xs"
                >
                  <option value="all">All Status</option>
                  <option value="owned">Owned Only</option>
                  <option value="unowned">Missing Only</option>
                </select>
              </div>
            </div>

            {/* Card Grid */}
            <RpgStaggerGrid
              key={`${categoryFilter}-${rarityFilter}-${ownershipFilter}`}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
            >
              {filteredCards.map(card => {
                const qty = ownedMap.get(card.id) || 0;
                const isOwned = qty > 0;
                const isFav = favoriteIds.includes(card.id);
                return (
                  <RpgStaggerItem key={card.id}>
                    <div
                      className={`${
                        isOwned
                          ? isFav
                            ? 'lq-card border-[#FFB547]/50 lq-card-interactive'
                            : 'lq-card lq-card-interactive'
                          : 'lq-surface opacity-75'
                      } rounded-2xl p-4 h-full flex flex-col justify-between gap-3`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className={`font-semibold ${RARITY_COLORS[card.rarity]}`}>{card.rarity}</span>
                          <span className="text-[#A3AFBF] font-mono tabular-nums">
                            {isOwned ? `Owned x${qty}` : 'Unowned'}
                          </span>
                        </div>

                        <CollectibleCardArtwork card={card} size="sm" />

                        <div>
                          <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA] truncate">{card.name}</h4>
                          <p className="text-[11px] text-[#A3AFBF] mt-0.5">
                            {card.subtitle}
                            {card.limitedEdition ? ' · Limited' : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setInspectedCard(card)}
                          className="lq-btn lq-btn-secondary flex-1 py-1.5 px-2.5 rounded-lg text-xs flex items-center justify-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Inspect
                        </button>
                        {isOwned && (
                          <button
                            type="button"
                            disabled={busyId === `fav-${card.id}`}
                            onClick={() => void handleToggleFavorite(card.id)}
                            className={`lq-btn py-1.5 px-2.5 rounded-lg text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                              isFav
                                ? 'bg-[#00E5FF]/15 border border-[#00E5FF]/60 text-[#00E5FF]'
                                : 'lq-btn-secondary text-[#A3AFBF]'
                            }`}
                          >
                            {isFav ? 'Pinned' : 'Pin'}
                          </button>
                        )}
                      </div>
                    </div>
                  </RpgStaggerItem>
                );
              })}
            </RpgStaggerGrid>
          </div>
        )}

        {/* PACKS TAB */}
        {subTab === 'packs' && (
          <div className="space-y-6">
            <div className="lq-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA]">
                  Transparent Card Packs · Earned Gold Only
                </h3>
                <p className="text-xs text-[#A3AFBF]">
                  Every pack displays exact rarity odds summing to 100%. Duplicate draws grant bonus Gold (Common {DUPLICATE_CARD_GOLD_RATES.Common}g, Rare {DUPLICATE_CARD_GOLD_RATES.Rare}g, Epic {DUPLICATE_CARD_GOLD_RATES.Epic}g, Legendary {DUPLICATE_CARD_GOLD_RATES.Legendary}g, Mythic {DUPLICATE_CARD_GOLD_RATES.Mythic}g).
                </p>
              </div>
              <div className="lq-surface border-[#FFB547]/45 rounded-xl px-4 py-2 text-xs font-mono font-bold text-[#FFB547] flex items-center gap-2 shrink-0 tabular-nums">
                <Coins className="w-4 h-4" />
                <span><AnimatedCounter value={goldBalance} /> Gold</span>
              </div>
            </div>

            <RpgStaggerGrid className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {CARD_PACKS_CATALOG.map(pack => {
                const price = pack.priceGold;
                const canAfford = goldBalance >= price;
                return (
                  <RpgStaggerItem key={pack.id}>
                    <div className="lq-card lq-card-interactive rounded-2xl p-5 h-full flex flex-col justify-between gap-5">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#00E5FF]">{pack.cardCount} Cards Inside</span>
                          <span className="text-[#A3AFBF]">Min {pack.guaranteedMinRarity}</span>
                        </div>
                        <h4 className="font-['Space_Grotesk'] font-bold text-lg text-[#F5F7FA]">{pack.name}</h4>
                        <p className="text-xs text-[#A3AFBF] leading-relaxed">{pack.description}</p>

                        <div className="pt-2 border-t border-[#1C2935] space-y-1.5">
                          <p className="text-[11px] font-semibold text-[#A3AFBF]">Disclosed Drop Odds (100%)</p>
                          <div className="grid grid-cols-2 gap-1 text-[11px] font-mono tabular-nums">
                            {(['Common', 'Rare', 'Epic', 'Legendary', 'Mythic'] as CollectibleCardRarity[]).map(r => (
                              <div key={r} className="flex items-center justify-between pr-2">
                                <span className={RARITY_COLORS[r]}>{r}</span>
                                <span className="text-[#F5F7FA]">{pack.dropRates[r]}%</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!canAfford || busyId === `pack-${pack.id}`}
                        onClick={() => void handleOpenPack(pack.id)}
                        className={`lq-btn w-full py-2.5 px-4 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                          canAfford ? 'bg-[#FFB547] text-[#050609] hover:brightness-105' : 'lq-btn-secondary opacity-50'
                        }`}
                      >
                        {busyId === `pack-${pack.id}`
                          ? 'Opening Pack...'
                          : `Open Pack (${price} Gold)`}
                      </button>
                    </div>
                  </RpgStaggerItem>
                );
              })}
            </RpgStaggerGrid>
          </div>
        )}

        {/* CARD ACHIEVEMENTS TAB */}
        {subTab === 'achievements' && (
          <RpgStaggerGrid className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {CARD_COLLECTION_ACHIEVEMENTS.map(ach => {
              const claimed = cardsState?.claimedCollectionAchievements?.includes(ach.id);
              const currentCount = ach.requiredRarity
                ? COLLECTIBLE_CARDS_CATALOG.filter(c => c.rarity === ach.requiredRarity && ownedMap.has(c.id))
                    .length
                : ownedMap.size;
              const eligible = currentCount >= ach.requiredUniqueCards && !claimed;

              return (
                <RpgStaggerItem key={ach.id}>
                  <div className="lq-card lq-card-interactive rounded-2xl p-5 flex items-center justify-between gap-4 h-full">
                    <div className="space-y-1">
                      <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA]">{ach.title}</h4>
                      <p className="text-xs text-[#A3AFBF]">{ach.description}</p>
                      <p className="text-xs text-[#00E5FF] font-mono tabular-nums pt-1">
                        Progress: {Math.min(currentCount, ach.requiredUniqueCards)} / {ach.requiredUniqueCards} · <span className="text-[#FFB547]">+{ach.rewardGold} Gold</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!eligible || busyId === `ach-${ach.id}`}
                      onClick={() => void handleClaimAchievement(ach.id)}
                      className={`lq-btn px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                        claimed
                          ? 'bg-[#A3FF12]/15 border border-[#A3FF12]/45 text-[#A3FF12]'
                          : eligible
                          ? 'bg-[#FFB547] text-[#050609] hover:brightness-105 font-bold'
                          : 'lq-btn-secondary opacity-50'
                      }`}
                    >
                      {claimed ? 'Claimed' : eligible ? 'Claim' : 'Locked'}
                    </button>
                  </div>
                </RpgStaggerItem>
              );
            })}
          </RpgStaggerGrid>
        )}
      </RpgSubTabTransition>

      {/* Card Detail Inspection Modal */}
      <RpgModalWrapper
        isOpen={Boolean(inspectedCard)}
        onClose={() => setInspectedCard(null)}
        panelClassName="w-full max-w-md"
      >
        {inspectedCard && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={inspectedCard.name}
            className="lq-card border-[#FFB547]/45 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`text-xs font-bold ${RARITY_COLORS[inspectedCard.rarity]}`}>
                {inspectedCard.rarity} · {CATEGORY_LABELS[inspectedCard.category]}
              </span>
              <button
                type="button"
                onClick={() => setInspectedCard(null)}
                aria-label="Close card preview"
                className="text-[#A3AFBF] hover:text-[#F5F7FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <CollectibleCardArtwork card={inspectedCard} size="lg" />
            <div>
              <h3 className="font-['Space_Grotesk'] font-black text-xl text-[#F5F7FA]">{inspectedCard.name}</h3>
              <p className="text-xs text-[#00E5FF] mt-0.5">{inspectedCard.subtitle}</p>
              <p className="text-xs text-[#A3AFBF] mt-3 leading-relaxed">{inspectedCard.lore}</p>
            </div>
            <div className="pt-3 border-t border-[#1C2935] flex items-center justify-between text-xs">
              <span className="text-[#A3AFBF]">{inspectedCard.flavorStatLabel}</span>
              <span className="font-bold text-[#00E5FF]">{inspectedCard.flavorStatValue}</span>
            </div>
          </div>
        )}
      </RpgModalWrapper>

      {/* Pack Reveal Modal */}
      <RpgModalWrapper
        isOpen={Boolean(drawnModalCards)}
        onClose={() => setDrawnModalCards(null)}
        panelClassName="w-full max-w-2xl"
      >
        {drawnModalCards && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Cards Drawn From Pack"
            className="lq-card border-[#FFB547]/45 rounded-2xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-['Space_Grotesk'] font-black text-lg text-[#00E5FF]">
                Cards Drawn From Pack
              </h3>
              <button
                type="button"
                onClick={() => setDrawnModalCards(null)}
                className="lq-btn lq-btn-primary px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {drawnModalCards.map((d, i) => (
                <div
                  key={`${d.card.id}-${i}`}
                  className="lq-surface rounded-xl p-3 space-y-2.5"
                >
                  <CollectibleCardArtwork card={d.card} size="sm" />
                  <div>
                    <p className={`text-[11px] font-bold ${RARITY_COLORS[d.card.rarity]}`}>
                      {d.card.rarity} · {d.isNew ? 'New Card' : `+${d.bonusGoldGranted} Bonus Gold`}
                    </p>
                    <h4 className="font-['Space_Grotesk'] font-bold text-xs text-[#F5F7FA] mt-0.5">
                      {d.card.name}
                    </h4>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </RpgModalWrapper>
    </div>
  );
};
