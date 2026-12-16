import * as THREE from 'three';
import { PlayableHeroId } from '../../types/game';
import { getStarterPresetForHero } from '../../data/humanCharacterData';
import { buildHumanCharacter3D } from './humanCharacter3d';

export interface Hero3DRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  chest: THREE.Group;
  headGroup: THREE.Group;
  shoulderL: THREE.Group;
  forearmL: THREE.Group;
  shoulderR: THREE.Group;
  forearmR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
}

export interface HeroLocomotionState {
  speedRatio: number;
  isSprinting: boolean;
  isGrounded: boolean;
  verticalVelocity: number;
}

export interface Hero3DInstance {
  heroId: PlayableHeroId;
  root: THREE.Group;
  rig: Hero3DRig;
  isExternalGlb?: boolean;
  update: (
    dt: number,
    elapsed: number,
    introElapsed: number,
    locomotion?: HeroLocomotionState
  ) => void;
  dispose: () => void;
}

export function buildHero3DModel(heroId: PlayableHeroId): Hero3DInstance {
  const preset = getStarterPresetForHero(heroId);
  const human = buildHumanCharacter3D(preset.config);

  const rig: Hero3DRig = {
    root: human.root,
    hips: human.rig.hips,
    torso: human.rig.torso,
    chest: human.rig.chest,
    headGroup: human.rig.headGroup,
    shoulderL: human.rig.shoulderL,
    forearmL: human.rig.elbowL,
    shoulderR: human.rig.shoulderR,
    forearmR: human.rig.elbowR,
    legL: human.rig.hipL,
    legR: human.rig.hipR,
  };

  return {
    heroId,
    root: human.root,
    rig,
    update: (dt, elapsed, _introElapsed, locomotion) => {
      if (locomotion && locomotion.speedRatio > 0.1) {
        human.setAnimation(locomotion.isSprinting ? 'run' : 'walk');
      } else {
        human.setAnimation('idle');
      }
      human.update(dt, elapsed);
    },
    dispose: () => {
      human.dispose();
    },
  };
}
