#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
构建 64 卦结构化数据。
数据源：qingshano/yijing-data (MIT)
输出：data/hexagrams.json
"""
import json
import os
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = "https://raw.githubusercontent.com/qingshano/yijing-data/main/data/hexagrams/%02d.json"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "hexagrams.json")

TRIGRAM_BIN = {
    "乾": "111", "兑": "110", "离": "101", "震": "100",
    "巽": "011", "坎": "010", "艮": "001", "坤": "000",
}

# 已核实的订正表（勘误：原始数据集个别字有误）
FIXES = [
    ("见龙再田", "见龙在田"),
]

# 乾坤六爻全变所用的「用」辞，原始数据集普遍缺失，按《周易》通行本补入
YONG = {
    1: {"pos": "用九", "ci": "见群龙无首，吉。", "xiang": "用九，天德不可为首也。"},
    2: {"pos": "用六", "ci": "利永贞。", "xiang": "用六永贞，以大终也。"},
}


def fetch(i):
    for _ in range(3):
        try:
            with urllib.request.urlopen(BASE % i, timeout=25) as r:
                return i, json.loads(r.read().decode("utf-8"))
        except Exception:
            pass
    return i, None


def split_xiang(text):
    """把 '爻辞\n象曰：小象' 拆成两段。"""
    text = text.replace("\r", "")
    m = re.split(r"\n\s*象曰[：:]", text, maxsplit=1)
    if len(m) == 2:
        return m[0].strip(), m[1].strip()
    return text.strip(), ""


def strip_name_prefix(c):
    c = c.strip()
    m = re.match(r"^[\u4e00-\u9fa5]{1,3}[：:]\s*", c)
    if m and len(m.group(0)) <= 5:
        return c[m.end():].strip()
    return c


def main():
    with ThreadPoolExecutor(max_workers=8) as ex:
        res = dict(ex.map(fetch, range(1, 65)))

    missing = [i for i in range(1, 65) if not res.get(i)]
    if missing:
        print("抓取失败：", missing)
        sys.exit(1)

    out = []
    for i in range(1, 65):
        h = res[i]
        s = json.dumps(h, ensure_ascii=False)
        for a, b in FIXES:
            s = s.replace(a, b)
        h = json.loads(s)

        gua_ci = strip_name_prefix(h["guaCi"])
        yao = []
        for y in h["yaoCi"]:
            ci, xiang = split_xiang(y["content"])
            yao.append({"pos": y["position"], "ci": ci, "xiang": xiang})
        while len(yao) < 6:
            yao.append({"pos": "", "ci": "", "xiang": ""})

        exp = TRIGRAM_BIN[h["lowerGua"]] + TRIGRAM_BIN[h["upperGua"]]
        if exp != h["guaXiang"]:
            print("警告：二进制不一致", i, h["guaXiang"], exp)

        item = {
            "id": i,
            "name": h["name"],
            "fullName": h["fullName"],
            "gong": h["gongName"],
            "bin": h["guaXiang"],
            "upper": h["upperGua"],
            "lower": h["lowerGua"],
            "guaCi": gua_ci,
            "tuan": h.get("tuanZhuan", "").strip(),
            "xiang": h.get("xiangZhuan", "").strip(),
            "yao": yao,
            "hu": h.get("huGua"),
            "cuo": h.get("cuoGua"),
            "zong": h.get("zongGua"),
        }
        if i in YONG:
            item["yong"] = YONG[i]
        out.append(item)

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)

    print("已写入", OUT, os.path.getsize(OUT), "字节")
    print("卦数：", len(out))
    # 简查
    hollow = [o["id"] for o in out if any(not y["ci"] for y in o["yao"])]
    print("空爻辞的卦：", hollow)
    print("缺彖传：", [o["id"] for o in out if not o["tuan"]])
    print("缺大象：", [o["id"] for o in out if not o["xiang"]])
    print("缺小象：", [o["id"] for o in out if any(not y["xiang"] for y in o["yao"])])


if __name__ == "__main__":
    main()
