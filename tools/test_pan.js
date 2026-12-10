/* 排盘规则审计：八宫归属、世应、纳甲、六亲、伏神、六神、取断七例、边界与状态同步 */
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
  return {HEX, BY_NAME, BY_BIN, GONG, SHI_AT, GONG_WX, NAJIA, LIUSHEN, LS_START,
          gongOf, najiaOf, liuQin, buildCast, hex2, zhuXi, state, showResult,
          dayGZ, monthZhi, xunKong, loadRecord, ZHI, GAN};
`)();

let ok=0, fail=0; const bugs=[];
function chk(name, cond, extra){ if(cond){ok++;} else {fail++; bugs.push(name+(extra!==undefined?'  '+JSON.stringify(extra):'')); console.log('  FAIL '+name+(extra!==undefined?'  '+JSON.stringify(extra):''));} }

/* ---------- 1. 八宫归属：64 卦各归其一 ---------- */
console.log('== 1. 八宫归属 ==');
{
  const seen = new Map();
  Object.entries(api.GONG).forEach(([g, list]) => list.forEach((n,i) => {
    if (seen.has(n)) console.log('  重复: '+n+' 出现在 '+seen.get(n)+' 与 '+g);
    seen.set(n, g);
  }));
  const miss = api.HEX.map(h=>h.name).filter(n=>!seen.has(n));
  console.log('  64 卦归属覆盖: ' + (seen.size===64 ? '完整' : '仅 '+seen.size+' 个') + (miss.length?'  缺: '+miss.join(','):''));
  chk('64 卦全部归属', seen.size===64);
  chk('无重复归属', api.HEX.every(h => { let c=0; Object.values(api.GONG).forEach(l=>{ if(l.includes(h.name)) c++; }); return c===1; }));
}

/* ---------- 2. 世应：逐卦核对 ---------- */
console.log('\n== 2. 世应 ==');
{
  const SHI_WANT = [6,1,2,3,4,5,4,3];
  let bad = [];
  Object.entries(api.GONG).forEach(([g, list]) => list.forEach((n,i) => {
    const o = api.gongOf(n);
    if (o.shi !== SHI_WANT[i]) bad.push(n+' 世'+o.shi+' 应'+SHI_WANT[i]);
  }));
  chk('八宫世位表', bad.length===0, bad);
  // 世应相隔三位（环上距离 3）：世6应3、世1应4、世4应1
  let bad2 = [];
  api.HEX.forEach(h => {
    const o = api.gongOf(h.name);
    const ying = (o.shi + 2) % 6 + 1;
    const dist = Math.min(Math.abs(o.shi-ying), 6-Math.abs(o.shi-ying));
    if (dist !== 3) bad2.push(h.name+' 世'+o.shi+' 应'+ying);
  });
  chk('世应相隔三位', bad2.length===0, bad2);
}

/* ---------- 3. 纳甲：逐卦对照标准表 ---------- */
console.log('\n== 3. 纳甲 ==');
{
  /* 标准纳甲（内卦初二三 / 外卦四五六） */
  const REF = {
    乾:[['甲子','甲寅','甲辰'],['壬午','壬申','壬戌']],
    坤:[['乙未','乙巳','乙卯'],['癸丑','癸亥','癸酉']],
    震:[['庚子','庚寅','庚辰'],['庚午','庚申','庚戌']],
    巽:[['辛丑','辛亥','辛酉'],['辛未','辛巳','辛卯']],
    坎:[['戊寅','戊辰','戊午'],['戊申','戊戌','戊子']],
    离:[['己卯','己丑','己亥'],['己酉','己未','己巳']],
    艮:[['丙辰','丙午','丙申'],['丙戌','丙子','丙寅']],
    兑:[['丁巳','丁卯','丁丑'],['丁亥','丁酉','丁未']],
  };
  /* 用八个首卦验证 */
  let bad = [];
  Object.entries(REF).forEach(([tri, [inn, out]]) => {
    const h = api.BY_NAME[tri];
    if (!h) { bad.push(tri+' 缺卦'); return; }
    for (let p=1;p<=6;p++){
      const {gan,zhi} = api.najiaOf(h, p);
      const want = (p<=3?inn:out)[p<=3?p-1:p-4];
      if (gan+zhi !== want) bad.push(tri+' 第'+p+'爻 得'+gan+zhi+' 应'+want);
    }
  });
  chk('八卦首卦纳甲', bad.length===0, bad);

  /* 全部 64 卦：内外卦同一 trigram 时纳甲应一致 */
  let bad2 = [];
  api.HEX.forEach(h => {
    for (let p=1;p<=3;p++){
      const a = api.najiaOf(h, p), b = api.najiaOf({lower:h.lower, upper:h.lower}, p);
      if (a.gan+a.zhi !== b.gan+b.zhi) bad2.push(h.name+' 第'+p+'爻');
    }
  });
  chk('内卦纳甲只取决于下卦', bad2.length===0, bad2);
}

/* ---------- 4. 六亲：以卦宫五行为我的生克取象 ---------- */
console.log('\n== 4. 六亲 ==');
{
  const WANT = {'生我':'父母','我生':'子孙','我克':'妻财','克我':'官鬼','同我':'兄弟'};
  const rel = (me, it) => it===me?'同我':
    ({木:'火',火:'土',土:'金',金:'水',水:'木'}[it]===me?'生我':
    ({木:'火',火:'土',土:'金',金:'水',水:'木'}[me]===it?'我生':
    ({木:'土',土:'水',水:'火',火:'金',金:'木'}[me]===it?'我克':'克我')));
  let bad = [];
  api.HEX.forEach(h => {
    const g = api.gongOf(h.name);
    for (let p=1;p<=6;p++){
      const z = api.najiaOf(h,p).zhi;
      const wx = ({子:'水',丑:'土',寅:'木',卯:'木',辰:'土',巳:'火',午:'火',未:'土',申:'金',酉:'金',戌:'土',亥:'水'})[z];
      const want = WANT[rel(g.wx, wx)];
      const got = api.liuQin(g.wx, wx);
      if (got !== want) bad.push(h.name+' 第'+p+'爻 '+z+wx+' 得'+got+' 应'+want);
    }
  });
  chk('384 爻六亲', bad.length===0, bad.slice(0,8));
  /* 乾卦逐爻核对（经典表） */
  const qian = api.BY_NAME['乾'];
  const want6 = ['子孙','妻财','父母','官鬼','兄弟','父母'];
  const got6 = [1,2,3,4,5,6].map(p => api.liuQin('金', ({子:'水',寅:'木',辰:'土',午:'火',申:'金',戌:'土'})[api.najiaOf(qian,p).zhi]));
  chk('乾卦六亲（子孙子/妻财寅/父母辰/官鬼午/兄弟申/父母戌）', JSON.stringify(got6)===JSON.stringify(want6), got6);
}

/* ---------- 5. 伏神 ---------- */
console.log('\n== 5. 伏神 ==');
{
  const t = new Date(2026, 11, 10, 15, 20);
  const mk = bin => bin.split('').map(c => ({v: c==='1'?7:8}));
  /* 姤：下巽上乾；乾宫一世，缺妻财（木），应伏于二爻（乾卦二甲寅木） */
  const gou = api.BY_NAME['姤'];
  const c = api.buildCast(gou, mk(gou.bin), t);
  const fu = c.rows.filter(r=>r.fu);
  console.log('  姤卦伏神: ' + fu.map(r=>'第'+r.pos+'爻伏 '+r.fu.lq+' '+r.fu.gan+r.fu.zhi).join('；'));
  chk('姤卦伏神为妻财寅木在二爻', fu.length===1 && fu[0].pos===2 && fu[0].fu.lq==='妻财' && fu[0].fu.gan+fu[0].fu.zhi==='甲寅');

  /* 全 64 卦：伏神条数 = 5 - 本卦六亲种类数；且伏神六亲不重复、不与本卦重复 */
  let bad = [];
  api.HEX.forEach(h => {
    const cc = api.buildCast(h, mk(h.bin), t);
    const lqSet = new Set(cc.rows.map(r=>r.lq));
    const fu = cc.rows.filter(r=>r.fu);
    if (fu.length !== 5 - lqSet.size) bad.push(h.name+' 伏'+fu.length+' 缺'+(5-lqSet.size));
    const fuLq = fu.map(r=>r.fu.lq);
    if (new Set(fuLq).size !== fuLq.length) bad.push(h.name+' 伏神六亲重复');
    if (fuLq.some(x => lqSet.has(x))) bad.push(h.name+' 伏神与本卦六亲重叠');
  });
  chk('64 卦伏神数量与去重', bad.length===0, bad.slice(0,8));
}

/* ---------- 6. 六神 ---------- */
console.log('\n== 6. 六神 ==');
{
  const START = {甲:0,乙:0,丙:1,丁:1,戊:2,己:3,庚:4,辛:4,壬:5,癸:5};
  let bad = [];
  Object.entries(START).forEach(([g, s]) => {
    const idx = api.GAN.indexOf(g);
    // 造一个日干支为该干的日期：从 2026-01-01 起找
    for (let k=0;k<60;k++){
      const d = new Date(2026,0,1+k,12);
      const gz = api.dayGZ(d);
      if (gz[0] === g){
        const c = api.buildCast(api.BY_NAME['乾'], [{v:7},{v:7},{v:7},{v:7},{v:7},{v:7}], d);
        const seq = c.rows.map(r=>r.liushen);
        const want = [0,1,2,3,4,5].map(i => api.LIUSHEN[(s+i)%6]);
        if (JSON.stringify(seq)!==JSON.stringify(want)) bad.push(g+'日 得'+seq.join(','));
        break;
      }
    }
  });
  chk('六神按日干起、自初爻向上', bad.length===0, bad);
}

/* ---------- 7. 互错综 ---------- */
console.log('\n== 7. 互错综 ==');
{
  let bad = [];
  api.HEX.forEach(h => {
    const b = h.bin;   // 初→上
    const hu = b[1]+b[2]+b[3] + b[2]+b[3]+b[4];
    const cuo = b.split('').map(c=>c==='1'?'0':'1').join('');
    const zong = b.split('').reverse().join('');
    if (api.HEX[h.hu-1].bin !== hu) bad.push(h.name+' 互');
    if (api.HEX[h.cuo-1].bin !== cuo) bad.push(h.name+' 错');
    if (api.HEX[h.zong-1].bin !== zong) bad.push(h.name+' 综');
  });
  chk('64 卦互错综', bad.length===0, bad.slice(0,8));
}

/* ---------- 8. 取断七例：穷举 64 种动爻组合 ---------- */
console.log('\n== 8. 取断七例 ==');
{
  const pri = api.BY_NAME['未济'], chg = api.BY_NAME['夬'];
  const name = p => pri.yao[p-1].pos;
  let bad = [];
  for (let mask=0; mask<64; mask++){
    const mv = [1,2,3,4,5,6].filter(p => mask & (1<<(p-1)));
    const r = api.zhuXi(mv, [], pri, chg);
    const n = mv.length;
    if (n===0 && r.read[0].hex!=='pri') bad.push('0动');
    if (n===1 && !(r.read.length===1 && r.read[0].type==='yao' && r.read[0].p===mv[0])) bad.push('1动'+mv);
    if (n===2){
      const [a,b]=mv;
      if (!(r.read[0].p===b && r.read[0].main && r.read[1].p===a)) bad.push('2动'+mv);
    }
    if (n===3){
      const lower = mv.includes(1);
      const wantMain = lower?'pri':'chg';
      if (r.read[0].hex!==wantMain || r.read[0].type!=='guaCi') bad.push('3动'+mv);
    }
    if (n===4){
      const still=[1,2,3,4,5,6].filter(p=>!mv.includes(p));
      if (!(r.read[0].p===still[0] && r.read[1].p===still[1])) bad.push('4动'+mv);
    }
    if (n===5){
      const still=[1,2,3,4,5,6].filter(p=>!mv.includes(p))[0];
      if (!(r.read.length===1 && r.read[0].p===still)) bad.push('5动'+mv);
    }
    if (n===6 && !(r.read.length===1 && r.read[0].type==='guaCi' && r.read[0].hex==='chg')) bad.push('6动');
  }
  chk('64 种动爻组合取断', bad.length===0, bad.slice(0,8));

  const qian = api.zhuXi([1,2,3,4,5,6], [], api.BY_NAME['乾'], api.BY_NAME['坤']);
  const kun  = api.zhuXi([1,2,3,4,5,6], [], api.BY_NAME['坤'], api.BY_NAME['乾']);
  chk('乾六爻全动用九', qian.read[0].type==='yong' && qian.read[0].label.includes('用九'), qian.read[0].label);
  chk('坤六爻全动用六', kun.read[0].type==='yong' && kun.read[0].label.includes('用六'), kun.read[0].label);
  /* 乾坤卦都有 yong 字段吗 */
  chk('乾有 yong.ci', !!(api.BY_NAME['乾'].yong && api.BY_NAME['乾'].yong.ci));
  chk('坤有 yong.ci', !!(api.BY_NAME['坤'].yong && api.BY_NAME['坤'].yong.ci));
}

/* ---------- 9. hex2 / BY_BIN 完整性 ---------- */
console.log('\n== 9. 卦序与二进制 ----------');
{
  let bad = [];
  for (let m=0;m<64;m++){
    const bin = m.toString(2).padStart(6,'0');
    const lines = bin.split('').map(c=>({v: c==='1'?7:8}));
    const r = api.hex2(lines);
    if (!r || !r.primary) bad.push(bin+' 无本卦');
    else if (r.primary.bin !== bin) bad.push(bin+' 得'+r.primary.bin);
  }
  chk('64 种阴阳组合都能查到卦', bad.length===0, bad.slice(0,8));

  let bad2 = [];
  for (let m=0;m<64;m++){
    const bin = m.toString(2).padStart(6,'0');
    const lines = bin.split('').map(c=>({v: c==='1'?9:6}));
    const r = api.hex2(lines);
    const want = bin.split('').map(c=>c==='1'?'0':'1').join('');
    if (!r || !r.changed || r.changed.bin !== want) bad2.push(bin+' 变'+(r&&r.changed?r.changed.bin:'无'));
  }
  chk('六爻全动的变卦', bad2.length===0, bad2.slice(0,8));

  /* 爻数越界、爻值非法：一律返回 null，不能把 undefined 往下传 */
  chk('七爻返回 null', api.hex2([{v:7},{v:7},{v:7},{v:7},{v:7},{v:7},{v:8}]) === null);
  chk('五爻返回 null', api.hex2([{v:7},{v:7},{v:7},{v:7},{v:7}]) === null);
  chk('空数组返回 null', api.hex2([]) === null);
  chk('非数组返回 null', api.hex2(null) === null);
  chk('爻值 5 返回 null', api.hex2([{v:7},{v:7},{v:7},{v:7},{v:7},{v:5}]) === null);
}

/* ---------- 10. 边界：月建/日辰/旬空在一卦里的联动 ---------- */
console.log('\n== 10. 月建/日辰/旬空联动 ==');
{
  const seven = [{v:7},{v:7},{v:7},{v:7},{v:7},{v:7}];
  const t = new Date(2026, 11, 6, 12);           // 大雪前
  const c = api.buildCast(api.BY_NAME['乾'], seven, t);
  chk('2026-12-06 月建为亥', api.monthZhi(t) === '亥', api.monthZhi(t));
  chk('2026-12-06 旬空子丑', c.kong.join('') === '子丑', c.kong.join(''));
  const t2 = new Date(2026, 11, 8, 12);          // 大雪后
  chk('2026-12-08 月建为子', api.monthZhi(t2) === '子', api.monthZhi(t2));
  /* 月破：月建子，卦中见午即为月破 */
  const c2 = api.buildCast(api.BY_NAME['乾'], seven, new Date(2026,11,10,12));
  const po = c2.rows.filter(r=>r.po).map(r=>r.pos);
  chk('乾卦（四爻壬午）× 月建子 -> 仅四爻月破', JSON.stringify(po) === '[4]', po);
}

/* ---------- 11. 化出之支与本爻的支关系 ---------- */
console.log('\n== 11. 回头冲 / 回头合 / 伏吟 ==');
{
  const at = new Date(2026, 11, 10, 15, 20);
  const all = [{v:9},{v:9},{v:9},{v:9},{v:9},{v:9}];
  const c = api.buildCast(api.BY_NAME['乾'], all, at);
  chk('六爻全动都有变爻', c.rows.every(r => !!r.bian));
  chk('每个变爻都算了 zr 字段', c.rows.every(r => Array.isArray(r.bian.zr)));
  /* 乾（甲子/甲寅/甲辰/壬午/壬申/壬戌）-> 坤（乙未/乙巳/乙卯/癸丑/癸亥/癸酉） */
  chk('子化未 记六害', c.rows[0].bian.zr.includes('害'), c.rows[0].bian.zr);
  chk('辰化卯 记六害', c.rows[2].bian.zr.includes('害'), c.rows[2].bian.zr);
  chk('午化丑 记六害', c.rows[3].bian.zr.includes('害'), c.rows[3].bian.zr);
  chk('戌化酉 记六害', c.rows[5].bian.zr.includes('害'), c.rows[5].bian.zr);
  /* 静卦不应有变爻 */
  const s = api.buildCast(api.BY_NAME['乾'], [{v:7},{v:7},{v:7},{v:7},{v:7},{v:7}], at);
  chk('六爻皆静无变爻', s.rows.every(r => !r.bian));
}

console.log('\n结果：' + ok + ' 通过 / ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
