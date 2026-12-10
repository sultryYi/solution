#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 64 卦数据内联进页面，产出单文件 index.html。"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TPL = os.path.join(ROOT, "src", "app.html")
DATA = os.path.join(ROOT, "data", "hexagrams.json")
OUT = os.path.join(ROOT, "index.html")
MARK = "/*__HEX_DATA__*/"


def main():
    tpl = open(TPL, encoding="utf-8").read()
    data = json.load(open(DATA, encoding="utf-8"))
    blob = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    blob = blob.replace("</", "<\\/")
    if MARK not in tpl:
        raise SystemExit("模板缺少占位标记 " + MARK)
    html = tpl.replace(MARK, blob)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(html)
    print("已生成", OUT, "%.1f KB" % (os.path.getsize(OUT) / 1024))


if __name__ == "__main__":
    main()
