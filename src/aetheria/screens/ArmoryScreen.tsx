import React, { useState } from 'react';
import {
  ArrowLeft,
  Coins,
  Crown,
  FlaskConical,
  Shield,
  Sparkles,
  Swords,
} from 'lucide-react';
import { useAetheria } from '../context/AetheriaContext';
import type { ArmoryCategory, ArmoryItem } from '../data/aetheriaTypes';
import {
  Avatar,
  BadgeChip,
  BottomSheet,
  Card,
  CurrencyPill,
  IconButton,
  PrimaryButton,
  RARITY_COLORS,
  SecondaryButton,
  SegmentedControl,
} from '../components/ui';

export const ArmoryScreen: React.FC = () => {
  const { profile, game, buyArmoryItem, equipArmoryItem, setSubView } = useAetheria();
  const [category, setCategory] = useState<ArmoryCategory>('weapons');
  const [selectedItem, setSelectedItem] = useState<ArmoryItem | null>(null);
  const [buyError, setBuyError] = useState<string | null>(null);

  const items = game.armory.filter(i => i.category === category);
  const equippedWeapon = game.armory.find(i => i.category === 'weapons' && i.equipped);
  const equippedArmor = game.armory.find(i => i.category === 'armor' && i.equipped);

  const getCategoryIcon = (cat: ArmoryCategory) =>
    cat === 'weapons' ? (
      <Swords className="w-6 h-6" />
    ) : cat === 'armor' ? (
      <Shield className="w-6 h-6" />
    ) : cat === 'buffs' ? (
      <FlaskConical className="w-6 h-6" />
    ) : (
      <Crown className="w-6 h-6" />
    );

  return (
    <div className="space-y-4 animate-page-enter pb-6">
      <div className="flex items-center justify-between gap-2">
        <IconButton aria-label="Back" onClick={() => setSubView(null)}>
          <ArrowLeft className="w-4 h-4" />
        </IconButton>
        <span className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[15px] text-[#B8A9D9]">
          Aetheria Armory
        </span>
        <CurrencyPill amount={game.forgeXp} />
      </div>

      {/* Equipped Loadout Preview */}
      <Card variant="highlighted" className="flex items-center gap-3.5">
        <Avatar
          src={profile.avatar_url}
          name={profile.username}
          level={game.level}
          size="lg"
          ringColor="#FBBF24"
          showHalo={game.armory.some(i => i.id === 'arm-cos-aura' && i.equipped)}
        />
        <div className="flex-1 min-w-0 space-y-1">
          <div className="text-[11px] font-rajdhani font-bold uppercase tracking-wider text-[#FBBF24]">
            Equipped Loadout
          </div>
          <div className="text-[13px] text-[#F5F3FF] truncate">
            Weapon: <span className="text-[#A78BFA] font-semibold">{equippedWeapon?.name || 'None'}</span>
          </div>
          <div className="text-[13px] text-[#F5F3FF] truncate">
            Armor: <span className="text-[#34D399] font-semibold">{equippedArmor?.name || 'None'}</span>
          </div>
        </div>
      </Card>

      {/* Armory Category Tabs */}
      <SegmentedControl
        options={[
          { id: 'weapons', label: 'Weapons' },
          { id: 'armor', label: 'Armor' },
          { id: 'buffs', label: 'Buffs' },
          { id: 'cosmetics', label: 'Aura' },
        ]}
        value={category}
        onChange={setCategory}
      />

      {/* Item Cards Grid */}
      <div className="grid grid-cols-2 gap-3">
        {items.map(item => {
          const rarity = RARITY_COLORS[item.rarity];
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setBuyError(null);
                setSelectedItem(item);
              }}
              className={`rounded-[20px] p-3.5 bg-[#1A0F2E]/90 border ${rarity.border} text-left flex flex-col justify-between gap-3 relative overflow-hidden cursor-pointer active:scale-[0.97] transition ${
                item.rarity === 'legendary' ? 'animate-legend-shimmer' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div
                  className={`w-11 h-11 rounded-[14px] ${rarity.bg} ${rarity.text} flex items-center justify-center`}
                >
                  {getCategoryIcon(item.category)}
                </div>
                <span className={`text-[10px] font-rajdhani font-bold uppercase ${rarity.text}`}>
                  {rarity.label}
                </span>
              </div>

              <div>
                <h4 className="font-cinzel font-bold text-[14px] text-[#F5F3FF] leading-snug">
                  {item.name}
                </h4>
                <p className="text-[11px] text-[#B8A9D9] mt-0.5">{item.statLine}</p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/10">
                {item.equipped ? (
                  <BadgeChip tone="success">Equipped</BadgeChip>
                ) : item.owned ? (
                  <BadgeChip tone="violet">Owned</BadgeChip>
                ) : (
                  <span className="inline-flex items-center gap-1 font-rajdhani font-bold text-[14px] text-[#FDE68A] tabular-nums">
                    <Coins className="w-3.5 h-3.5 text-[#FBBF24]" />
                    {item.priceForgeXp.toLocaleString()}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Item Detail BottomSheet */}
      <BottomSheet
        isOpen={selectedItem !== null}
        onClose={() => setSelectedItem(null)}
        title={selectedItem?.name || 'Relic'}
      >
        {selectedItem && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <BadgeChip
                tone={
                  selectedItem.rarity === 'legendary'
                    ? 'gold'
                    : selectedItem.rarity === 'epic'
                    ? 'violet'
                    : selectedItem.rarity === 'rare'
                    ? 'info'
                    : 'muted'
                }
              >
                {RARITY_COLORS[selectedItem.rarity].label} {selectedItem.category}
              </BadgeChip>
              <span className="font-rajdhani font-bold text-[14px] text-[#FDE68A] tabular-nums inline-flex items-center gap-1">
                <Coins className="w-4 h-4 text-[#FBBF24]" />
                {selectedItem.priceForgeXp.toLocaleString()} Forge XP
              </span>
            </div>

            <Card className="space-y-1.5">
              <div className="font-rajdhani font-bold text-[16px] text-[#A78BFA]">
                {selectedItem.statLine}
              </div>
              <p className="text-[13px] text-[#F5F3FF]">{selectedItem.bonusText}</p>
              <p className="text-[12px] text-[#B8A9D9] pt-1">{selectedItem.description}</p>
            </Card>

            {buyError && (
              <div className="p-3 rounded-[14px] bg-[#F43F5E]/15 border border-[#F43F5E]/45 text-[12px] text-[#FDA4AF] font-medium">
                {buyError}
              </div>
            )}

            {selectedItem.equipped ? (
              <SecondaryButton fullWidth disabled>
                Currently Equipped
              </SecondaryButton>
            ) : selectedItem.owned ? (
              <PrimaryButton
                onClick={() => {
                  equipArmoryItem(selectedItem.id);
                  setSelectedItem(null);
                }}
              >
                Equip Now
              </PrimaryButton>
            ) : (
              <PrimaryButton
                leftIcon={<Sparkles className="w-4 h-4 text-[#FBBF24]" />}
                onClick={() => {
                  const res = buyArmoryItem(selectedItem.id);
                  if (!res.ok) {
                    setBuyError(res.error || 'Insufficient Forge XP.');
                    return;
                  }
                  setSelectedItem(null);
                }}
              >
                Buy for {selectedItem.priceForgeXp.toLocaleString()} Forge XP
              </PrimaryButton>
            )}
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
