/**
 * 美术契约 —— 所有贴图绘制模块必须遵守,集成层按这个规格建 CanvasTexture。
 *
 * 逻辑画布 128×128,集成层会 ctx.scale(SS, SS) 后调用绘制函数,
 * 所以绘制代码只管在 0..128 的坐标里画,不用关心倍图。
 */

export const ART = 128;
/** 超采样倍数:贴图按 256×256 生成,sprite 再缩回去,平板上不发虚 */
export const SS = 2;
/** 地面线:接触阴影画在这里,角色"站"在这条线上 */
export const GROUND_Y = 112;
/** 角色主体中心 */
export const CX = 64;
export const CY = 66;

export type DrawFn = (ctx: CanvasRenderingContext2D) => void;

export const plantKey = (id: string) => `plant_${id}`;
export const zombieKey = (id: string) => `zombie_${id}`;
export const animalKey = (id: string) => `animal_${id}`;
export const iconKey = (id: string) => `icon_${id}`;

export const YAYA_KEYS = {
  idle: 'yaya_idle',
  happy: 'yaya_happy',
  think: 'yaya_think',
} as const;
export const MOWER_KEY = 'mower';
export const SHOVEL_KEY = 'shovel';

/**
 * 立体感检查清单(每个角色都要满足,否则看起来还是扁平色块):
 *  1. 主体用 volume.sphere / capsule / dome,不要直接 fillStyle 纯色
 *  2. 有接触阴影 contactShadow(x, GROUND_Y, ...)
 *  3. 眼睛用 volume.eye(白眼球+立体瞳孔+高光),不要画两个黑点
 *  4. 至少一处腮红或高光,保持幼态可爱
 *  5. 轮廓要有辨识度:同族角色靠形状区分,不能只换颜色
 */