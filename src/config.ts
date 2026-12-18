/** 全局尺寸与手感常量。所有数值集中在这里,方便调平衡。 */

export const W = 1280;
export const H = 800;

/**
 * 2.5D 透视草坪。
 *
 * 第 0 行在最远(上),第 4 行在最近(下)。远排更小更窄,形成梯形透视 ——
 * 这是「立体」观感的骨架:配合体积贴图 + 深度排序,2D 成本换 3D 观感。
 */
export const GRID = {
  cols: 9,
  rows: 5,
  /** 基准格宽(最近一排，宽屏手机按视口自适应拉宽) */
  cw: 108,
  /** 基准格高(最近一排) */
  ch: 104,
  /** 最远一排的顶边 y */
  backY: 196,
  /** 草坪水平中心 */
  centerX: 664,
};

const DEFAULT_GRID_CW = 108;
const DEFAULT_GRID_CENTER_X = 664;

/** 根据实际可视左右安全边界自适应拉宽 9×5 草坪，20:9 手机不留居中窄边 */
export function fitGridToViewport(left: number, right: number): void {
  const usable = right - left;
  if (usable <= W + 24) {
    GRID.cw = DEFAULT_GRID_CW;
    GRID.centerX = DEFAULT_GRID_CENTER_X;
    return;
  }
  const lawnLeft = left + 196;
  const lawnRight = right - 34;
  GRID.cw = Math.min(168, Math.max(DEFAULT_GRID_CW, Math.floor((lawnRight - lawnLeft) / GRID.cols)));
  GRID.centerX = Math.round((lawnLeft + lawnRight) / 2);
}

/** 恢复默认 1280×800 草坪几何基准 */
export function resetGridLayout(): void {
  GRID.cw = DEFAULT_GRID_CW;
  GRID.centerX = DEFAULT_GRID_CENTER_X;
}

/** 远小近大 */
export const rowScale = (row: number) => 0.8 + 0.05 * row;

export const rowHeight = (row: number) => GRID.ch * rowScale(row);

export function rowTop(row: number): number {
  let y = GRID.backY;
  for (let r = 0; r < row; r++) y += rowHeight(r);
  return y;
}

export const rowCenterY = (row: number) => rowTop(row) + rowHeight(row) / 2;

export const colX = (col: number, row: number) =>
  GRID.centerX + (col - (GRID.cols - 1) / 2) * GRID.cw * rowScale(row);

export const cellCenter = (col: number, row: number) => ({
  x: colX(col, row),
  y: rowCenterY(row),
});

/** 单元格四角(梯形),画草坪砖用 */
export function cellCorners(col: number, row: number) {
  const s = rowScale(row);
  const halfTop = (GRID.cw * s) / 2;
  const sNext = rowScale(row + 1);
  const halfBottom = (GRID.cw * sNext) / 2;
  const cxTop = colX(col, row);
  // 下一行的中心会略微外扩,取相邻行的插值保持砖块对齐
  const cxBottom = GRID.centerX + (col - (GRID.cols - 1) / 2) * GRID.cw * sNext;
  const yTop = rowTop(row);
  const yBottom = yTop + rowHeight(row);
  return {
    tl: { x: cxTop - halfTop, y: yTop },
    tr: { x: cxTop + halfTop, y: yTop },
    br: { x: cxBottom + halfBottom, y: yBottom },
    bl: { x: cxBottom - halfBottom, y: yBottom },
  };
}

/** 屏幕坐标 → 格子。先按 y 定行,再按该行的缩放反解列。 */
export function cellAt(x: number, y: number): { col: number; row: number } | null {
  for (let r = 0; r < GRID.rows; r++) {
    const top = rowTop(r);
    if (y < top || y >= top + rowHeight(r)) continue;
    const s = rowScale(r);
    const raw = (x - GRID.centerX) / (GRID.cw * s) + (GRID.cols - 1) / 2;
    // `|| 0` 把 Math.round(-0.4) 产生的 -0 规范成 0
    const col = Math.round(raw) || 0;
    if (col < 0 || col >= GRID.cols) return null;
    if (Math.abs(x - colX(col, r)) > (GRID.cw * s) / 2) return null;
    return { col, row: r };
  }
  return null;
}

/** 深度排序:近排盖住远排 */
export const rowDepth = (row: number) => 100 + row * 10;

/** 贴图是 256px(128 逻辑 ×2 超采样),sprite 要缩回 0.5 */
export const TEX_SCALE = 0.5;
export const plantScale = (row: number) => TEX_SCALE * 0.8 * rowScale(row);
export const zombieScale = (row: number) => TEX_SCALE * 0.88 * rowScale(row);

export const COLORS = {
  lawnA: 0x96df5d,
  lawnB: 0x7ecf46,
  soil: 0x8b6239,
  sky: 0x7ec8f2,
  panel: 0xfff8e7,
  panelLight: 0x58c242,
  ink: 0x3a2d1f,
  cream: 0xfffaf0,
  sun: 0xffd23f,
  // 错误不用红色:灰蓝 + 柔和提示音
  wrong: 0x8fa8b8,
  right: 0xffe066,
  dim: 0x1a2836,
};

/** 中文用系统字体;正式版换成子集化的霞鹜文楷(楷体利于识字) */
export const FONT = '"PingFang SC","Noto Sans SC","Microsoft YaHei",sans-serif';
export const EMOJI_FONT = '"Apple Color Emoji","Noto Color Emoji",sans-serif';

/** 5 岁孩子的手指:最小触控目标 88px */
export const MIN_TOUCH = 88;

/** 答题时完全定格僵尸与战场，让 5–6 岁孩子从容思考不怕被偷家 */
export const QUIZ_TIME_SCALE = 0;

export const SHIELDS_PER_LEVEL = 5;

/** 每 15 分钟提醒远眺(只提醒,不打断;时长由平板家长模式管) */
export const EYE_BREAK_MS = 15 * 60 * 1000;