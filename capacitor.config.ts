import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.family.yayadefense',
  appName: '芽芽保卫战',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    // 全离线:与游戏天空背景色统一，宽屏手机两侧无黑边
    backgroundColor: '#7ec8f2',
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
