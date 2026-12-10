#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""人工裁定：三源互异、或合并时被误删的少数条目。必须在 merge_text.py 之后运行。"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PATH = os.path.join(ROOT, "data", "hexagrams.json")

PATCH = {
    # 坎卦：通行本卦辞以「习坎」起，合并时被当作卦名前缀剥掉，恢复
    (29, "guaCi"): "习坎，有孚，维心亨，行有尚。",
    # 坎上六：「系用徽纆，寘于丛棘」—— 本库漏「系」字
    (29, "yao6"): "系用徽纆，寘于丛棘，三岁不得，凶。",
    # 姤初六：通行本作「羸豕孚蹢躅」
    (44, "yao1"): "系于金柅，贞吉；有攸往，见凶，羸豕孚蹢躅。",
    # 丰九三：通行本作「日中见沬」
    (55, "yao3"): "丰其沛，日中见沬，折其右肱，无咎。",
}


# 全局用字统一（通行本用字）
GLOBAL = [
    ("号啕", "号咷"),
    ("有他，", "有它，"),
]


def apply_global(s):
    for a, b in GLOBAL:
        s = s.replace(a, b)
    return s


def main():
    data = json.load(open(PATH, encoding="utf-8"))
    idx = {h["id"]: h for h in data}
    n = 0
    for h in data:
        for key in ("guaCi", "tuan", "xiang"):
            s = apply_global(h[key])
            if s != h[key]:
                h[key] = s
                n += 1
        for y in h["yao"]:
            for key in ("ci", "xiang"):
                s = apply_global(y[key])
                if s != y[key]:
                    y[key] = s
                    n += 1
    print("全局用字统一：%d 处" % n)
    for (gid, field), text in PATCH.items():
        h = idx[gid]
        if field == "guaCi":
            old = h["guaCi"]
            h["guaCi"] = text
        else:
            k = int(field[3:]) - 1
            old = h["yao"][k]["ci"]
            h["yao"][k]["ci"] = text
        print("卦%02d %-6s %s  →  %s" % (gid, field, old, text))

    with open(PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print("已写回", PATH)


if __name__ == "__main__":
    main()
