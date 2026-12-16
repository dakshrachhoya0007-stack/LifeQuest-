import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Coins,
  Eye,
  History,
  Play,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import {
  ANIMATION_EFFECTS_CATALOG,
  ANIMATION_EFFECT_SLOTS,
  ANIMATION_RARITIES,
  createEmptyEquippedAnimations,
  getAnimationEffectById,
} from '../../data/animationEffectsData';
import type {
  AnimationEffectDef,
  AnimationEffectRarity,
  AnimationEffectSlot,
} from '../../types/game';
import { getRarityStyle } from '../../utils/rarityStyles';
import { sound } from '../../utils/audio';
import { RpgModalWrapper, RpgStaggerGrid, RpgStaggerItem } from '../Motion/RpgMotionPrimitives';
import { AnimationEffectPreviewer } from './AnimationEffectPreviewer';

export const AnimationEffectsStoreTab: React.FC = () => {
  const {
    stats,
    walletState,
    animationEffectsState,
    refreshAnimationEffectsState,
    purchaseAnimationEffect,
    equipAnimationEffect,
  } = useGame();

  const [slotFilter, setSlotFilter] = useState<AnimationEffectSlot | 'all'>('all');
  const [rarityFilter, setRarityFilter] = useState<AnimationEffectRarity | 'all'>('all');
  const [seasonalOnly, setSeasonalOnly] = useState(false);
  const [previewEffect, setPreviewEffect] = useState<AnimationEffectDef>(ANIMATION_EFFECTS_CATALOG[0]);
  const [replayKey, setReplayKey] = useState(1);
  const [confirmPurchaseItem, setConfirmPurchaseItem] = useState<AnimationEffectDef | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showOrderHistory, setShowOrderHistory] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    void refreshAnimationEffectsState();
  }, []);

  const goldBalance = walletState?.goldBalance ?? stats.gold;
  const ownedSet = useMemo(
    () => new Set(animationEffectsState?.ownedEffectIds || []),
    [animationEffectsState?.ownedEffectIds]
  );
  const equippedBySlot: Record<AnimationEffectSlot, string | null> =
    animationEffectsState?.equippedBySlot || createEmptyEquippedAnimations();

  const filteredEffects = useMemo(() => {
    return ANIMATION_EFFECTS_CATALOG.filter(item => {
      if (slotFilter !== 'all' && item.slot !== slotFilter) return false;
      if (rarityFilter !== 'all' && item.rarity !== rarityFilter) return false;
      if (seasonalOnly && !item.seasonalLimited) return false;
      return true;
    });
  }, [slotFilter, rarityFilter, seasonalOnly]);

  const flashNotice = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice(null), 4000);
  };

  const handleConfirmPurchase = async () => {
    if (!confirmPurchaseItem || busyId) return;
    setBusyId(confirmPurchaseItem.id);
    const res = await purchaseAnimationEffect(confirmPurchaseItem.id);
    setBusyId(null);
    if (res.success) {
      sound.playQuestComplete();
      flashNotice('success', `Unlocked ${confirmPurchaseItem.name}! Ready to equip in ${confirmPurchaseItem.slotLabel}.`);
      setConfirmPurchaseItem(null);
    } else {
      flashNotice('error', res.error || 'Could not complete purchase.');
    }
  };

  const handleToggleEquip = async (effect: AnimationEffectDef) => {
    if (busyId) return;
    const isEquipped = equippedBySlot[effect.slot] === effect.id;
    setBusyId(effect.id);
    const res = await equipAnimationEffect(effect.slot, isEquipped ? null : effect.id);
    setBusyId(null);
    if (res.success) {
      sound.playClick();
      flashNotice(
        'success',
        isEquipped
          ? `Unequipped ${effect.name} from ${effect.slotLabel}.`
          : `Equipped ${effect.name} to ${effect.slotLabel}!`
      );
    } else {
      flashNotice('error', res.error || 'Could not update slot.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Cosmetic Parity & Live Interactive Preview Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Live Preview Box */}
        <div className="lg:col-span-5 lq-card rounded-2xl border border-[#1C2935] p-5 flex flex-col justify-between gap-4 bg-[#0B1018]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-widest text-[#00E5FF] font-bold block">
                Interactive FX Preview
              </span>
              <h2 className="font-['Space_Grotesk'] font-black text-lg text-[#F5F7FA] mt-0.5">
                {previewEffect.name}
              </h2>
              <p className="text-xs text-[#A3AFBF] mt-0.5">
                {previewEffect.slotLabel} · <span className="text-[#F5F7FA]">{previewEffect.rarity}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setReplayKey(k => k + 1);
                sound.playClick();
              }}
              className="px-3 py-1.5 rounded-xl bg-[#111A24] border border-[#1C2935] hover:border-[#00E5FF] text-xs font-semibold text-[#F5F7FA] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Play className="w-3.5 h-3.5 text-[#00E5FF]" />
              Play FX
            </button>
          </div>

          <AnimationEffectPreviewer
            effect={previewEffect}
            playKey={replayKey}
            onReplay={() => setReplayKey(k => k + 1)}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-[#1C2935]">
            <span className="inline-flex items-center gap-1.5 text-[#A3FF12] font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              Cosmetic Only · Zero Gameplay Advantage
            </span>
            <span className="font-mono font-bold text-[#FFB547] inline-flex items-center gap-1 tabular-nums">
              <Coins className="w-3.5 h-3.5" />
              {previewEffect.priceGold} Gold
            </span>
          </div>
        </div>

        {/* Right: Active Slot Loadout Summary */}
        <div className="lg:col-span-7 lq-card rounded-2xl border border-[#1C2935] p-5 flex flex-col justify-between gap-4 bg-[#0B1018]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-widest text-[#FF3CAC] font-bold block">
                Compatible Slot Loadout
              </span>
              <h3 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA]">
                Equipped Animation Effects ({Object.values(equippedBySlot).filter(Boolean).length}/7)
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowOrderHistory(v => !v)}
              className="px-3 py-1.5 rounded-xl bg-[#111A24] border border-[#1C2935] hover:border-[#00E5FF] text-xs font-semibold text-[#A3AFBF] hover:text-[#F5F7FA] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <History className="w-3.5 h-3.5 text-[#00E5FF]" />
              {showOrderHistory ? 'Hide Purchase Log' : 'Order History'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {ANIMATION_EFFECT_SLOTS.map(slot => {
              const equippedId = equippedBySlot[slot.id] || null;
              const equippedDef = getAnimationEffectById(equippedId);
              return (
                <div
                  key={slot.id}
                  className="px-3 py-2.5 rounded-xl bg-[#050609] border border-[#1C2935] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#687586] block">
                      {slot.shortLabel}
                    </span>
                    <span className="text-xs font-semibold text-[#F5F7FA] truncate block">
                      {equippedDef ? equippedDef.name : 'Default (None Equipped)'}
                    </span>
                  </div>
                  {equippedDef && (
                    <button
                      type="button"
                      disabled={busyId === equippedDef.id}
                      onClick={() => void handleToggleEquip(equippedDef)}
                      className="px-2 py-1 rounded-lg bg-[#15202B] border border-[#1C2935] hover:border-[#FF5263] text-[10px] font-semibold text-[#A3AFBF] hover:text-[#FF5263] cursor-pointer shrink-0"
                    >
                      Unequip
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Filter Controls */}
      <div className="lq-card rounded-2xl border border-[#1C2935] p-4 space-y-3 bg-[#0B1018]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSlotFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
              slotFilter === 'all'
                ? 'bg-[#00E5FF] text-[#050609] border-[#00E5FF]'
                : 'bg-[#111A24] text-[#A3AFBF] border-[#1C2935] hover:text-[#F5F7FA]'
            }`}
          >
            All Slots
          </button>
          {ANIMATION_EFFECT_SLOTS.map(slot => (
            <button
              key={slot.id}
              type="button"
              onClick={() => setSlotFilter(slot.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                slotFilter === slot.id
                  ? 'bg-[#00E5FF] text-[#050609] border-[#00E5FF]'
                  : 'bg-[#111A24] text-[#A3AFBF] border-[#1C2935] hover:text-[#F5F7FA]'
              }`}
            >
              {slot.shortLabel}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1C2935]">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRarityFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border cursor-pointer ${
                rarityFilter === 'all'
                  ? 'bg-[#15202B] text-[#00E5FF] border-[#00E5FF]'
                  : 'bg-[#050609] text-[#A3AFBF] border-[#1C2935]'
              }`}
            >
              All Rarities
            </button>
            {ANIMATION_RARITIES.map(r => (
              <button
                key={r}
                type="button"
                onClick={() => setRarityFilter(r)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border cursor-pointer ${
                  rarityFilter === r
                    ? 'bg-[#15202B] text-[#00E5FF] border-[#00E5FF]'
                    : 'bg-[#050609] text-[#A3AFBF] border-[#1C2935]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSeasonalOnly(v => !v)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${
              seasonalOnly
                ? 'bg-[#FF3CAC]/15 text-[#FF3CAC] border-[#FF3CAC]/60'
                : 'bg-[#050609] text-[#A3AFBF] border-[#1C2935] hover:text-[#F5F7FA]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Seasonal Limited Only
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium text-center ${
            notice.type === 'error'
              ? 'bg-[#FF5263]/12 border-[#FF5263]/45 text-[#FF5263]'
              : 'bg-[#A3FF12]/10 border-[#A3FF12]/45 text-[#A3FF12]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Animation Effects Catalog Grid */}
      <RpgStaggerGrid className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {filteredEffects.map(effect => {
          const owned = ownedSet.has(effect.id);
          const equipped = equippedBySlot[effect.slot] === effect.id;
          const canAfford = goldBalance >= effect.priceGold;
          const rStyle = getRarityStyle(
            effect.rarity === 'Common' ? 'Common' : (effect.rarity as any)
          );

          return (
            <RpgStaggerItem key={effect.id}>
              <div
                className={`lq-card rounded-2xl border p-4 h-full flex flex-col justify-between gap-4 transition-all bg-[#0B1018] ${
                  equipped
                    ? 'border-[#A3FF12] shadow-[0_0_24px_-10px_rgba(163,255,18,0.45)]'
                    : previewEffect.id === effect.id
                    ? 'border-[#00E5FF]/80'
                    : rStyle.border
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className={`font-mono font-bold uppercase tracking-wider ${rStyle.text}`}>
                      {effect.rarity}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {effect.seasonalLimited && (
                        <span className="px-2 py-0.5 rounded bg-[#FF3CAC]/15 border border-[#FF3CAC]/45 text-[#FF3CAC] text-[10px] font-mono font-bold">
                          {effect.seasonTag || 'Limited'}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded bg-[#111A24] border border-[#1C2935] text-[#A3AFBF] text-[10px] font-mono">
                        {effect.slotLabel}
                      </span>
                    </div>
                  </div>

                  <AnimationEffectPreviewer effect={effect} compact />

                  <div>
                    <h4 className="font-['Space_Grotesk'] font-bold text-base text-[#F5F7FA]">
                      {effect.name}
                    </h4>
                    <p className="text-xs text-[#A3AFBF] mt-1 leading-relaxed">{effect.description}</p>
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-[#1C2935]">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-[#687586]">Cosmetic Effect</span>
                    {owned ? (
                      <span className="text-[#A3FF12] font-bold inline-flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> Owned Permanently
                      </span>
                    ) : (
                      <span
                        className={`font-bold inline-flex items-center gap-1 tabular-nums ${
                          canAfford ? 'text-[#FFB547]' : 'text-[#FF5263]'
                        }`}
                      >
                        <Coins className="w-3.5 h-3.5" />
                        {effect.priceGold} Gold
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewEffect(effect);
                        setReplayKey(k => k + 1);
                        sound.playClick();
                      }}
                      className="px-3 py-2 rounded-xl bg-[#111A24] border border-[#1C2935] hover:border-[#00E5FF] text-xs font-semibold text-[#F5F7FA] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#00E5FF]" />
                      Preview
                    </button>

                    {owned ? (
                      <button
                        type="button"
                        disabled={busyId === effect.id}
                        onClick={() => void handleToggleEquip(effect)}
                        className={`flex-1 py-2 px-3 rounded-xl font-['Space_Grotesk'] font-bold text-xs tracking-wider cursor-pointer ${
                          equipped
                            ? 'bg-[#A3FF12]/15 border border-[#A3FF12] text-[#A3FF12]'
                            : 'bg-[#00E5FF] text-[#050609] hover:brightness-110'
                        }`}
                      >
                        {busyId === effect.id
                          ? 'UPDATING...'
                          : equipped
                          ? 'EQUIPPED (UNEQUIP)'
                          : 'EQUIP TO SLOT'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford || busyId === effect.id}
                        onClick={() => setConfirmPurchaseItem(effect)}
                        className={`flex-1 py-2 px-3 rounded-xl font-['Space_Grotesk'] font-black text-xs tracking-wider inline-flex items-center justify-center gap-1.5 ${
                          canAfford
                            ? 'bg-[#FFB547] text-[#050609] hover:brightness-105 cursor-pointer'
                            : 'bg-[#111A24] border border-[#1C2935] text-[#687586] opacity-60 cursor-not-allowed'
                        }`}
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        {canAfford ? `BUY · ${effect.priceGold}G` : `NEED ${effect.priceGold}G`}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </RpgStaggerItem>
          );
        })}
      </RpgStaggerGrid>

      {/* Order History Section */}
      {showOrderHistory && (
        <div className="lq-card rounded-2xl border border-[#1C2935] p-5 bg-[#0B1018] space-y-3">
          <h4 className="font-['Space_Grotesk'] font-bold text-sm text-[#F5F7FA] flex items-center gap-2">
            <History className="w-4 h-4 text-[#00E5FF]" />
            Animation Effects Purchase History
          </h4>
          {!animationEffectsState?.orders?.length ? (
            <p className="text-xs text-[#687586]">No animation effects purchased yet.</p>
          ) : (
            <div className="divide-y divide-[#1C2935] text-xs">
              {animationEffectsState.orders.map(order => {
                const def = getAnimationEffectById(order.effectId);
                return (
                  <div
                    key={order.id}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <span className="font-semibold text-[#F5F7FA]">
                        {def?.name || order.effectId}
                      </span>
                      <span className="text-[#687586] ml-2 font-mono text-[11px]">
                        {def?.slotLabel || order.slot} · {def?.rarity || 'Common'}
                      </span>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <span className="text-[#FFB547] font-bold">-{order.pricePaid} Gold</span>
                      <span className="text-[#687586] ml-2 text-[10px]">
                        {new Date(order.purchasedAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Purchase Confirmation Modal */}
      <RpgModalWrapper
        isOpen={Boolean(confirmPurchaseItem)}
        onClose={() => !busyId && setConfirmPurchaseItem(null)}
        panelClassName="w-full max-w-md"
      >
        {confirmPurchaseItem && (
          <div className="rounded-2xl bg-[#0B1018] border border-[#00E5FF]/50 p-5 space-y-4 shadow-[0_24px_64px_rgba(0,0,0,0.92)]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-[#00E5FF] font-bold">
                  Confirm Animation Effect Purchase
                </span>
                <h3 className="font-['Space_Grotesk'] font-black text-lg text-[#F5F7FA] mt-0.5">
                  {confirmPurchaseItem.name}
                </h3>
              </div>
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => setConfirmPurchaseItem(null)}
                className="p-1.5 rounded-lg text-[#A3AFBF] hover:text-[#F5F7FA] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <AnimationEffectPreviewer effect={confirmPurchaseItem} compact />

            <div className="rounded-xl bg-[#050609] border border-[#1C2935] p-3 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[#A3AFBF]">Slot</span>
                <span className="font-semibold text-[#F5F7FA]">{confirmPurchaseItem.slotLabel}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#A3AFBF]">Rarity</span>
                <span className="font-semibold text-[#00E5FF]">{confirmPurchaseItem.rarity}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#A3AFBF]">Price</span>
                <span className="font-mono font-bold text-[#FFB547]">
                  {confirmPurchaseItem.priceGold} Gold
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#A3AFBF]">Gameplay Stat Boost</span>
                <span className="font-semibold text-[#A3FF12]">None (Pure Cosmetic)</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => setConfirmPurchaseItem(null)}
                className="px-4 py-2.5 rounded-xl bg-[#111A24] border border-[#1C2935] text-xs font-semibold text-[#A3AFBF] hover:text-[#F5F7FA] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => void handleConfirmPurchase()}
                className="px-5 py-2.5 rounded-xl bg-[#FFB547] hover:brightness-105 text-[#050609] font-['Space_Grotesk'] font-black text-xs tracking-wider cursor-pointer"
              >
                {busyId ? 'PURCHASING...' : `PAY ${confirmPurchaseItem.priceGold} GOLD`}
              </button>
            </div>
          </div>
        )}
      </RpgModalWrapper>
    </div>
  );
};
