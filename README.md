# 芽芽保卫战 🌱

以「植物大战僵尸」塔防手感为蓝本的**幼升小知识游戏**,装在安卓平板上,用 GitHub 云端打包。
**本地不需要装 Android Studio / SDK / Gradle / JDK。**

- 设计方案:[docs/方案.md](docs/方案.md)
- 知识点覆盖(44 知识点 × 6 难度阶):[docs/知识点树.md](docs/知识点树.md)
- 技术架构与打包细节:[docs/技术与打包.md](docs/技术与打包.md)
- **接手 / 继续优化必读**:[docs/交接文档.md](docs/交接文档.md) —— 架构纪律、性能嫌疑点(带行号)、
  实测方法、技术债与内容 backlog

**一句话玩法:答对一道题 = 收获一把阳光。** 答题不是闸门,而是最高效的资源来源;
向日葵保底产阳光,所以孩子答不出也不会卡死。

---

## 一、先在浏览器里试玩(30 秒)

```bash
pnpm install
```

```bash
pnpm dev
```

打开 http://localhost:5173 。浏览器里用鼠标当手指:
点关卡 → 点植物卡再点草坪(或直接拖)→ 点右下角 📖 答题赚阳光。

> 开发期语音走浏览器 TTS;正式 APK 用构建期预生成的 mp3,离线可用。

跑测试与题库校验:

```bash
pnpm test && pnpm gen:items && pnpm audit:items
```

---

## 二、云端打包成 APK(一次性配置约 5 分钟)

### 1. 建仓库并推代码

在 GitHub 网页上新建一个**私有**仓库 `yaya-defense`(不要勾选任何初始化文件),然后:

```bash
cd yaya-defense && git init && git add -A && git commit -m "feat: 幼升小塔防骨架 + 云打包"
```

```bash
git branch -M main && git remote add origin https://github.com/<你的用户名>/yaya-defense.git && git push -u origin main
```

### 2. 手动触发构建

GitHub 仓库 → **Actions** → 左侧 **Android Build** → 右上 **Run workflow**。

约 7 分钟(首次)后完成。

### 3. ⚠️ 保存签名密钥(这一步别跳过)

首次构建会生成一个签名密钥,在 Artifacts 里叫 **`keystore-KEEP-THIS`**。
**下载它**,然后 base64 编码:

```bash
base64 -i yaya.keystore | pbcopy
```

到仓库 **Settings → Secrets and variables → Actions**,新建 4 个 Secret:

| 名称 | 值 |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | 上面复制的 base64 |
| `ANDROID_KEYSTORE_PASSWORD` | `yaya123456` |
| `ANDROID_KEY_ALIAS` | `yaya` |
| `ANDROID_KEY_PASSWORD` | `yaya123456` |

**为什么必须做**:安卓只允许**同签名**覆盖安装。密钥不固定的话,每次更新都要卸载重装,
**孩子的进度、星星、皮肤会全部丢失**。

### 4. 装到平板

Actions 页面下载 **`yaya-defense-apk`** → 解压得到 `.apk` →
传到平板(微信文件传输 / USB / 网盘)→ 点击安装 → 允许"未知来源"。

以后每次更新只需下载新 APK 覆盖安装,进度自动保留。

---

## 三、目录结构

```
src/core/      ★ 纯逻辑(不 import Phaser),全部可单测
  adaptive.ts    每个知识点独立的 Elo 能力评估,把正确率维持在 80%
  economy.ts     阳光 / 连击 / 星级
  srs.ts         错题间隔重复
  save.ts        存档 + 版本迁移(覆盖安装不丢进度)
src/data/      知识点树 / 植物 / 关卡 / 题目模板 / 语音原子词典
src/battle...  BattleScene:塔防战斗
src/quiz/      QuizOverlay:答题层(通过回调与战斗解耦)
src/audio/     AudioDirector:语音原子拼接 + 音效合成
tools/         题库生成 / 题库校验 / TTS 预生成 / 安卓工程补丁
```

**架构纪律:`core/` 不许 import Phaser。** 战斗和答题只通过事件总线与回调通信,
所以自适应算法、经济数值、存档结构都能用 Vitest 秒级验证,不用开游戏。

---

## 四、当前进度

已实现(全部经过单元测试 + 浏览器实测):

- ✅ **46 种植物**(6 族,18 种真实不同的特性)、**12 种僵尸**(11 种行为),全部 2.5D 立体贴图
- ✅ 透视草坪(远小近大)+ 深度排序 + 空气透视 + 视差背景
- ✅ 答题层:点选 / 拖拽 / 动物点数(点一只标一只,教一一对应)/ 战场实景题
- ✅ **战场上下文出题**:「豆芽射手先打倒 4 个僵尸又打倒 2 个」「僵尸吃掉了 2 棵还剩几棵」
  —— 点开书的瞬间用实时战况生成,数字永远和画面一致
- ✅ **19 个知识点 × 6 难度阶**,校验 3480 道题;500 汉字 + 23 声母 + 24 韵母 + 16 整体认读全覆盖
- ✅ 题目里的小动物可点数;减法题小动物会真的飞走
- ✅ 图鉴(46 植物 + 12 僵尸 + 13 动物,未解锁显示条件)、入学定级测评、家长面板
- ✅ 失败保护(戴夫护盾)、自适应引擎、错题 SRS、存档迁移
- ✅ 时长不设限(交给平板家长模式),仅保留护眼提醒
- ✅ GitHub Actions 云打包全链路

尚未实现:

- ⬜ 43 个未上线知识点(数学图形/时间/人民币、描红书写、连线排序题型等)
- ⬜ 自绘 SVG 精修贴图(现为程序化立体绘制,已可用)
- ⬜ 真机验证(帧率 / 发热 / 触控命中率 / 离线语音)

