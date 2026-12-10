#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""探测可用的第二数据源，用于经文交叉校对。"""
import json
import urllib.request

CANDIDATES = [
    "https://cdn.jsdelivr.net/npm/ask-yi-i-ching/data.js",
    "https://unpkg.com/ask-yi-i-ching/data.js",
    "https://cdn.jsdelivr.net/npm/ask-yi-i-ching/dist/data.js",
    "https://raw.githubusercontent.com/freizl/yijing/master/zh-CN/iching.json",
    "https://raw.githubusercontent.com/freizl/yijing/main/zh-CN/iching.json",
    "https://raw.githubusercontent.com/john-walks-slow/open-iching/main/iching/iching.json",
    "https://raw.githubusercontent.com/bollwarm/ZHOUYI/master/zhouyi.json",
    "https://raw.githubusercontent.com/qingshano/yijing-data/main/data/relations.json",
]

for u in CANDIDATES:
    try:
        req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=20) as r:
            b = r.read()
        print("OK  ", len(b), u)
        print("     head:", b[:200].decode("utf-8", "replace").replace("\n", " "))
    except Exception as e:
        print("FAIL", u, type(e).__name__, e)
