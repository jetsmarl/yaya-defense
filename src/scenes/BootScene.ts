import Phaser from 'phaser';
import { H, W } from '../config';
import { SaveStore } from '../core/save';
import { audio } from '../audio/AudioDirector';
import { drawStorybookBg, label } from '../ui/widgets';
import { TextureFactory, addArt } from '../art/TextureFactory';
import { YAYA_KEYS } from '../art/spec';

/**
 * 启动场景：在 Boot 阶段把所有 2.5D 贴图合批进图集，零外部图片资源。
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    void audio.loadManifest();
  }

  create() {
    drawStorybookBg(this, 560);
    label(this, W / 2, H / 2 - 70, '芽芽保卫战', 68, '#3a2d1f').setFontStyle('bold');
    const tip = label(this, W / 2, H / 2 + 20, '正在准备小花和图画…', 28, '#4a6b4f');

    this.time.delayedCall(30, () => {
      const count = new TextureFactory(this).buildAll();
      const yaya = addArt(this, W / 2, H / 2 + 120, YAYA_KEYS.happy).setScale(0.6);
      this.tweens.add({ targets: yaya, y: H / 2 + 106, duration: 240, yoyo: true, repeat: -1 });
      tip.setText(`画好了 ${count} 张好看的贴图！`);
      const store = new SaveStore();
      this.time.delayedCall(220, () => this.scene.start('Home', { store }));
    });
  }
}
