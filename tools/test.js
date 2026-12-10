const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

const hexStart = html.indexOf('const HEX = ');
const hexEnd = html.indexOf(';\n</script>', hexStart);
const hexSrc = html.slice(hexStart, hexEnd + 1);

const aStart = html.lastIndexOf('/*', html.indexOf('   干支 / 历法'));
const aEnd = html.lastIndexOf('/*', html.indexOf('   UI 基础'));
const coreSrc = html.slice(aStart, aEnd);

const code = hexSrc + '\n' + coreSrc + '\nreturn {GAN,ZHI,GONG,GONG_WX,NAJIA,BY_NAME,BY_BIN,HEX,gongOf,najiaOf,liuQin,dayGZ,monthZhi,yearGZ,xunKong,buildCast,hex2,zhuXi,tossCoins,tossYarrow,relation};';
const api = new Function(code)();

let ok = 0, fail = 0;
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { ok++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + g + '\n         want ' + w); }
}

console.log('\n== 历法 ==');
const d = new Date(2026, 11, 10, 14, 0);
eq('日干支 2026-12-10', api.dayGZ(d), '戊午');
eq('月建 2026-12-10', api.monthZhi(d), '子');
eq('年干支 2026-12-10', api.yearGZ(d), '丙午');
eq('旬空 戊午', api.xunKong('戊午'), ['子', '丑']);
eq('旬空 甲子', api.xunKong('甲子'), ['戌', '亥']);
eq('日干支 2026-12-11', api.dayGZ(new Date(2026, 11, 11, 10)), '己未');
eq('月建 2026-12-06（大雪前）', api.monthZhi(new Date(2026, 11, 6, 10)), '亥');
eq('月建 2026-12-08（大雪后）', api.monthZhi(new Date(2026, 11, 8, 10)), '子');
eq('月建 2027-01-05（小寒前）', api.monthZhi(new Date(2027, 0, 4, 10)), '子');
eq('日干支 1949-10-01', api.dayGZ(new Date(1949, 9, 1, 10)), '甲子');

console.log('\n== 八宫 / 世应 ==');
eq('乾 → 乾宫 世6', [api.gongOf('乾').gong, api.gongOf('乾').wx, api.gongOf('乾').shi], ['乾', '金', 6]);
eq('姤 → 乾宫 世1', api.gongOf('姤').shi, 1);
eq('晋 → 乾宫 世4(游魂)', api.gongOf('晋').shi, 4);
eq('大有 → 乾宫 世3(归魂)', api.gongOf('大有').shi, 3);
eq('比 → 坤宫 世3(归魂)', [api.gongOf('比').gong, api.gongOf('比').shi], ['坤', 3]);
eq('同人 → 离宫 世3', [api.gongOf('同人').gong, api.gongOf('同人').shi], ['离', 3]);
eq('未济 → 离宫 世3', [api.gongOf('未济').gong, api.gongOf('未济').shi], ['离', 3]);

console.log('\n== 纳甲 ==');
const qian = api.BY_NAME['乾'];
eq('乾 六爻纳甲', [1,2,3,4,5,6].map(p => { const n = api.najiaOf(qian, p); return n.gan + n.zhi; }),
   ['甲子','甲寅','甲辰','壬午','壬申','壬戌']);
const kun = api.BY_NAME['坤'];
eq('坤 六爻纳甲', [1,2,3,4,5,6].map(p => { const n = api.najiaOf(kun, p); return n.gan + n.zhi; }),
   ['乙未','乙巳','乙卯','癸丑','癸亥','癸酉']);
const zhun = api.BY_NAME['屯'];
eq('屯（下震上坎）纳甲', [1,2,3,4,5,6].map(p => { const n = api.najiaOf(zhun, p); return n.gan + n.zhi; }),
   ['庚子','庚寅','庚辰','戊申','戊戌','戊子']);

console.log('\n== 六亲 ==');
eq('乾宫金：金生水→子孙', api.liuQin('金', '水'), '子孙');
eq('乾宫金：金克木→妻财', api.liuQin('金', '木'), '妻财');
eq('乾宫金：土生金→父母', api.liuQin('金', '土'), '父母');
eq('乾宫金：火克金→官鬼', api.liuQin('金', '火'), '官鬼');
eq('乾宫金：金同金→兄弟', api.liuQin('金', '金'), '兄弟');
eq('离宫火：木生火→父母', api.liuQin('火', '木'), '父母');
eq('离宫火：火生土→子孙', api.liuQin('火', '土'), '子孙');

console.log('\n== 装卦：乾为天 · 静卦 · 戊午日 ==');
const lines = [{v:7},{v:7},{v:7},{v:7},{v:7},{v:7}];
const cast = api.buildCast(qian, lines, d);
eq('六亲自下而上', cast.rows.map(r => r.lq), ['子孙','妻财','父母','官鬼','兄弟','父母']);
eq('世应（世6 应3）', [cast.rows.filter(r=>r.isShi).map(r=>r.pos), cast.rows.filter(r=>r.isYing).map(r=>r.pos)], [[6],[3]]);
eq('六神（戊日初爻勾陈）', cast.rows.map(r=>r.liushen), ['勾陈','螣蛇','白虎','玄武','青龙','朱雀']);
eq('月建日辰', [cast.yue, cast.dgz], ['子','戊午']);
eq('旬空', cast.kong, ['子','丑']);

console.log('\n== 装卦：乾初爻动 ==');
const c2 = api.buildCast(qian, [{v:9},{v:7},{v:7},{v:7},{v:7},{v:7}], d);
const h2 = api.hex2([{v:9},{v:7},{v:7},{v:7},{v:7},{v:7}]);
eq('变卦为姤', h2.changed.name, '姤');
eq('初爻动化出', [c2.rows[0].bian.gan+c2.rows[0].bian.zhi, c2.rows[0].bian.lq], ['辛丑','父母']);
eq('变爻六亲仍以本宫金论', api.liuQin('金','土'), '父母');

console.log('\n== 朱熹七例 ==');
const q = api.BY_NAME['乾'], k = api.BY_NAME['坤'];
function rule(vals) {
  const ls = vals.map(v => ({v}));
  const h = api.hex2(ls);
  const mv = ls.map((l,i)=>i+1).filter(p => ls[p-1].v===6||ls[p-1].v===9);
  return api.zhuXi(mv, ls, h.primary, h.changed).rule;
}
eq('0 动 → 六爻皆静', rule([7,7,7,7,7,7]), '六爻皆静');
eq('1 动 → 一爻动', rule([7,9,7,7,7,7]), '一爻动');
eq('2 动 → 二爻动', rule([7,9,7,8,6,7]), '二爻动');
eq('3 动 → 三爻动', rule([9,9,9,7,7,7]), '三爻动');
eq('4 动 → 四爻动', rule([9,9,9,9,7,7]), '四爻动');
eq('5 动 → 五爻动', rule([9,9,9,9,9,7]), '五爻动');
eq('6 动 乾 → 用九', rule([9,9,9,9,9,9]), '六爻皆动 · 乾');
eq('6 动 坤 → 用六', (()=>{
  const ls=[{v:6},{v:6},{v:6},{v:6},{v:6},{v:6}];
  const h=api.hex2(ls); return api.zhuXi([1,2,3,4,5,6], ls, h.primary, h.changed).rule;
})(), '六爻皆动 · 坤');

console.log('\n== 三钱概率 / 大衍 ==');
let cnt = {6:0,7:0,8:0,9:0};
for (let i=0;i<40000;i++){ cnt[api.tossCoins().v]++; }
const pct = v => (cnt[v]/400).toFixed(1) + '%';
console.log('  三钱实测：老阴' + pct(6) + ' 少阳' + pct(7) + ' 少阴' + pct(8) + ' 老阳' + pct(9) + '  （理论 12.5/37.5/37.5/12.5）');
const mvRate = (cnt[6]+cnt[9])/40000;
eq('动爻率≈25%', Math.abs(mvRate-0.25) < 0.012, true);

console.log('\n== 大衍揲蓍 ==');
const yc = {6:0,7:0,8:0,9:0};
let yBad = 0;
for (let i=0;i<60000;i++){
  const r = api.tossYarrow();
  if (!(r.v in yc)) { yBad++; continue; }
  yc[r.v]++;
}
eq('60000 次皆得 6/7/8/9', yBad, 0);
const P = v => yc[v]/60000;
['老阴6','少阳7','少阴8','老阳9'].forEach((n,i)=>{
  console.log('  ' + n + ' ' + (P(6+i)*100).toFixed(2) + '%');
});
eq('阳爻多于阴爻（阳主动）', P(9) > P(6), true);
eq('少阳多于老阳', P(7) > P(9), true);
eq('少阴多于老阴', P(8) > P(6), true);
const mvY = P(6) + P(9);
console.log('  变爻率 ' + (mvY*100).toFixed(2) + '%（三钱法为 25%，大衍因离散取模略有出入）');
eq('变爻率落在 24%–28%', mvY > 0.24 && mvY < 0.28, true);
eq('静爻合计过半', P(7) + P(8) > 0.5, true);

console.log('\n== 伏神：64 卦六亲齐备 ==');
let miss = [];
api.HEX.forEach(h => {
  const c = api.buildCast(h, [{v:7},{v:7},{v:7},{v:7},{v:7},{v:7}], d);
  const set = new Set();
  c.rows.forEach(r => { set.add(r.lq); if (r.fu) set.add(r.fu.lq); });
  if (set.size !== 5) miss.push(h.name + ' 缺' + [...set].join(''));
});
eq('64 卦含伏神后六亲皆齐五种', miss, []);

console.log('\n== 世应：64 卦皆各一 ==');
let seBad = [];
api.HEX.forEach(h => {
  const c = api.buildCast(h, [{v:7},{v:7},{v:7},{v:7},{v:7},{v:7}], d);
  const s = c.rows.filter(r=>r.isShi).length, y = c.rows.filter(r=>r.isYing).length;
  if (s !== 1 || y !== 1) seBad.push(h.name + ' 世' + s + '应' + y);
  if (c.rows.filter(r=>r.isShi)[0] && c.rows.filter(r=>r.isYing)[0] &&
      Math.abs(c.rows.filter(r=>r.isShi)[0].pos - c.rows.filter(r=>r.isYing)[0].pos) !== 3)
    seBad.push(h.name + ' 世应不相隔三');
});
eq('64 卦世应各一且相隔三位', seBad, []);

console.log('\n结果：' + ok + ' 通过 / ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
