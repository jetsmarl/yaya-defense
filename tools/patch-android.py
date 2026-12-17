#!/usr/bin/env python3
"""
CI 里对 `npx cap add android` 生成的原生工程打补丁。
本地永远不碰原生代码 —— 仓库永远保持轻量干净。

做六件事:
  1. 横屏锁定 + 屏幕常亮 + 手机/平板全尺寸自适应声明
  2. 全面屏沉浸式隐藏状态栏与手势导航栏 + 刘海/挖孔屏 shortEdges 延伸
  3. 移除 INTERNET 权限(真正离线;设 STRIP_INTERNET=false 可保留)
  4. minSdk 24
  5. 注入 release 签名配置(从环境变量读密钥)
"""
import os
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
ANDROID = ROOT / "android"


def patch(path: pathlib.Path, fn, required=True):
    if not path.exists():
        if required:
            print(f"✗ 找不到 {path}", file=sys.stderr)
            sys.exit(1)
        return
    before = path.read_text("utf-8")
    after = fn(before)
    if after != before:
        path.write_text(after, "utf-8")
        print(f"✓ patched {path.relative_to(ROOT)}")
    else:
        print(f"· unchanged {path.relative_to(ROOT)}")


def manifest(s: str) -> str:
    if "<supports-screens" not in s:
        s = s.replace(
            "<application",
            '<supports-screens android:smallScreens="true" android:normalScreens="true" '
            'android:largeScreens="true" android:xlargeScreens="true" android:anyDensity="true" />\n    <application',
            1,
        )
    if "android:resizeableActivity" not in s:
        s = s.replace("<application", '<application\n        android:resizeableActivity="true"', 1)
    if "android:screenOrientation" not in s:
        s = s.replace(
            "<activity",
            '<activity\n            android:screenOrientation="sensorLandscape"\n            android:keepScreenOn="true"',
            1,
        )
    if os.environ.get("STRIP_INTERNET", "true").lower() != "false":
        s = re.sub(
            r'\s*<uses-permission android:name="android\.permission\.INTERNET"\s*/>', "", s
        )
    return s


def styles_xml(s: str) -> str:
    if "xmlns:tools=" not in s:
        s = s.replace("<resources", '<resources xmlns:tools="http://schemas.android.com/tools"', 1)
    if "windowLayoutInDisplayCutoutMode" not in s and "AppTheme.NoActionBar" in s:
        s = s.replace(
            '<style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">',
            '<style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">\n'
            '        <item name="android:windowFullscreen">true</item>\n'
            '        <item name="android:windowLayoutInDisplayCutoutMode" tools:targetApi="28">shortEdges</item>',
            1,
        )
    return s


def main_activity_java(s: str) -> str:
    if "WindowInsetsControllerCompat" in s:
        return s
    imports = (
        "import android.os.Bundle;\n"
        "import androidx.core.view.WindowCompat;\n"
        "import androidx.core.view.WindowInsetsCompat;\n"
        "import androidx.core.view.WindowInsetsControllerCompat;\n"
    )
    if "import com.getcapacitor.BridgeActivity;" in s:
        s = s.replace(
            "import com.getcapacitor.BridgeActivity;",
            "import com.getcapacitor.BridgeActivity;\n" + imports,
            1,
        )
    body = """
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        hideSystemBars();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    private void hideSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (c != null) {
            c.hide(WindowInsetsCompat.Type.systemBars());
            c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        }
    }
"""
    return re.sub(r"\}\s*$", body + "}\n", s, count=1)


def variables(s: str) -> str:
    return re.sub(r"minSdkVersion\s*=\s*\d+", "minSdkVersion = 24", s)


def app_gradle(s: str) -> str:
    if "signingConfigs" in s and "yayaRelease" in s:
        return s
    block = """
// ── 由 tools/patch-android.py 注入:固定签名,保证覆盖安装不丢存档 ──
android {
    signingConfigs {
        yayaRelease {
            storeFile file(System.getenv("KEYSTORE_PATH") ?: "yaya.keystore")
            storePassword System.getenv("KEYSTORE_PASSWORD") ?: ""
            keyAlias System.getenv("KEY_ALIAS") ?: "yaya"
            keyPassword System.getenv("KEY_PASSWORD") ?: ""
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.yayaRelease
            minifyEnabled false
        }
    }
}
"""
    return s + block


def main():
    if not ANDROID.exists():
        print("✗ android/ 不存在,先跑 npx cap add android", file=sys.stderr)
        return 1
    patch(ANDROID / "app/src/main/AndroidManifest.xml", manifest)
    patch(ANDROID / "app/src/main/res/values/styles.xml", styles_xml, required=False)
    for act in (ANDROID / "app/src/main/java").rglob("MainActivity.java"):
        patch(act, main_activity_java, required=False)
    patch(ANDROID / "variables.gradle", variables, required=False)
    patch(ANDROID / "app/build.gradle", app_gradle)
    return 0


if __name__ == "__main__":
    sys.exit(main())
