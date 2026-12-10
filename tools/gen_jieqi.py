#!/usr/bin/env python3
"""生成二十四「节」精确时刻表（1900-2100）。

为什么不用解析公式：页面原来用 Meeus 低精度太阳黄经（±0.01°），
换算成时间是 ±15 分钟。实测 2026 年 12 个「节」的系统偏差达 -12.6 分钟，
意味着在交节前后十几分钟内起卦会拿到错误的月建——整张旺衰表跟着错。
这里用 pyephem 的视黄经反解（与香港天文台公布值逐项吻合，误差 < 1 分钟），
把结果固化成表，运行时二分查找，既准又快。

输出 data/jieqi.txt：
  第一段 5 位 base36 = 首项绝对分钟数（自 1900-01-01T00:00+08:00 起算）
  其后每 3 位 base36 = 与前一项的差值（最大 ~23040 分 < 36^3）
  共 201 年 × 12 节 = 2412 项
"""
import ephem, math, datetime, os

Y0, Y1 = 1900, 2100
T0 = datetime.datetime(1900, 1, 1, 0, 0)      # 北京时间基准

# (名, 目标视黄经, 判据月支, 该年内的排序)
JIE = [
    ('小寒', 285, '丑', 1,  6), ('立春', 315, '寅', 2,  4),
    ('惊蛰', 345, '卯', 3,  5), ('清明',  15, '辰', 4,  5),
    ('立夏',  45, '巳', 5,  5), ('芒种',  75, '午', 6,  5),
    ('小暑', 105, '未', 7,  7), ('立秋', 135, '申', 8,  7),
    ('白露', 165, '酉', 9,  7), ('寒露', 195, '戌', 10, 8),
    ('立冬', 225, '亥', 11, 7), ('大雪', 255, '子', 12, 7),
]


def app_lon(d):
    """太阳地心视黄经（度）。含章动、光行差。"""
    s = ephem.Sun(d)
    ec = ephem.Ecliptic(ephem.Equatorial(s.ra, s.dec, epoch=d))
    return math.degrees(float(ec.lon)) % 360


def solve(year, deg, month, day):
    """反解「视黄经 = deg」的时刻。返回值是 UT 的 ephem.Date。"""
    d = ephem.Date(datetime.datetime(year, month, day, 12))
    for _ in range(60):
        diff = ((deg - app_lon(d) + 540) % 360) - 180
        if abs(diff) < 1e-9:
            break
        d = ephem.Date(d + diff * 365.2422 / 360)
    return d


def to_bjt(d):
    """ephem.Date(UT) -> 北京时间的 naive datetime"""
    return ephem.Date(d).datetime() + datetime.timedelta(hours=8)


def main():
    rows = []
    for y in range(Y0, Y1 + 1):
        for name, deg, zhi, mo, day in JIE:
            t = to_bjt(solve(y, deg, mo, day))
            mins = int(round((t - T0).total_seconds() / 60))
            rows.append((mins, y, name, zhi, t))

    rows.sort()
    # 校验：单调递增、每年 12 条、相邻间隔合理
    # 「节」之间相隔 30° 黄经 ≈ 30.4 天，实际在 29.4~31.5 天之间浮动
    for i in range(1, len(rows)):
        gap = rows[i][0] - rows[i - 1][0]
        assert gap > 0, f'非单调 @ {rows[i]}'
        assert 41000 < gap < 46000, f'间隔异常 {gap} 分 @ {rows[i][1]} {rows[i][2]}'
    assert len(rows) == (Y1 - Y0 + 1) * 12, len(rows)
    # 校验月支循环：因列表自 1900 小寒起，应为 丑寅卯辰巳午未申酉戌亥子
    seq = ['丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥', '子']
    for i, r in enumerate(rows):
        assert r[3] == seq[i % 12], f'月支序错 @ {i} {r[1]} {r[2]} {r[3]}'

    def b36(n, w):
        s = ''
        while n:
            s = '0123456789abcdefghijklmnopqrstuvwxyz'[n % 36] + s
            n //= 36
        return s.rjust(w, '0')

    parts = [b36(rows[0][0], 5)]
    for i in range(1, len(rows)):
        parts.append(b36(rows[i][0] - rows[i - 1][0], 3))
    blob = ''.join(parts)

    out = os.path.join(os.path.dirname(__file__), '..', 'data', 'jieqi.txt')
    with open(out, 'w', encoding='utf-8') as f:
        f.write(blob.strip() + '\n')

    print(f'写入 {os.path.normpath(out)}')
    print(f'  范围 {Y0}-01-01 ~ {rows[-1][4]:%Y-%m-%d}  共 {len(rows)} 个「节」')
    print(f'  表长 {len(blob)} 字符 ≈ {len(blob)/1024:.1f} KB')
    # 抽查
    for probe in ['2026-02-04', '2026-12-07']:
        hit = [r for r in rows if r[4].strftime('%Y-%m-%d') == probe]
        for r in hit:
            print(f'  抽查 {r[1]} {r[2]} {r[4]:%Y-%m-%d %H:%M:%S} -> {r[3]}月')


if __name__ == '__main__':
    main()
