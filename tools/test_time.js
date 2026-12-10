/* 改后复核：节气精度、时区无关性、真太阳时、换日、旬空、
   以及 7 爻越界与 localStorage 异常等边界。
   期望值一律用独立来源（python-ephem / 香港天文台 / 手工核算）。 */
const fs = require('fs');
const path = require('path');
const ROOT = path.dirname(__dirname);
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

const vals = {};
function makeEl(id){
  const el = {
    _id:id, innerHTML:'', textContent:'', disabled:false, dataset:{}, style:{},
    onclick:null, oninput:null, id,
    classList:{ _s:new Set(), add(c){this._s.add(c);}, remove(c){this._s.delete(c);},
      contains(c){return this._s.has(c);},
      toggle(c,v){ v===undefined ? (this._s.has(c)?this._s.delete(c):this._s.add(c)) : (v?this._s.add(c):this._s.delete(c)); } },
    querySelector(){ return makeEl('sub'); }, querySelectorAll(){ return []; },
    addEventListener(){}, appendChild(){}, remove(){}, focus(){}, select(){}, after(){},
    get parentNode(){ return makeEl('parent'); }
  };
  Object.defineProperty(el, 'value', { get(){ return vals[id]||''; }, set(v){ vals[id]=v; } });
  return el;
}
const cache = new Map();
function $(s){ if(!cache.has(s)) cache.set(s, makeEl(s)); return cache.get(s); }
global.document = { querySelector:$, querySelectorAll:()=>[], addEventListener(){},
  getElementById:i=>$(i.startsWith('#')?i:'#'+i), createElement:()=>makeEl('tmp'), body:makeEl('body') };
global.window = { innerWidth:1440, scrollTo(){}, addEventListener(){} };
global.localStorage = { _s:{}, getItem(k){ return k in this._s?this._s[k]:null; }, setItem(k,v){ this._s[k]=String(v); } };
global.crypto = require('crypto').webcrypto;

const api = new Function(scripts.join('\n') + `
  return {monthZhi, yearGZ, dayGZ, castClock, xunKong, buildCast, hex2, BY_NAME,
          state, showResult, loadRecord, saveRecord, JQ_MIN, JQ_T0, JQ_ZHI,
          equationOfTime, liChunMs, HEX};
`)();

let ok=0, fail=0;
function chk(name, cond, extra){ if(cond){ok++;} else {fail++; console.log('  FAIL '+name+(extra!==undefined?'  '+JSON.stringify(extra):''));} }

/* ---------- 1. 节气：与天文台 2026 全年 12 节核对 ---------- */
console.log('== 1. 2026 年十二「节」交节时刻 ==');
const HKO = {  // 香港天文台公布，北京时间
  '立春':'02-04 04:02','惊蛰':'03-05 21:59','清明':'04-05 02:40','立夏':'05-05 19:49',
  '芒种':'06-05 23:48','小暑':'07-07 09:57','立秋':'08-07 19:43','白露':'09-07 22:41',
  '寒露':'10-08 14:29','立冬':'11-07 17:52','大雪':'12-07 10:53','小寒':'01-05 16:23'};
const ZHI_OF = {'小寒':'丑','立春':'寅','惊蛰':'卯','清明':'辰','立夏':'巳','芒种':'午',
  '小暑':'未','立秋':'申','白露':'酉','寒露':'戌','立冬':'亥','大雪':'子'};
let maxErr = 0;
Object.entries(HKO).forEach(([nm, want]) => {
  const [md, hm] = want.split(' ');
  const [mo, dd] = md.split('-').map(Number);
  const [hh, mi] = hm.split(':').map(Number);
  const ref = new Date(Date.UTC(2026, mo-1, dd, hh-8, mi));   // 天文台值，转成 UTC
  const i = (2026-1900)*12 + Object.keys(ZHI_OF).indexOf(nm);
  const t = api.JQ_T0 + api.JQ_MIN[i]*60000;                  // 表内时刻
  const b = api.monthZhi(new Date(t - 1000));
  const a = api.monthZhi(new Date(t + 1000));
  if (b === a) { fail++; console.log('  FAIL ' + nm + ' 交节未翻转 ' + b + '→' + a); }
  else ok++;
  const err = (t - ref.getTime())/60000;
  maxErr = Math.max(maxErr, Math.abs(err));
  if (Math.abs(err) > 1) { fail++; console.log('  FAIL ' + nm + ' 表内时刻偏差 ' + err.toFixed(1) + ' 分'); }
  else ok++;
});
console.log('  与天文台最大偏差 ' + maxErr.toFixed(1) + ' 分钟');

/* ---------- 2. 节气表自身一致性：月支循环、单调 ---------- */
console.log('\n== 2. 节气表结构 ==');
chk('表长 2412', api.JQ_MIN.length === 2412, api.JQ_MIN.length);
let mono = true, cyc = true;
for (let i=1;i<api.JQ_MIN.length;i++) if (api.JQ_MIN[i] <= api.JQ_MIN[i-1]) mono = false;
for (let i=0;i<api.JQ_MIN.length;i++) if (api.JQ_ZHI[i%12] !== ['丑','寅','卯','辰','巳','午','未','申','酉','戌','亥','子'][i%12]) cyc = false;
chk('单调递增', mono);
chk('月支十二循环', cyc);

/* ---------- 3. 全区间：交节前后 1 分钟必然换月建 ---------- */
console.log('\n== 3. 1900–2100 逐节边界 ==');
let bad = 0;
for (let i=1;i<api.JQ_MIN.length;i++){
  const t = api.JQ_T0 + api.JQ_MIN[i]*60000;
  const b = api.monthZhi(new Date(t - 1000));
  const a = api.monthZhi(new Date(t + 1000));
  if (b === a) bad++;
}
chk('2411 个交节点全部翻转', bad === 0, bad);

/* ---------- 4. 立春换年 ---------- */
console.log('\n== 4. 立春换年 ==');
let badY = 0;
for (let y=1901; y<=2099; y++){
  const lc = api.liChunMs(y);
  if (api.yearGZ(new Date(lc - 1000)) === api.yearGZ(new Date(lc + 1000))) badY++;
}
chk('逐年立春都换年', badY === 0, badY);
chk('2026 立春前为乙巳', api.yearGZ(new Date(api.liChunMs(2026)-60000)) === '乙巳');
chk('2026 立春后为丙午', api.yearGZ(new Date(api.liChunMs(2026)+60000)) === '丙午');

/* ---------- 5. 时区无关性 ---------- */
console.log('\n== 5. 设备时区不影响日辰 ==');
{
  const inst = new Date(Date.UTC(2026, 11, 10, 15, 30));   // 北京 23:30
  const gz = api.dayGZ(inst);
  console.log('  TZ=' + (process.env.TZ || '系统') + '  UTC 15:30 -> ' + gz + '（23:30 属子时，应取次日己未）');
  chk('23:30 子时换日 -> 己未', gz === '己未', gz);
  const gz2 = api.dayGZ(new Date(Date.UTC(2026, 11, 10, 14, 30)));  // 北京 22:30
  chk('22:30 未到子时 -> 戊午', gz2 === '戊午', gz2);
  const gz3 = api.dayGZ(new Date(Date.UTC(2026, 11, 10, 16, 30)), {zi23:false}); // 北京 00:30
  chk('00:30 -> 己未', gz3 === '己未', gz3);
  const gz4 = api.dayGZ(new Date(Date.UTC(2026, 11, 10, 15, 30)), {zi23:false});
  chk('切回 00:00 换日时 23:30 仍是戊午', gz4 === '戊午', gz4);
}

/* ---------- 6. 均时差 ---------- */
console.log('\n== 6. 均时差 ==');
{
  /* 权威值（分钟）：2/11 约 -14.2，5/14 约 +3.7，7/26 约 -6.5，11/3 约 +16.4 */
  const cases = [['2026-02-11','-14.2'],['2026-05-14','3.7'],['2026-07-26','-6.5'],['2026-11-03','16.4']];
  cases.forEach(([d, want]) => {
    const e = api.equationOfTime(new Date(d.replace(/-/g,'/') + ' 12:00 GMT+0800'));
    const diff = Math.abs(e - parseFloat(want));
    console.log('  ' + d + '  ' + e.toFixed(1) + ' 分（参考 ' + want + '）');
    chk('均时差 ' + d + ' 误差 < 1 分', diff < 1, e.toFixed(2));
  });
}

/* ---------- 7. 真太阳时 ---------- */
console.log('\n== 7. 真太阳时 ==');
{
  const at = new Date(Date.UTC(2026, 5, 21, 4, 0));    // 北京 12:00，夏至
  const a = api.castClock(at, {solar:false});
  const b = api.castClock(at, {solar:true, lon:87.6});  // 乌鲁木齐
  console.log('  北京 12:00 -> 关闭 ' + a.hh + ':' + a.mi + '  开启(87.6°E) ' + b.hh + ':' + b.mi);
  chk('乌鲁木齐真太阳时比北京早约 2 小时', (a.hh*60+a.mi) - (b.hh*60+b.mi) > 100);
  const c = api.castClock(new Date(Date.UTC(2026, 11, 10, 15, 30)), {solar:true, lon:87.6});
  chk('真太阳时不跨 23 点时仍当日', c.d === 10, c.d);
}

/* ---------- 8. 旬空与非法输入 ---------- */
console.log('\n== 8. 旬空 / 异常输入 ==');
{
  chk('非法干支返回空而不是死循环', JSON.stringify(api.xunKong('甲丑')) === '[]', api.xunKong('甲丑'));
  chk('空串返回空', JSON.stringify(api.xunKong('')) === '[]');
  chk('七爻输入返回 null', api.hex2([{v:7},{v:7},{v:7},{v:7},{v:7},{v:7},{v:7}]) === null);
  chk('五爻输入返回 null', api.hex2([{v:7},{v:7},{v:7},{v:7},{v:7}]) === null);
  chk('非法爻值返回 null', api.hex2([{v:7},{v:7},{v:7},{v:7},{v:7},{v:5}]) === null);
}

/* ---------- 9. 月建/日辰与旬空联动 ---------- */
console.log('\n== 9. 未济（火水未济：下坎上离）× 月建子 ==');
{
  const at = new Date(Date.UTC(2026, 11, 10, 7, 20));  // 北京 15:20
  const lines = [{v:8},{v:7},{v:8},{v:7},{v:8},{v:7}];  // 010101 = 未济
  const hx = api.hex2(lines);
  chk('本卦未济', hx.primary.name === '未济', hx.primary.name);
  const c = api.buildCast(hx.primary, lines, at);
  chk('月建子', c.yue === '子', c.yue);
  chk('日辰戊午', c.dgz === '戊午', c.dgz);
  chk('旬空子丑', c.kong.join('') === '子丑', c.kong.join(''));
  const r3 = c.rows[2];
  chk('三爻纳甲戊午', r3.gan + r3.zhi === '戊午', r3.gan + r3.zhi);
  chk('三爻午火月建子：五行「克」+ 支「冲」', r3.yueWx === '克' && r3.yueZ.includes('冲'), [r3.yueWx, r3.yueZ]);
  chk('三爻判月破', r3.po === true);
  const k = c.kongInfo.find(d => d.zhi === '子');
  chk('子为月建不空', k.isYue === true && k.hit === false, k);
  const k2 = c.kongInfo.find(d => d.zhi === '丑');
  chk('丑不落于任何爻', k2.hit === false, k2);
}

/* ---------- 10. 化出之支与本爻的支关系（回头冲/合） ---------- */
console.log('\n== 10. 回头冲 / 回头合 ==');
{
  const at = new Date(Date.UTC(2026, 11, 10, 7, 20));
  /* 乾卦初爻甲子，化出为丑（老阳变阴→下卦变巽，巽初爻辛丑） */
  const lines = [{v:9},{v:7},{v:7},{v:7},{v:7},{v:7}];
  const c = api.buildCast(api.BY_NAME['乾'], lines, at);
  const b = c.rows[0].bian;
  chk('子化丑 记为六合', b && b.zr.includes('合'), b && b.zr);
  /* 三爻甲辰，化出为未（老阴变阳→下卦变震？）——只验证同支同五行时 zr 为空 */
  const lines2 = [{v:7},{v:7},{v:7},{v:7},{v:7},{v:7}];
  const c2 = api.buildCast(api.BY_NAME['乾'], lines2, at);
  chk('六爻皆静时无变爻', c2.rows.every(r => !r.bian));
}

console.log('\n结果：' + ok + ' 通过 / ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
