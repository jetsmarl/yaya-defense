import Phaser from 'phaser';
import { COLORS, H, W } from './config';
import { BootScene } from './scenes/BootScene';
import { HomeScene } from './scenes/HomeScene';
import { BattleScene } from './scenes/BattleScene';
import { ResultScene } from './scenes/ResultScene';
import { ParentScene } from './scenes/ParentScene';
import { AlbumScene } from './scenes/AlbumScene';
import { PlacementScene } from './scenes/PlacementScene';
import { audio } from './audio/AudioDirector';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'app',
  width: W,
  height: H,
  backgroundColor: COLORS.sky,
  scale: {
    mode: Phaser.Scale.EXPAND,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  render: { antialias: true, roundPixels: false },
  fps: { target: 60, forceSetTimeOut: false },
  input: { activePointers: 3 },
  scene: [BootScene, HomeScene, BattleScene, ResultScene, ParentScene, AlbumScene, PlacementScene],
});

// 开发期把实例挂到 window,方便在浏览器控制台检查战斗/答题状态
if (import.meta.env.DEV) {
  (window as unknown as { __game: Phaser.Game }).__game = game;
}

// 首次任意触摸解锁音频(浏览器/WebView 自动播放策略)
const unlock = () => {
  audio.unlock();
  window.removeEventListener('pointerdown', unlock);
};
window.addEventListener('pointerdown', unlock);

// 切后台自动静音,回来恢复
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    audio.stopVoice();
    game.sound?.pauseAll();
  } else {
    game.sound?.resumeAll();
  }
});

export default game;