#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""三源投票合并经文：qingshano / open-iching / ask-yi-i-ching。
规则：三源按去标点后的字序比较，取多数；标点沿用多数方原文，优先顺序 本库 > open-iching > ask-yi。
     三源互异者记入待人工裁定清单。
"""
import json
import os
import re
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PATH = os.path.join(ROOT, "data", "hexagrams.json")
OPEN = "https://raw.githubusercontent.com/john-walks-slow/open-iching/main/iching/iching.json"
ASKYI = "https://cdn.jsdelivr.net/npm/ask-yi-i-ching/data.js"
PUNCT = "，。；：、！？「」《》〈〉（）·—…“”‘’\\s\u3000"


def norm(s):
    return re.sub("[" + PUNCT + "]", "", s or "")


def get(u):
    req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8")


def strip_prefix(c):
    c = (c or "").strip()
    m = re.match(r"^[\u4e00-\u9fa5]{1,3}[：:]\s*", c)
    return c[m.end():].strip() if m and len(m.group(0)) <= 5 else c


def vote(cands):
    """cands: [(name, text)] -> (winner_text, winning_names, all_names)"""
    ns = [(n, norm(t)) for n, t in cands if t and norm(t)]
    if not ns:
        return None, [], []
    counts = {}
    for _, x in ns:
        counts[x] = counts.get(x, 0) + 1
    best = max(counts.items(), key=lambda kv: kv[1])
    if best[1] < 2:
        return None, [], [n for n, _ in ns]
    seq = best[0]
    # 取第一个与该字序一致的原始文本（保持标点）
    for n, t in cands:
        if t and norm(t) == seq:
            return t, [x for x, s in ns if s == seq], [x for x, _ in ns]
    return None, [], [n for n, _ in ns]


def main():
    mine_list = json.load(open(PATH, encoding="utf-8"))
    mine = {h["id"]: h for h in mine_list}

    o = {x["id"]: x for x in json.loads(get(OPEN))}
    raw = get(ASKYI).split("export default", 1)[1].strip().rstrip(";")
    aj = json.loads(raw)
    alist = aj["hexagrams"] if isinstance(aj, dict) and "hexagrams" in aj else aj
    a = {int(x["number"]): x for x in alist}

    changes, ambiguous = [], []

    def handle(label, mid, mtext, otext, atext, setter):
        w, wins, names = vote([("本库", mtext), ("open", otext), ("ask", atext)])
        if w is None:
            ambiguous.append((mid, label, mtext, otext, atext))
            return
        if norm(w) != norm(mtext):
            changes.append((mid, label, mtext, w, "+".join(wins)))
            setter(w)

    for i in range(1, 65):
        h = mine[i]
        oi, ai = o.get(i, {}), a.get(i, {})

        handle("卦辞", i, h["guaCi"],
               strip_prefix(oi.get("scripture", "")),
               strip_prefix(ai.get("judgment_zh", "")),
               lambda v, h=h: h.__setitem__("guaCi", v))

        for k in range(6):
            ol = oi.get("lines", [])
            al = ai.get("lines", [])
            otext = ol[k].get("scripture", "") if k < len(ol) else ""
            atext = strip_prefix(al[k].get("text_zh", "")) if k < len(al) else ""
            mtext = h["yao"][k]["ci"]
            handle("爻%d %s" % (k + 1, h["yao"][k]["pos"]), i, mtext, otext, atext,
                   lambda v, h=h, k=k: h["yao"][k].__setitem__("ci", v))

    with open(PATH, "w", encoding="utf-8") as f:
        json.dump([mine[i] for i in range(1, 65)], f, ensure_ascii=False, indent=1)

    print("自动订正 %d 条：" % len(changes))
    for c in changes:
        print("  卦%02d %-10s %s  →  %s   [%s]" % (c[0], c[1], c[2], c[3], c[4]))
    print("\n待人工裁定 %d 条：" % len(ambiguous))
    for x in ambiguous:
        print("  卦%02d %-10s" % (x[0], x[1]))
        print("     本库:", x[2])
        print("     open:", x[3])
        print("     ask :", x[4])


if __name__ == "__main__":
    main()
