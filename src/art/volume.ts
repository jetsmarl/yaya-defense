import { PAL, TAU, css, darken, lighten } from './palette';

/**
 * 绘本卡通体积渲染基元。
 *
 * 采用「Q 弹玩具质感 + 温润深色粗描边 + 清脆双高光」：
 * 所有几何基元保持 128×128 逻辑画布接口向后兼容，并在绘制后附加暖深色描边，
 * 让植物和僵尸在草坪与卡片上轮廓分明、生动讨喜。
 */

export type Ctx = CanvasRenderingContext2D;

function outlineColor(color: number): string {
  return css(darken(color, 0.56), 0.92);
}

function strokeShape(ctx: Ctx, color: number, width: number) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = outlineColor(color);
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}

/** 接触阴影:让物体"落在"地面上,而不是浮着 */
export function contactShadow(ctx: Ctx, x: number, y: number, rx: number, ry: number, alpha = 0.28) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
  g.addColorStop(0, `rgba(25,48,22,${alpha})`);
  g.addColorStop(0.6, `rgba(25,48,22,${alpha * 0.45})`);
  g.addColorStop(1, 'rgba(25,48,22,0)');
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  ctx.translate(-x, -y);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, rx, 0, TAU);
  ctx.fill();
  ctx.restore();
}

export interface SphereOpts {
  /** 高光强度 0..1 */
  gloss?: number;
  /** 边缘光强度 */
  rim?: number;
  /** 压扁比例:<1 变扁,>1 变高 */
  squash?: number;
  /** 底部环境遮蔽 */
  ao?: number;
  /** 绘本轮廓描边：默认开启，瞳孔等微小元素可传 false */
  outline?: boolean | number;
}

/** 球体:通透径向渐变 + 清脆果冻双高光 + 边缘反光 + 温润描边 */
export function sphere(ctx: Ctx, x: number, y: number, r: number, color: number, o: SphereOpts = {}) {
  const gloss = o.gloss ?? 0.85;
  const rim = o.rim ?? 0.45;
  const sy = o.squash ?? 1;
  const ao = o.ao ?? 0.22;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, sy);

  const g = ctx.createRadialGradient(-r * 0.34, -r * 0.4, r * 0.05, 0, 0, r * 1.15);
  g.addColorStop(0, css(lighten(color, 0.56)));
  g.addColorStop(0.45, css(lighten(color, 0.14)));
  g.addColorStop(0.82, css(color));
  g.addColorStop(1, css(darken(color, 0.26)));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.clip();

  // 边缘反光
  const rg = ctx.createRadialGradient(r * 0.48, r * 0.55, r * 0.05, r * 0.48, r * 0.55, r * 0.9);
  rg.addColorStop(0, css(lighten(color, 0.75), rim));
  rg.addColorStop(1, css(lighten(color, 0.75), 0));
  ctx.fillStyle = rg;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  // 底部柔和环境遮蔽
  const ag = ctx.createLinearGradient(0, r * 0.4, 0, r);
  ag.addColorStop(0, 'rgba(0,0,0,0)');
  ag.addColorStop(1, `rgba(25,18,12,${ao * 0.45})`);
  ctx.fillStyle = ag;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();

  // 清脆果冻双高光
  if (gloss > 0 && r >= 4) {
    ctx.fillStyle = `rgba(255,255,255,${0.72 * gloss})`;
    ctx.beginPath();
    ctx.ellipse(-r * 0.34, -r * 0.42, r * 0.32, r * 0.18, -0.55, 0, TAU);
    ctx.fill();

    ctx.fillStyle = `rgba(255,255,255,${0.62 * gloss})`;
    ctx.beginPath();
    ctx.arc(-r * 0.56, -r * 0.16, Math.max(1.2, r * 0.1), 0, TAU);
    ctx.fill();
  }

  if (o.outline !== false) {
    const lw = typeof o.outline === 'number' ? o.outline : Math.max(1.8, Math.min(3.0, r * 0.11));
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    strokeShape(ctx, color, lw);
  }
  ctx.restore();
}

/** 胶囊 / 圆柱:线性渐变 + 清脆亮带 + 温润描边 */
export function capsule(
  ctx: Ctx, x: number, y: number, w: number, h: number, color: number,
  o: { vertical?: boolean; gloss?: number; radius?: number; outline?: boolean | number } = {},
) {
  const r = o.radius ?? Math.min(w, h) / 2;
  const path = () => {
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, r);
  };
  const g = o.vertical
    ? ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2)
    : ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  g.addColorStop(0, css(lighten(color, 0.45)));
  g.addColorStop(0.38, css(lighten(color, 0.14)));
  g.addColorStop(0.78, css(color));
  g.addColorStop(1, css(darken(color, 0.25)));
  ctx.fillStyle = g;
  path();
  ctx.fill();

  ctx.save();
  path();
  ctx.clip();
  ctx.fillStyle = `rgba(255,255,255,${0.36 * (o.gloss ?? 0.75)})`;
  ctx.beginPath();
  ctx.roundRect(x - w / 2 + 2, y - h / 2 + 2, Math.max(2, w * 0.48), Math.max(2, h * 0.36), r * 0.5);
  ctx.fill();
  ctx.restore();

  if (o.outline !== false) {
    const lw = typeof o.outline === 'number' ? o.outline : 2.0;
    path();
    strokeShape(ctx, color, lw);
  }
}

/** 圆顶(菇伞 / 帽子) */
export function dome(ctx: Ctx, x: number, y: number, w: number, h: number, color: number) {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y, w / 2, h, 0, Math.PI, TAU);
  ctx.closePath();
  const g = ctx.createRadialGradient(x - w * 0.18, y - h * 0.6, w * 0.04, x, y, w * 0.62);
  g.addColorStop(0, css(lighten(color, 0.58)));
  g.addColorStop(0.55, css(color));
  g.addColorStop(1, css(darken(color, 0.28)));
  ctx.fillStyle = g;
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.48)';
  ctx.beginPath();
  ctx.ellipse(x - w * 0.18, y - h * 0.58, w * 0.15, Math.abs(h) * 0.2, -0.35, 0, TAU);
  ctx.fill();
  ctx.restore();

  strokeShape(ctx, color, 2.2);
  ctx.restore();
}

/** 叶片:贝塞尔轮廓 + 亮边高光 + 叶脉 + 温润描边 */
export function leaf(ctx: Ctx, x: number, y: number, len: number, wid: number, angle: number, color = PAL.leaf) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.45, -wid, len, 0);
  ctx.quadraticCurveTo(len * 0.45, wid, 0, 0);
  const g = ctx.createLinearGradient(0, -wid, len * 0.7, wid);
  g.addColorStop(0, css(lighten(color, 0.42)));
  g.addColorStop(0.55, css(color));
  g.addColorStop(1, css(darken(color, 0.22)));
  ctx.fillStyle = g;
  ctx.fill();
  strokeShape(ctx, color, 1.8);

  // 叶脉
  ctx.strokeStyle = css(lighten(color, 0.52), 0.75);
  ctx.lineWidth = 1.3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(len * 0.1, 0);
  ctx.lineTo(len * 0.82, 0);
  ctx.stroke();
  ctx.restore();
}

/** 花瓣环:带清晰描边与中心高光折痕 */
export function petals(
  ctx: Ctx, x: number, y: number, r: number, count: number, color: number,
  o: { len?: number; wid?: number; phase?: number } = {},
) {
  const len = o.len ?? r * 0.72;
  const wid = o.wid ?? r * 0.34;
  const phase = o.phase ?? 0;
  for (let i = 0; i < count; i++) {
    const a = phase + (i / count) * TAU;
    ctx.save();
    ctx.translate(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(0, 0, len, wid, 0, 0, TAU);
    const g = ctx.createLinearGradient(-len, -wid, len, wid);
    g.addColorStop(0, css(lighten(color, 0.52)));
    g.addColorStop(0.55, css(color));
    g.addColorStop(1, css(darken(color, 0.2)));
    ctx.fillStyle = g;
    ctx.fill();
    strokeShape(ctx, color, 1.8);

    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-len * 0.3, -wid * 0.2);
    ctx.lineTo(len * 0.4, -wid * 0.2);
    ctx.stroke();
    ctx.restore();
  }
}

/** 灵动星光大眼:白眼球描边 + 大虹膜 + 大小双白色星光 */
export function eye(
  ctx: Ctx, x: number, y: number, r: number,
  o: { look?: number; closed?: boolean; happy?: boolean; color?: number } = {},
) {
  if (o.closed || o.happy) {
    ctx.strokeStyle = css(PAL.ink, 0.92);
    ctx.lineWidth = Math.max(2.0, r * 0.34);
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (o.happy) ctx.arc(x, y + r * 0.32, r * 0.92, Math.PI * 1.15, Math.PI * 1.85);
    else ctx.arc(x, y - r * 0.2, r * 0.92, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    return;
  }
  sphere(ctx, x, y, r, PAL.white, { gloss: 0.3, rim: 0.15, ao: 0.1, outline: Math.max(1.5, r * 0.22) });
  const dx = (o.look ?? 0) * r * 0.24;
  sphere(ctx, x + dx, y + r * 0.08, r * 0.58, o.color ?? PAL.ink, { gloss: 0, rim: 0.25, ao: 0.1, outline: false });
  // 大高光
  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  ctx.beginPath();
  ctx.arc(x + dx - r * 0.2, y - r * 0.18, Math.max(1.4, r * 0.23), 0, TAU);
  ctx.fill();
  // 副星光点
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.beginPath();
  ctx.arc(x + dx + r * 0.2, y + r * 0.24, Math.max(0.9, r * 0.11), 0, TAU);
  ctx.fill();
}

export function smile(ctx: Ctx, x: number, y: number, w: number, open = false) {
  ctx.save();
  ctx.strokeStyle = css(PAL.ink, 0.92);
  ctx.lineWidth = Math.max(1.8, w * 0.16);
  ctx.lineCap = 'round';
  if (open) {
    ctx.fillStyle = css(0x8a3a4a, 0.92);
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.52, w * 0.38, 0, 0, Math.PI);
    ctx.fill();
    // 粉嫩小舌头
    ctx.fillStyle = css(0xff8da8, 0.95);
    ctx.beginPath();
    ctx.ellipse(x, y + w * 0.24, w * 0.28, w * 0.15, 0, 0, Math.PI);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(x, y - w * 0.12, w * 0.52, Math.PI * 0.14, Math.PI * 0.86);
  ctx.stroke();
  ctx.restore();
}

/** 腮红:粉嫩幼态可爱 */
export function blush(ctx: Ctx, x: number, y: number, r: number, color = PAL.pink) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, css(color, 0.65));
  g.addColorStop(1, css(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

export function star(ctx: Ctx, x: number, y: number, r: number, points: number, color: number) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * TAU - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.46;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.closePath();
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.05, x, y, r);
  g.addColorStop(0, css(lighten(color, 0.65)));
  g.addColorStop(0.6, css(color));
  g.addColorStop(1, css(darken(color, 0.24)));
  ctx.fillStyle = g;
  ctx.fill();
  strokeShape(ctx, color, 1.8);
}

export function triangle(ctx: Ctx, x: number, y: number, w: number, h: number, angle: number, color: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, -h / 2);
  ctx.lineTo(w / 2, h / 2);
  ctx.lineTo(-w / 2, h / 2);
  ctx.closePath();
  const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  g.addColorStop(0, css(lighten(color, 0.48)));
  g.addColorStop(1, css(darken(color, 0.24)));
  ctx.fillStyle = g;
  ctx.fill();
  strokeShape(ctx, color, 1.8);
  ctx.restore();
}

/** 半透明翅膀 / 泡泡 */
export function membrane(ctx: Ctx, x: number, y: number, rx: number, ry: number, angle: number, color: number, alpha = 0.55) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
  const g = ctx.createRadialGradient(-rx * 0.3, -ry * 0.3, 0, 0, 0, rx);
  g.addColorStop(0, css(lighten(color, 0.8), alpha));
  g.addColorStop(0.7, css(color, alpha * 0.75));
  g.addColorStop(1, css(darken(color, 0.2), alpha * 0.5));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = css(lighten(color, 0.6), alpha * 0.85);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

/** 条纹(蜜蜂 / 老虎纹) */
export function stripe(ctx: Ctx, x: number, y: number, w: number, h: number, color: number, alpha = 0.85) {
  ctx.fillStyle = css(color, alpha);
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, Math.min(w, h) / 2);
  ctx.fill();
}
