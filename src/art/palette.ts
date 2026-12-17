/** 颜色工具:体积渲染全靠明暗混合,不用贴图。 */

export interface RGB { r: number; g: number; b: number }

export function rgb(hex: number): RGB {
  return { r: (hex >> 16) & 255, g: (hex >> 8) & 255, b: hex & 255 };
}

export function mix(a: number, b: number, t: number): number {
  const A = rgb(a), B = rgb(b);
  const c = (x: number, y: number) => Math.round(x + (y - x) * t);
  return (c(A.r, B.r) << 16) | (c(A.g, B.g) << 8) | c(A.b, B.b);
}

export const lighten = (hex: number, t: number) => mix(hex, 0xffffff, t);
export const darken = (hex: number, t: number) => mix(hex, 0x000000, t);

/** 饱和暖化 / 冷化,用于同族植物做差异化 */
export function shift(hex: number, dr: number, dg: number, db: number): number {
  const { r, g, b } = rgb(hex);
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (cl(r + dr) << 16) | (cl(g + dg) << 8) | cl(b + db);
}

export function css(hex: number, alpha = 1): string {
  const { r, g, b } = rgb(hex);
  return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`;
}

export const TAU = Math.PI * 2;

/** 主题色:高饱和但不刺眼,错误一律灰蓝不用红 */
export const PAL = {
  leaf: 0x4fae3a,
  leafDark: 0x2f7a26,
  stem: 0x5cb840,
  sun: 0xffc93c,
  gold: 0xffb020,
  cream: 0xfff6e0,
  ink: 0x2b3a2c,
  white: 0xffffff,
  ice: 0x7fd8f7,
  fire: 0xff7a3d,
  thunder: 0xffe14d,
  magic: 0xb07cf0,
  pink: 0xff8fb8,
  brown: 0xb07a45,
  stone: 0xc9b18a,
  iron: 0xa8b4bd,
  water: 0x4aa8e0,
  night: 0x6f7fd0,
};