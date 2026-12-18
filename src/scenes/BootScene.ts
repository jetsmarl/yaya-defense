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
    this.load.image('app_logo', 'icon-512.png');
    void audio.loadManifest();
  }

  create() {
    drawStorybookBg(this, 560);
    if (this.textures.exists('app_logo')) {
      this.add.image(W / 2, H / 2 - 196, 'app_logo').setDisplaySize(144, 144);
    }
    label(this, W / 2, H / 2 - 80, '芽芽保卫战', 66, '#3a2d1f').setFontStyle('bold');

    const store = new SaveStore();
    const heroName = store.data.child.nickname;
    const heroPill = this.add.graphics();
    heroPill.fillStyle(0xffb703, 1);
    heroPill.fillRoundedRect(W / 2 - 220, H / 2 - 24, 440, 52, 26);
    heroPill.lineStyle(4, 0xffffff, 1);
    heroPill.strokeRoundedRect(W / 2 - 220, H / 2 - 24, 440, 52, 26);
    label(this, W / 2, H / 2 + 2, `👑 闯关小勇士 · ${heroName}`, 26, '#5a3d00').setFontStyle('bold');

    const tip = label(this, W / 2, H / 2 + 62, '正在准备小花和图画…', 26, '#4a6b4f');

    this.time.delayedCall(30, () => {
      const count = new TextureFactory(this).buildAll();
      const yaya = addArt(this, W / 2, H / 2 + 156, YAYA_KEYS.happy).setScale(0.56);
      this.tweens.add({ targets: yaya, y: H / 2 + 142, duration: 240, yoyo: true, repeat: -1 });
      tip.setText(`画好了 ${count} 张好看的贴图！`);
      this.time.delayedCall(220, () => this.scene.start('Home', { store }));
    });
  }
}
