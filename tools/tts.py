#!/usr/bin/env python3
"""
构建期预生成 AI 神经网络语音 mp3（本地开发 & GitHub Actions 云打包均可使用）。

  python3 tools/tts.py            # 生成缺失的语音条目
  VOICE=zh-CN-XiaoyiNeural python3 tools/tts.py

依赖: pip install edge-tts
若 edge-tts 不可用,改用 Azure Speech(设 AZURE_SPEECH_KEY / AZURE_SPEECH_REGION)。
"""
import asyncio
import json
import os
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
ATOMS = ROOT / "src/data/generated/atoms.json"
OUT = ROOT / "public/assets/voice"
VOICE = os.environ.get("VOICE", "zh-CN-XiaoyiNeural")  # 活泼亲切女童声
RATE = os.environ.get("RATE", "-6%")  # 吐字清晰自然，适合 5–6 岁孩子
CONCURRENCY = int(os.environ.get("CONCURRENCY", "8"))


async def synth_edge(sem, atom, path):
    import edge_tts

    async with sem:
        for attempt in range(3):
            try:
                await edge_tts.Communicate(atom["text"], VOICE, rate=RATE).save(str(path))
                return True
            except Exception as exc:  # 网络抖动重试
                if attempt == 2:
                    print(f"  ✗ {atom['id']}: {exc}", file=sys.stderr)
                    return False
                await asyncio.sleep(1.5 * (attempt + 1))
    return False


def synth_azure(atom, path):
    import urllib.request

    key = os.environ["AZURE_SPEECH_KEY"]
    region = os.environ.get("AZURE_SPEECH_REGION", "eastasia")
    ssml = (
        f"<speak version='1.0' xml:lang='zh-CN'>"
        f"<voice name='{VOICE}'><prosody rate='{RATE}'>{atom['text']}</prosody></voice></speak>"
    )
    req = urllib.request.Request(
        f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1",
        data=ssml.encode("utf-8"),
        headers={
            "Ocp-Apim-Subscription-Key": key,
            "Content-Type": "application/ssml+xml",
            "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
            "User-Agent": "yaya-defense-build",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as res:
        path.write_bytes(res.read())
    return True


async def main():
    if not ATOMS.exists():
        print("先跑 pnpm gen:items", file=sys.stderr)
        return 1
    atoms = json.loads(ATOMS.read_text("utf-8"))
    OUT.mkdir(parents=True, exist_ok=True)

    todo = [
        a for a in atoms
        if not (OUT / f"{a['id']}.mp3").exists()
        and any(ch.isalnum() or "\u4e00" <= ch <= "\u9fff" for ch in a["text"])
    ]
    print(f"语音条目 {len(atoms)} 条,需生成 {len(todo)} 条,音色 {VOICE}")

    use_azure = bool(os.environ.get("AZURE_SPEECH_KEY"))
    failed = []
    if todo:
        if use_azure:
            for a in todo:
                try:
                    synth_azure(a, OUT / f"{a['id']}.mp3")
                except Exception as exc:
                    print(f"  ✗ {a['id']}: {exc}", file=sys.stderr)
                    failed.append(a["id"])
        else:
            sem = asyncio.Semaphore(CONCURRENCY)
            results = await asyncio.gather(
                *(synth_edge(sem, a, OUT / f"{a['id']}.mp3") for a in todo)
            )
            failed = [a["id"] for a, ok in zip(todo, results) if not ok]

    atoms_map = {}
    texts_map = {}
    seqs_map = {}
    for a in atoms:
        fn = f"{a['id']}.mp3"
        if not (OUT / fn).exists():
            continue
        if a["id"].startswith("ui_"):
            texts_map[a["text"]] = fn
        elif "seqKey" in a:
            seqs_map[a["seqKey"]] = fn
        else:
            atoms_map[a["id"]] = fn

    manifest = {"atoms": atoms_map, "texts": texts_map, "seqs": seqs_map}
    (OUT / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), "utf-8"
    )
    print(f"✅ manifest.json 写入原子 {len(atoms_map)} 条 + 界面语音 {len(texts_map)} 条 + 整句 {len(seqs_map)} 条")

    if failed:
        print(f"⚠️ {len(failed)} 条失败: {failed[:10]}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
