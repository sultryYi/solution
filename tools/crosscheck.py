#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""三源交叉校对：本库 vs open-iching vs ask-yi-i-ching。"""
import json
import os
import re
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MINE = os.path.join(ROOT, "data", "hexagrams.json")

OPEN = "https://raw.githubusercontent.com/john-walks-slow/open-iching/main/iching/iching.json"
ASKYI = "https://cdn.jsdelivr.net/npm/ask-yi-i-ching/data.js"

PUNCT = "，。；：、！？「」《》〈〉（）·—…“”‘’\\s\u3000"


def norm(s):
    return re.sub("[" + PUNCT + "]", "", s or "")


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8")


def main():
    mine = {h["id"]: h for h in json.load(open(MINE, encoding="utf-8"))}

    o = json.loads(get(OPEN))
    open_by_id = {x["id"]: x for x in o}

    raw = get(ASKYI)
    raw = raw.split("export default", 1)[1].strip().rstrip(";")
    ask = json.loads(raw)
    ask_list = ask["hexagrams"] if isinstance(ask, dict) and "hexagrams" in ask else ask
    ask_by_id = {}
    for x in ask_list:
        ask_by_id[int(x["number"])] = x

    diffs = []
    for i in range(1, 65):
        m = mine[i]
        g = norm(m["guaCi"])

        # open-iching
        if i in open_by_id:
            g2 = norm(open_by_id[i].get("scripture", ""))
            if g2 and g2 != g:
                diffs.append((i, "卦辞", "open-iching", m["guaCi"], open_by_id[i]["scripture"]))
        # ask-yi
        if i in ask_by_id:
            g3 = norm(ask_by_id[i].get("judgment_zh", ""))
            if g3 and g3 != g:
                diffs.append((i, "卦辞", "ask-yi", m["guaCi"], ask_by_id[i]["judgment_zh"]))

        # 爻辞
        for k, y in enumerate(m["yao"]):
            a = norm(y["ci"])
            if not a:
                continue
            if i in open_by_id:
                lines = open_by_id[i].get("lines", [])
                if k < len(lines):
                    b = norm(lines[k].get("scripture", ""))
                    if b and b != a:
                        diffs.append((i, y["pos"], "open-iching", y["ci"], lines[k]["scripture"]))
            if i in ask_by_id:
                lines = ask_by_id[i].get("lines", [])
                if k < len(lines):
                    b = norm(lines[k].get("text_zh", ""))
                    if b and b != a:
                        diffs.append((i, y["pos"], "ask-yi", y["ci"], lines[k]["text_zh"]))

    print("差异条数：", len(diffs))
    for d in diffs:
        print("\n[卦%02d %s] vs %s" % (d[0], d[1], d[2]))
        print("  本库   :", d[3])
        print("  对照   :", d[4])


if __name__ == "__main__":
    main()
