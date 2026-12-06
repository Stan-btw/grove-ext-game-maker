/**
 * Lazy sprite URL loaders for the Regicide arcade.
 *
 * Each loader returns a sorted array of URL strings for one sprite
 * sequence (idle, walk, combo1, etc.). They are deliberately not invoked
 * at module-eval time so the 600+ PNGs are not pulled into the main
 * renderer chunk — they're fetched the first time the user opens the game.
 *
 * The Vite `import.meta.glob` call below is evaluated at build time and
 * the resulting chunks are only fetched when the loader is called.
 */

type Loader = () => Promise<string[]>;

function makeLoader(glob: Record<string, () => Promise<unknown>>): Loader {
  return async () => {
    const entries = await Promise.all(
      Object.entries(glob).map(async ([key, load]) => {
        const mod = (await load()) as { default?: string } | string;
        return [key, typeof mod === 'string' ? mod : (mod.default ?? '')] as const;
      })
    );
    return entries
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([, url]) => url);
  };
}

// ── Player character: idle, walk, run, crouch, guard, etc. ───────────────────
const idleGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_common/common_00_idle_stand_A*.png',
  { query: '?url', import: 'default' }
);
const idleBGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_common/common_00_idle_stand_B*.png',
  { query: '?url', import: 'default' }
);
const walkGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_common/common_11_walk*.png',
  { query: '?url', import: 'default' }
);
const runGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_common/common_12_run*.png',
  { query: '?url', import: 'default' }
);
const turnStandAGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_common/common_03_turn_stand_A*.png',
  { query: '?url', import: 'default' }
);
const turnStandBGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_common/common_03_turn_stand_B*.png',
  { query: '?url', import: 'default' }
);
const idleToCrouchGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_common/common_01_idle_to_crouch*.png',
  { query: '?url', import: 'default' }
);
const crouchGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_common/common_01_idle_crouch.png',
  { query: '?url', import: 'default' }
);
const crouchToIdleGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_common/common_01_crouch_to_idle*.png',
  { query: '?url', import: 'default' }
);
const turnCrouchGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_common/common_03_turn_crouch*.png',
  { query: '?url', import: 'default' }
);
const breakGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_common/common_13_break*.png',
  { query: '?url', import: 'default' }
);
const jumpBeginGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_common/common_21_jump_begin*.png',
  { query: '?url', import: 'default' }
);
const jumpUpGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_common/common_21_jump_up*.png',
  { query: '?url', import: 'default' }
);
const jumpGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_common/common_21_jump0*.png',
  { query: '?url', import: 'default' }
);
const jumpDownGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_common/common_21_jump_down*.png',
  { query: '?url', import: 'default' }
);
const landingGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_common/common_22_landing*.png',
  { query: '?url', import: 'default' }
);
const guardStandGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_common/common_31_guard_stand*.png',
  { query: '?url', import: 'default' }
);
const guardCrouchGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_common/common_32_guard_crouch*.png',
  { query: '?url', import: 'default' }
);
const backGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_common/common_04_back*.png',
  { query: '?url', import: 'default' }
);

// ── Attack sequences ─────────────────────────────────────────────────────────
const combo1Glob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_attack/attack_01_cobination01*.png',
  { query: '?url', import: 'default' }
);
const combo2Glob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_attack/attack_02_cobination02*.png',
  { query: '?url', import: 'default' }
);
const combo3Glob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_attack/attack_03_cobination03*.png',
  { query: '?url', import: 'default' }
);
const combo4Glob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_attack/attack_04_cobination04*.png',
  { query: '?url', import: 'default' }
);
const kneeGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_attack/attack_05_knee*.png',
  { query: '?url', import: 'default' }
);
const runKickBeginGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_attack/attack_06_run_kick_begin*.png',
  { query: '?url', import: 'default' }
);
const runKickGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_attack/attack_06_run_kick_0*.png',
  { query: '?url', import: 'default' }
);
const runKickEndGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_attack/attack_06_run_kick_end*.png',
  { query: '?url', import: 'default' }
);
const crouchAttack1Glob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_attack/attack_11_crounch_attack01*.png',
  { query: '?url', import: 'default' }
);
const crouchAttack2Glob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_attack/attack_11_crounch_attack02*.png',
  { query: '?url', import: 'default' }
);
const jumpAttackGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_attack/attack_21_jump_attack*.png',
  { query: '?url', import: 'default' }
);

// ── Specials from ver04_01 ───────────────────────────────────────────────────
const shieldDashBeginGlob = import.meta.glob(
  '../../assets/Game/shaia_ver04_01/shaia/special/special_01_shield_dash_begin_*.png',
  { query: '?url', import: 'default' }
);
const shieldDashLoopGlob = import.meta.glob(
  '../../assets/Game/shaia_ver04_01/shaia/special/special_01_shield_dash_loop_*.png',
  { query: '?url', import: 'default' }
);
const shieldDashEndGlob = import.meta.glob(
  '../../assets/Game/shaia_ver04_01/shaia/special/special_01_shield_dash_end_*.png',
  { query: '?url', import: 'default' }
);
const risingBeginGlob = import.meta.glob(
  '../../assets/Game/shaia_ver04_01/shaia/special/special_02_rising_begin_*.png',
  { query: '?url', import: 'default' }
);
const risingAttackGlob = import.meta.glob(
  '../../assets/Game/shaia_ver04_01/shaia/special/special_02_rising_attack_*.png',
  { query: '?url', import: 'default' }
);
const risingEndGlob = import.meta.glob(
  '../../assets/Game/shaia_ver04_01/shaia/special/special_02_rising_end_*.png',
  { query: '?url', import: 'default' }
);
const circleSlashGlob = import.meta.glob(
  '../../assets/Game/shaia_ver04_01/shaia/special/special_03_circle_slash_*.png',
  { query: '?url', import: 'default' }
);
const enchantGlob = import.meta.glob(
  '../../assets/Game/shaia_ver04_01/shaia/special/special_06_enchant_*.png',
  { query: '?url', import: 'default' }
);
const magicBeginGlob = import.meta.glob(
  '../../assets/Game/shaia_ver04_01/shaia/special/special_07_magic_begin_*.png',
  { query: '?url', import: 'default' }
);
const magicLoopGlob = import.meta.glob(
  '../../assets/Game/shaia_ver04_01/shaia/special/special_07_magic_loop_*.png',
  { query: '?url', import: 'default' }
);
const magicEndGlob = import.meta.glob(
  '../../assets/Game/shaia_ver04_01/shaia/special/special_07_magic_end_*.png',
  { query: '?url', import: 'default' }
);
const stdMagicBeginGlob = import.meta.glob(
  '../../assets/Game/shaia_ver04_01/shaia/special/special_08_std_magic_begin_*.png',
  { query: '?url', import: 'default' }
);
const stdMagicLoopGlob = import.meta.glob(
  '../../assets/Game/shaia_ver04_01/shaia/special/special_08_std_magic_loop_*.png',
  { query: '?url', import: 'default' }
);
const jumpMagicGlob = import.meta.glob(
  '../../assets/Game/shaia_ver04_01/shaia/special/special_09_jump_magic_*.png',
  { query: '?url', import: 'default' }
);
const charmMagicBeginGlob = import.meta.glob(
  '../../assets/Game/shaia_ver04_01/shaia/special/special_10_charm_magic_begin_*.png',
  { query: '?url', import: 'default' }
);
const charmMagicLoopGlob = import.meta.glob(
  '../../assets/Game/shaia_ver04_01/shaia/special/special_10_charm_magic_loop_*.png',
  { query: '?url', import: 'default' }
);
const charmMagicEndGlob = import.meta.glob(
  '../../assets/Game/shaia_ver04_01/shaia/special/special_10_charm_magic_end_*.png',
  { query: '?url', import: 'default' }
);
const ultimateGlob = import.meta.glob(
  '../../assets/Game/shaia_ver04_01/shaia/special/special_11_Ultimate_*.png',
  { query: '?url', import: 'default' }
);

// ── Damage / hit reactions ───────────────────────────────────────────────────
const damageHeadGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_damage/damage_01_damage_head.png',
  { query: '?url', import: 'default' }
);
const damageBodyGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_damage/damage_02_damage_body.png',
  { query: '?url', import: 'default' }
);
const damageCrouchGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_damage/damage_03_damage_crouch.png',
  { query: '?url', import: 'default' }
);
const blowBeginGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_damage/damage_11_blow_begin*.png',
  { query: '?url', import: 'default' }
);
const blowAirGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_damage/damage_11_blow_air*.png',
  { query: '?url', import: 'default' }
);
const blowLandingGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_damage/damage_11_blow_landing_A*.png',
  { query: '?url', import: 'default' }
);
const blowLyingGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_damage/damage_11_blow_lying_A*.png',
  { query: '?url', import: 'default' }
);
const standupGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/shaia/sprites_damage/damage_13_standup*.png',
  { query: '?url', import: 'default' }
);

// ── Campfire (ver05_01) ──────────────────────────────────────────────────────
const campfireGlob = import.meta.glob(
  '../../assets/Game/shaia_ver05_01/shaia/misc/misc_08_fire_*.png',
  { query: '?url', import: 'default' }
);

// ── Shaia sitting at camp (ver05_01) ─────────────────────────────────────────
const campGlob = import.meta.glob(
  '../../assets/Game/shaia_ver05_01/shaia/misc/misc_08_camp_*.png',
  { query: '?url', import: 'default' }
);

// ── Skeleton enemy ───────────────────────────────────────────────────────────
const skeletonWalkGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/skeleton/common_11_walk*.png',
  { query: '?url', import: 'default' }
);
const skeletonAttackGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/skeleton/attack_01_sword*.png',
  { query: '?url', import: 'default' }
);
const skeletonDamageGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/skeleton/damage_01_damage_head*.png',
  { query: '?url', import: 'default' }
);
const skeletonDebrisGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/skeleton/debris_*.png',
  { query: '?url', import: 'default' }
);

// ── Bat enemy (Monsters Creatures Fantasy 2) ──────────────────────────────────
const batFlyGlob = import.meta.glob(
  '../../assets/Game/Monsters Creatures Fantasy 2/Bat/fly.png',
  { query: '?url', import: 'default' }
);
const batAttackGlob = import.meta.glob(
  '../../assets/Game/Monsters Creatures Fantasy 2/Bat/attack.png',
  { query: '?url', import: 'default' }
);
const batHurtGlob = import.meta.glob(
  '../../assets/Game/Monsters Creatures Fantasy 2/Bat/hurt.png',
  { query: '?url', import: 'default' }
);
const batDeathGlob = import.meta.glob(
  '../../assets/Game/Monsters Creatures Fantasy 2/Bat/death.png',
  { query: '?url', import: 'default' }
);

// ── Slime enemy (Monsters Creatures Fantasy 2) ────────────────────────────────
const slimeIdleGlob = import.meta.glob(
  '../../assets/Game/Monsters Creatures Fantasy 2/Slime/idle.png',
  { query: '?url', import: 'default' }
);
const slimeWalkGlob = import.meta.glob(
  '../../assets/Game/Monsters Creatures Fantasy 2/Slime/walk.png',
  { query: '?url', import: 'default' }
);
const slimeAttackGlob = import.meta.glob(
  '../../assets/Game/Monsters Creatures Fantasy 2/Slime/attack.png',
  { query: '?url', import: 'default' }
);
const slimeHurtGlob = import.meta.glob(
  '../../assets/Game/Monsters Creatures Fantasy 2/Slime/hurt.png',
  { query: '?url', import: 'default' }
);
const slimeDeathGlob = import.meta.glob(
  '../../assets/Game/Monsters Creatures Fantasy 2/Slime/death.png',
  { query: '?url', import: 'default' }
);

// ── VFX ──────────────────────────────────────────────────────────────────────
const hitVfxGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/vfx/vfx_hit/vfx_hit*.png',
  { query: '?url', import: 'default' }
);
const coinVfxGlob = import.meta.glob(
  '../../assets/Game/ruin_runners_shaia/sprites/vfx/vfx_coin/vfx_coin*.png',
  { query: '?url', import: 'default' }
);

// ── Forest Background ────────────────────────────────────────────────────────
const forestBgGlob = import.meta.glob(
  '../../assets/Game/Free Pixel Art Forest/PNG/Background layers/Layer_*.png',
  { query: '?url', import: 'default' }
);

// ── Item / illustration assets (small, kept inline) ─────────────────────────
import potionUrl from '../../assets/Game/ruin_runners_shaia/sprites/item/item_food/item_potion_red.png';
import chickenUrl from '../../assets/Game/ruin_runners_shaia/sprites/item/item_food/item_chicken.png';
import dungeonLeftUrl from '../../assets/Game/ruin_runners_shaia/sprites/background/sprites_dungeon/01_dungeon_left.png';
import dungeonCenterUrl from '../../assets/Game/ruin_runners_shaia/sprites/background/sprites_dungeon/02_dungeon_center.png';
import dungeonRightUrl from '../../assets/Game/ruin_runners_shaia/sprites/background/sprites_dungeon/03_dungeon_right.png';
import faceAvatarUrl from '../../assets/Game/shaia_ver06_01/face/face_01.png';
import startIllustUrl from '../../assets/Game/shaia_ver06_01/illust/Shaia_01.png';
import gameoverIllustUrl from '../../assets/Game/shaia_ver06_01/illust/Shaia_03.png';

import guiSpriteUrl from '../../assets/Game/CrimsonFantasyGUI/GUISprite.png';
import barAUrl from '../../assets/Game/20251126darkDwellers_v_1_0/20251118darkDwellersBarA.png';

/**
 * Resolve every sprite URL the game needs. Returns a single object that
 * mirrors the original eager-glob shape. The caller should `await` this
 * exactly once before the game scene is constructed.
 */
export interface GameAssets {
  idleUrls: string[];
  idleBUrls: string[];
  walkUrls: string[];
  runUrls: string[];
  turnStandAUrls: string[];
  turnStandBUrls: string[];
  idleToCrouchUrls: string[];
  crouchUrls: string[];
  crouchToIdleUrls: string[];
  turnCrouchUrls: string[];
  breakUrls: string[];
  jumpBeginUrls: string[];
  jumpUpUrls: string[];
  jumpUrls: string[];
  jumpDownUrls: string[];
  landingUrls: string[];
  guardStandUrls: string[];
  guardCrouchUrls: string[];
  backUrls: string[];

  combo1Urls: string[];
  combo2Urls: string[];
  combo3Urls: string[];
  combo4Urls: string[];
  kneeUrls: string[];
  runKickBeginUrls: string[];
  runKickUrls: string[];
  runKickEndUrls: string[];
  crouchAttack1Urls: string[];
  crouchAttack2Urls: string[];
  jumpAttackUrls: string[];

  shieldDashBeginUrls: string[];
  shieldDashLoopUrls: string[];
  shieldDashEndUrls: string[];
  risingBeginUrls: string[];
  risingAttackUrls: string[];
  risingEndUrls: string[];
  circleSlashUrls: string[];
  enchantUrls: string[];
  magicBeginUrls: string[];
  magicLoopUrls: string[];
  magicEndUrls: string[];
  stdMagicBeginUrls: string[];
  stdMagicLoopUrls: string[];
  jumpMagicUrls: string[];
  charmMagicBeginUrls: string[];
  charmMagicLoopUrls: string[];
  charmMagicEndUrls: string[];
  ultimateUrls: string[];

  damageHeadUrls: string[];
  damageBodyUrls: string[];
  damageCrouchUrls: string[];
  blowBeginUrls: string[];
  blowAirUrls: string[];
  blowLandingUrls: string[];
  blowLyingUrls: string[];
  standupUrls: string[];

  skeletonWalkUrls: string[];
  skeletonAttackUrls: string[];
  skeletonDamageUrls: string[];
  skeletonDebrisUrls: string[];

  hitVfxUrls: string[];
  coinVfxUrls: string[];
  batFlyUrls: string[];
  batAttackUrls: string[];
  batHurtUrls: string[];
  batDeathUrls: string[];
  slimeIdleUrls: string[];
  slimeWalkUrls: string[];
  slimeAttackUrls: string[];
  slimeHurtUrls: string[];
  slimeDeathUrls: string[];

  potionUrl: string;
  chickenUrl: string;
  dungeonLeftUrl: string;
  dungeonCenterUrl: string;
  dungeonRightUrl: string;
  faceAvatarUrl: string;
  startIllustUrl: string;
  gameoverIllustUrl: string;
  campfireUrls: string[];
  campUrls: string[];
  forestBgUrls: string[];
  guiSpriteUrl: string;
  healthBarUrl: string;
  manaBarUrl: string;
}

export async function loadGameAssets(): Promise<GameAssets> {
  const [
    idleUrls,
    idleBUrls,
    walkUrls,
    runUrls,
    turnStandAUrls,
    turnStandBUrls,
    idleToCrouchUrls,
    crouchUrls,
    crouchToIdleUrls,
    turnCrouchUrls,
    breakUrls,
    jumpBeginUrls,
    jumpUpUrls,
    jumpUrls,
    jumpDownUrls,
    landingUrls,
    guardStandUrls,
    guardCrouchUrls,
    backUrls,
    combo1Urls,
    combo2Urls,
    combo3Urls,
    combo4Urls,
    kneeUrls,
    runKickBeginUrls,
    runKickUrls,
    runKickEndUrls,
    crouchAttack1Urls,
    crouchAttack2Urls,
    jumpAttackUrls,
    shieldDashBeginUrls,
    shieldDashLoopUrls,
    shieldDashEndUrls,
    risingBeginUrls,
    risingAttackUrls,
    risingEndUrls,
    circleSlashUrls,
    enchantUrls,
    magicBeginUrls,
    magicLoopUrls,
    magicEndUrls,
    stdMagicBeginUrls,
    stdMagicLoopUrls,
    jumpMagicUrls,
    charmMagicBeginUrls,
    charmMagicLoopUrls,
    charmMagicEndUrls,
    ultimateUrls,
    damageHeadUrls,
    damageBodyUrls,
    damageCrouchUrls,
    blowBeginUrls,
    blowAirUrls,
    blowLandingUrls,
    blowLyingUrls,
    standupUrls,
    skeletonWalkUrls,
    skeletonAttackUrls,
    skeletonDamageUrls,
    skeletonDebrisUrls,
    hitVfxUrls,
    coinVfxUrls,
    batFlyUrls,
    batAttackUrls,
    batHurtUrls,
    batDeathUrls,
    slimeIdleUrls,
    slimeWalkUrls,
    slimeAttackUrls,
    slimeHurtUrls,
    slimeDeathUrls,
    campfireUrls,
    campUrls,
    forestBgUrls,
  ] = await Promise.all([
    makeLoader(idleGlob)(),
    makeLoader(idleBGlob)(),
    makeLoader(walkGlob)(),
    makeLoader(runGlob)(),
    makeLoader(turnStandAGlob)(),
    makeLoader(turnStandBGlob)(),
    makeLoader(idleToCrouchGlob)(),
    makeLoader(crouchGlob)(),
    makeLoader(crouchToIdleGlob)(),
    makeLoader(turnCrouchGlob)(),
    makeLoader(breakGlob)(),
    makeLoader(jumpBeginGlob)(),
    makeLoader(jumpUpGlob)(),
    makeLoader(jumpGlob)(),
    makeLoader(jumpDownGlob)(),
    makeLoader(landingGlob)(),
    makeLoader(guardStandGlob)(),
    makeLoader(guardCrouchGlob)(),
    makeLoader(backGlob)(),
    makeLoader(combo1Glob)(),
    makeLoader(combo2Glob)(),
    makeLoader(combo3Glob)(),
    makeLoader(combo4Glob)(),
    makeLoader(kneeGlob)(),
    makeLoader(runKickBeginGlob)(),
    makeLoader(runKickGlob)(),
    makeLoader(runKickEndGlob)(),
    makeLoader(crouchAttack1Glob)(),
    makeLoader(crouchAttack2Glob)(),
    makeLoader(jumpAttackGlob)(),
    makeLoader(shieldDashBeginGlob)(),
    makeLoader(shieldDashLoopGlob)(),
    makeLoader(shieldDashEndGlob)(),
    makeLoader(risingBeginGlob)(),
    makeLoader(risingAttackGlob)(),
    makeLoader(risingEndGlob)(),
    makeLoader(circleSlashGlob)(),
    makeLoader(enchantGlob)(),
    makeLoader(magicBeginGlob)(),
    makeLoader(magicLoopGlob)(),
    makeLoader(magicEndGlob)(),
    makeLoader(stdMagicBeginGlob)(),
    makeLoader(stdMagicLoopGlob)(),
    makeLoader(jumpMagicGlob)(),
    makeLoader(charmMagicBeginGlob)(),
    makeLoader(charmMagicLoopGlob)(),
    makeLoader(charmMagicEndGlob)(),
    makeLoader(ultimateGlob)(),
    makeLoader(damageHeadGlob)(),
    makeLoader(damageBodyGlob)(),
    makeLoader(damageCrouchGlob)(),
    makeLoader(blowBeginGlob)(),
    makeLoader(blowAirGlob)(),
    makeLoader(blowLandingGlob)(),
    makeLoader(blowLyingGlob)(),
    makeLoader(standupGlob)(),
    makeLoader(skeletonWalkGlob)(),
    makeLoader(skeletonAttackGlob)(),
    makeLoader(skeletonDamageGlob)(),
    makeLoader(skeletonDebrisGlob)(),
    makeLoader(hitVfxGlob)(),
    makeLoader(coinVfxGlob)(),
    makeLoader(batFlyGlob)(),
    makeLoader(batAttackGlob)(),
    makeLoader(batHurtGlob)(),
    makeLoader(batDeathGlob)(),
    makeLoader(slimeIdleGlob)(),
    makeLoader(slimeWalkGlob)(),
    makeLoader(slimeAttackGlob)(),
    makeLoader(slimeHurtGlob)(),
    makeLoader(slimeDeathGlob)(),
    makeLoader(campfireGlob)(),
    makeLoader(campGlob)(),
    makeLoader(forestBgGlob)(),
  ]);

  return {
    idleUrls,
    idleBUrls,
    walkUrls,
    runUrls,
    turnStandAUrls,
    turnStandBUrls,
    idleToCrouchUrls,
    crouchUrls,
    crouchToIdleUrls,
    turnCrouchUrls,
    breakUrls,
    jumpBeginUrls,
    jumpUpUrls,
    jumpUrls,
    jumpDownUrls,
    landingUrls,
    guardStandUrls,
    guardCrouchUrls,
    backUrls,
    combo1Urls,
    combo2Urls,
    combo3Urls,
    combo4Urls,
    kneeUrls,
    runKickBeginUrls,
    runKickUrls,
    runKickEndUrls,
    crouchAttack1Urls,
    crouchAttack2Urls,
    jumpAttackUrls,
    shieldDashBeginUrls,
    shieldDashLoopUrls,
    shieldDashEndUrls,
    risingBeginUrls,
    risingAttackUrls,
    risingEndUrls,
    circleSlashUrls,
    enchantUrls,
    magicBeginUrls,
    magicLoopUrls,
    magicEndUrls,
    stdMagicBeginUrls,
    stdMagicLoopUrls,
    jumpMagicUrls,
    charmMagicBeginUrls,
    charmMagicLoopUrls,
    charmMagicEndUrls,
    ultimateUrls,
    damageHeadUrls,
    damageBodyUrls,
    damageCrouchUrls,
    blowBeginUrls,
    blowAirUrls,
    blowLandingUrls,
    blowLyingUrls,
    standupUrls,
    skeletonWalkUrls,
    skeletonAttackUrls,
    skeletonDamageUrls,
    skeletonDebrisUrls,
    hitVfxUrls,
    coinVfxUrls,
    batFlyUrls,
    batAttackUrls,
    batHurtUrls,
    batDeathUrls,
    slimeIdleUrls,
    slimeWalkUrls,
    slimeAttackUrls,
    slimeHurtUrls,
    slimeDeathUrls,
    potionUrl,
    chickenUrl,
    dungeonLeftUrl,
    dungeonCenterUrl,
    dungeonRightUrl,
    faceAvatarUrl,
    startIllustUrl,
    gameoverIllustUrl,
    campfireUrls,
    campUrls,
    forestBgUrls,
    guiSpriteUrl,
    healthBarUrl: barAUrl,
    manaBarUrl: barAUrl,
  };
}

/** True when the absolute minimum sprite set needed to start the game is missing. */
export function hasRequiredAssets(assets: GameAssets): boolean {
  return (
    assets.idleUrls.length > 0 &&
    assets.walkUrls.length > 0 &&
    assets.combo1Urls.length > 0 &&
    assets.skeletonWalkUrls.length > 0 &&
    assets.batFlyUrls.length > 0 &&
    assets.batAttackUrls.length > 0 &&
    assets.slimeWalkUrls.length > 0 &&
    assets.slimeAttackUrls.length > 0 &&
    assets.forestBgUrls.length > 0
  );
}
