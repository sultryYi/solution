#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 64 卦数据与节气表内联进页面，产出单文件 index.html。"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TPL = os.path.join(ROOT, "src", "app.html")
DATA = os.path.join(ROOT, "data", "hexagrams.json")
JIEQI = os.path.join(ROOT, "data", "jieqi.txt")
OUT = os.path.join(ROOT, "index.html")
MARK = "/*__HEX_DATA__*/"
MARK_JQ = "/*__JIEQI_DATA__*/"


def main():
    tpl = open(TPL, encoding="utf-8").read()
    data = json.load(open(DATA, encoding="utf-8"))
    blob = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    blob = blob.replace("</", "<\\/")
    for m in (MARK, MARK_JQ):
        if m not in tpl:
            raise SystemExit("模板缺少占位标记 " + m)

    jq = open(JIEQI, encoding="utf-8").read().strip()
    if not jq or not all(c in "0123456789abcdefghijklmnopqrstuvwxyz" for c in jq):
        raise SystemExit("data/jieqi.txt 内容异常（应为 base36 串）")

    html = tpl.replace(MARK, blob).replace(MARK_JQ, jq)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(html)
    print("已生成", OUT, "%.1f KB" % (os.path.getsize(OUT) / 1024),
          "／节气表 %d 字符" % len(jq))


if __name__ == "__main__":
    main()
