/* 地支关系（冲合刑害、三合）、旬空落点、变爻之间的关系 —— 单元 + 集成测试
   1) 六冲/六合/六害/相刑 的表必须两两对称
   2) 未济化夬（2026-12-10）这一组真实卦例逐项核对
   3) 旬空研判：月建不空、落爻、落伏神、无着落 四条分支
   4) 变爻之间的关系与三合局
   5) 页面与导出文本都要出现这些内容
*/
const fs = require('fs');
const path = require('path');

const ROOT = path.dirname(__dirname);
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

/* ---------- DOM 桩 ---------- */
const cache = new Map();
const vals = {};
function makeEl(id){
  const el = {
    _id: id, innerHTML: '', textContent: '', disabled: false,
    dataset: {}, style: {}, scrollTop: 0, onclick: null, oninput: null, id,
    classList: {
      _s: new Set(),
      add(c){ this._s.add(c); }, remove(c){ this._s.delete(c); },
      contains(c){ return this._s.has(c); },
      toggle(c, v){ v === undefined ? (this._s.has(c) ? this._s.delete(c) : this._s.add(c)) : (v ? this._s.add(c) : this._s.delete(c)); }
    },
    querySelector(){ return makeEl('sub'); }, querySelectorAll(){ return []; },
    addEventListener(){}, appendChild(){}, remove(){}, focus(){}, select(){}, after(){},
    get parentNode(){ return makeEl('parent'); }
  };
  Object.defineProperty(el, 'value', {
    get(){ return vals[id] || ''; }, set(v){ vals[id] = v; }
  });
  return el;
}
function $(s){ if (!cache.has(s)) cache.set(s, makeEl(s)); return cache.get(s); }

global.document = {
  querySelector: $, querySelectorAll: () => [], addEventListener(){},
  getElementById: i => $(i.startsWith('#') ? i : '#' + i),
  createElement: () => makeEl('tmp'), body: makeEl('body')
};
global.window = { innerWidth: 1440, scrollTo(){}, addEventListener(){} };
global.localStorage = {
  _s: {},
  getItem(k){ return k in this._s ? this._s[k] : null; },
  setItem(k, v){ this._s[k] = String(v); }
};
global.crypto = require('crypto').webcrypto;

const api = new Function(scripts.join('\n') + `
  return {showResult, state, HEX, copyAllText, buildCast, BY_NAME,
          zhiRels, ZHI_CHONG, ZHI_HE6, ZHI_HAI, ZHI_SANHE, XING_SELF,
          kongText, relWords, wxDir, ZHI, ZHI_WX, YAO_CN, dayGZ, monthZhi, xunKong,
          xingName};
`)();

/* ---------- 断言 ---------- */
let ok = 0, fail = 0;
function chk(name, cond, extra){
  if (cond){ ok++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? '\n         ' + JSON.stringify(extra) : '')); }
}
function eq(name, got, want){ chk(name, JSON.stringify(got) === JSON.stringify(want), { got, want }); }

const DAY = new Date(2026, 11, 10, 15, 20);   // 丙午年 庚子月 戊午日，旬空子丑

/* ---------- 1. 六冲 ---------- */
console.log('\n== 六冲 ==');
const CHONG_PAIRS = ['子午','卯酉','寅申','巳亥','辰戌','丑未'];
let chongBad = [];
CHONG_PAIRS.forEach(p => {
  const [a, b] = p.split('');
  if (api.ZHI_CHONG[a] !== b || api.ZHI_CHONG[b] !== a) chongBad.push(p);
  if (!api.zhiRels(a, b).includes('冲') || !api.zhiRels(b, a).includes('冲')) chongBad.push(p + ' rel');
});
eq('六对相冲两两对称', chongBad, []);

/* 非冲之对应无「冲」：逐对穷举 144 组 */
let falseChong = [];
api.ZHI.forEach(a => api.ZHI.forEach(b => {
  const isPair = api.ZHI_CHONG[a] === b;
  const got = api.zhiRels(a, b).includes('冲');
  if (isPair !== got && a !== b) falseChong.push(a + b);
  if (a === b && got) falseChong.push(a + a + '自冲');
}));
eq('无假冲、无自冲', falseChong, []);

/* ---------- 2. 六合 ---------- */
console.log('\n== 六合 ==');
const HE_PAIRS = ['子丑','寅亥','卯戌','辰酉','巳申','午未'];
let heBad = [];
HE_PAIRS.forEach(p => {
  const [a, b] = p.split('');
  if (api.ZHI_HE6[a] !== b || api.ZHI_HE6[b] !== a) heBad.push(p);
  if (!api.zhiRels(a, b).includes('合') || !api.zhiRels(b, a).includes('合')) heBad.push(p + ' rel');
});
eq('六对相合两两对称', heBad, []);

/* ---------- 3. 六害 ---------- */
console.log('\n== 六害 ==');
const HAI_PAIRS = ['子未','丑午','寅巳','卯辰','申亥','酉戌'];
let haiBad = [];
HAI_PAIRS.forEach(p => {
  const [a, b] = p.split('');
  if (api.ZHI_HAI[a] !== b || api.ZHI_HAI[b] !== a) haiBad.push(p);
  if (!api.zhiRels(a, b).includes('害') || !api.zhiRels(b, a).includes('害')) haiBad.push(p + ' rel');
});
eq('六对相害两两对称', haiBad, []);

/* ---------- 4. 相刑 ---------- */
console.log('\n== 相刑 ==');
eq('寅巳刑', api.zhiRels('寅','巳').includes('刑'), true);
eq('巳申刑', api.zhiRels('巳','申').includes('刑'), true);
eq('寅申刑', api.zhiRels('寅','申').includes('刑'), true);
eq('丑戌刑', api.zhiRels('丑','戌').includes('刑'), true);
eq('戌未刑', api.zhiRels('戌','未').includes('刑'), true);
eq('丑未刑', api.zhiRels('丑','未').includes('刑'), true);
eq('子卯刑', api.zhiRels('子','卯').includes('刑'), true);
eq('子午不刑', api.zhiRels('子','午').includes('刑'), false);
eq('辰辰自刑（爻与爻）', api.zhiRels('辰','辰', true), ['自刑']);
eq('午午自刑（爻与爻）', api.zhiRels('午','午', true), ['自刑']);
eq('子子不自刑', api.zhiRels('子','子', true), []);
eq('辰辰不算刑（爻与月建同支只是值月）', api.zhiRels('辰','辰', false), []);

console.log('\n== 巳申：合与刑并存 ==');
const sj = api.zhiRels('巳','申');
chk('巳申同时含合与刑', sj.includes('合') && sj.includes('刑'), sj);
/* 三刑要三支齐全才叫三刑。只有巳申两支时写「巳申相刑」，否则读卦的人
   会以为寅也在卦中，拿日辰去补第三支凑局。 */
chk('只有巳申两支时写「六合 · 巳申相刑」', api.relWords(sj, '巳', '申') === '六合 · 巳申相刑', api.relWords(sj, '巳', '申'));
chk('巳申寅三支齐全才写三刑', api.relWords(sj, '巳', '申', ['巳','申','寅']) === '六合 · 寅巳申三刑',
  api.relWords(sj, '巳', '申', ['巳','申','寅']));
chk('丑戌两支不足三刑', api.relWords(['刑'], '丑', '戌', ['丑','戌']) === '丑戌相刑',
  api.relWords(['刑'], '丑', '戌', ['丑','戌']));
chk('丑戌未三支齐全写三刑', api.relWords(['刑'], '丑', '戌', ['丑','戌','未']) === '丑戌未三刑',
  api.relWords(['刑'], '丑', '戌', ['丑','戌','未']));
chk('五行是火克金', api.wxDir('火','金') === '火克金', api.wxDir('火','金'));
chk('五行是金克木', api.wxDir('金','木') === '金克木', api.wxDir('金','木'));
chk('五行相生方向对', api.wxDir('土','金') === '土生金', api.wxDir('土','金'));

/* ---------- 5. 真实卦例：未济化夬 ---------- */
console.log('\n== 未济化夬（丙午年 庚子月 戊午日，旬空子丑）==');
eq('日辰为戊午', api.dayGZ(DAY), '戊午');
eq('月建为子', api.monthZhi(DAY), '子');
eq('旬空为子丑', api.xunKong('戊午'), ['子','丑']);

const wz = api.BY_NAME['未济'];
const lines = wz.bin.split('').map((b, k) => ({ v: (k === 0 || k === 4) ? 6 : (b === '1' ? 7 : 8) }));
const cast = api.buildCast(wz, lines, DAY);

eq('初爻 戊寅', cast.rows[0].gan + cast.rows[0].zhi, '戊寅');
eq('三爻 戊午', cast.rows[2].gan + cast.rows[2].zhi, '戊午');
eq('五爻 己未', cast.rows[4].gan + cast.rows[4].zhi, '己未');
eq('初爻化 丁巳', cast.rows[0].bian.gan + cast.rows[0].bian.zhi, '丁巳');
eq('五爻化 壬申', cast.rows[4].bian.gan + cast.rows[4].bian.zhi, '壬申');

/* 第 3 爻：午火对月建子水 —— 既要「克」，又要「冲」，还要标月破 */
const r3 = cast.rows[2];
eq('三爻五行关系为克', r3.yueWx, '克');
eq('三爻月建支关系为冲', r3.yueZ, ['冲']);
chk('三爻标月破', r3.po === true);
chk('导出写法为「克·冲（月破）」',
  (r3.yueWx + '·' + r3.yueZ.join('·') + '（月破）') === '克·冲（月破）',
  r3.yueWx + '·' + r3.yueZ.join('·'));

/* 其它爻不得误标月破 */
const otherPo = cast.rows.filter((r, i) => i !== 2 && r.po).map(r => r.pos);
eq('只有第3爻是月破', otherPo, []);

/* 旬空研判 */
console.log('\n== 旬空研判 ==');
const kz = cast.kongInfo.find(d => d.zhi === '子');
const kc = cast.kongInfo.find(d => d.zhi === '丑');
chk('子被判为月建', kz.isYue === true);
chk('子的判语为「当令不空」', /当令不空/.test(api.kongText(kz, false)), api.kongText(kz, false));
chk('子不算落到卦上', kz.hit === false, kz);
chk('丑不见于六爻', kc.inRows.length === 0, kc.inRows);
chk('丑不见于伏神', kc.inFu.length === 0, kc.inFu);
chk('丑不见于变爻', kc.inBian.length === 0, kc.inBian);
chk('丑判为无着落', kc.hit === false);
chk('丑的判语明说不起作用', /不起作用/.test(api.kongText(kc, false)), api.kongText(kc, false));

/* 变爻之间 */
console.log('\n== 变爻之间 ==');
eq('只有一对', cast.bianRels.length, 1);
const pr = cast.bianRels[0];
eq('是初爻与五爻', [pr.a, pr.b], [1, 5]);
eq('支为巳申', pr.az + pr.bz, '巳申');
chk('同时含合与刑', pr.rels.includes('合') && pr.rels.includes('刑'), pr.rels);
chk('五行是火克金', pr.wx === '火克金', pr.wx);
chk('没有凑成三合局', cast.heJu.length === 0, cast.heJu);

/* ---------- 6. 旬空另三条分支 ---------- */
console.log('\n== 旬空落点其它分支 ==');
/* 落爻：找一卦，其爻支含旬空之支 */
let hitCase = null;
api.HEX.forEach(h => {
  if (hitCase) return;
  const l = h.bin.split('').map(b => ({ v: b === '1' ? 7 : 8 }));
  const c = api.buildCast(h, l, DAY);
  const d = c.kongInfo.find(x => x.hit && !x.isYue);
  if (d) hitCase = { h, c, d };
});
chk('存在「旬空之支落在卦上」的例子', !!hitCase);
if (hitCase){
  chk('落爻的判语给出爻位', /落于第\d+爻/.test(api.kongText(hitCase.d, false)), api.kongText(hitCase.d, false));
  chk('落爻的判语提到旺衰决定真假', /休囚逢空为真落空/.test(api.kongText(hitCase.d, false)));
}

/* 伏神分支：坤宫土、旬空之支落在伏神 */
let fuCase = null;
api.HEX.forEach(h => {
  if (fuCase) return;
  const l = h.bin.split('').map(b => ({ v: b === '1' ? 7 : 8 }));
  const c = api.buildCast(h, l, DAY);
  const d = c.kongInfo.find(x => x.inFu.length && !x.inRows.length);
  if (d) fuCase = { h, d };
});
if (fuCase) chk('伏神分支判语提到伏神', /伏神/.test(api.kongText(fuCase.d, false)), api.kongText(fuCase.d, false));
else console.log('  （本日无「只落伏神」的例子，跳过）');

/* ---------- 7. 三合局 ---------- */
console.log('\n== 三合局 ==');
let heFound = null;
api.HEX.forEach(h => {
  if (heFound) return;
  const bin = h.bin.split('');
  for (let a = 0; a < 4 && !heFound; a++)
    for (let b = a + 1; b < 5 && !heFound; b++)
      for (let c = b + 1; c < 6 && !heFound; c++){
        const l = bin.map((x, k) => ({
          v: (k === a || k === b || k === c) ? (x === '1' ? 9 : 6) : (x === '1' ? 7 : 8)
        }));
        const cc = api.buildCast(h, l, DAY);
        if (cc.heJu.length) heFound = { h, cc };
      }
});
chk('64 卦三爻全动的组合中存在三合局', !!heFound, heFound && heFound.h.fullName);
if (heFound){
  const j = heFound.cc.heJu[0];
  chk('三合局的三个支来自同一组', api.ZHI_SANHE.some(g => g.slice(0,3).join('') === j.zhi.join('')), j.zhi);
  chk('三合局带五行', ['水','木','火','金'].includes(j.wx), j.wx);
  console.log('    ' + heFound.h.fullName + ' 三爻动 → ' + j.zhi.join('') + ' 合' + j.wx + '局');
}

/* ---------- 8. 页面与导出都要出现 ---------- */
console.log('\n== 页面 / 导出 ==');
api.state.question = '测试：这件事该不该推进？';
api.state.baseline = '';
api.state.method = 'coin';
api.state.day = DAY;
api.state.ts = DAY.getTime();
api.state.lines = lines;
api.state.slotsFilled = 6;
api.showResult();
const body = $('#result-body').innerHTML;
chk('页面出现旬空研判', body.includes('旬空研判'));
chk('页面出现变爻之间的关系', body.includes('变爻之间的关系'));
chk('页面标出月破', body.includes('冲·月破'));
chk('页面明说空亡无着落', body.includes('不起作用'));

const txt = api.copyAllText();
chk('导出含事实速查', txt.includes('**事实速查**'));
const kongLine = (txt.match(/\*\*旬空\*\*：[^\n]*/) || [''])[0];
chk('速查里有旬空落点判定', /\*\*旬空\*\*：/.test(txt) && /落于第|当令不空|不见于六爻|当日不空/.test(kongLine), kongLine);
chk('导出含变爻之间的关系', txt.includes('**变爻之间的关系**'));
chk('导出含月破写法', txt.includes('克·冲（月破）'));
chk('导出含巳申合刑', txt.includes('六合 · 巳申相刑'));
chk('导出含「合与刑可以并存」的提示', txt.includes('合与刑可以并存'));
chk('导出不再出现 undefined', !/undefined|NaN/.test(txt));

/* ---------- 11. 卦内六爻两两之间的关系 ---------- */
console.log('\n== 11. 爻与爻之间的关系 ==');
{
  const at = new Date(Date.UTC(2026, 11, 11, 1, 11));   // 北京 2026-12-11 09:11
  /* 雷风恒，静卦。世三应六，酉戌相害；另有丑午害、亥申害、丑戌刑。 */
  const heng = api.buildCast(api.BY_NAME['恒'], [{v:8},{v:7},{v:7},{v:7},{v:8},{v:8}], at);
  const sig = heng.yaoRels.map(p => p.a + p.az + p.b + p.bz + p.rels.join(''));
  chk('恒卦四对关系', JSON.stringify(sig) === JSON.stringify([
    '1丑4午害', '1丑6戌刑', '2亥5申害', '3酉6戌害']), sig);
  const sy = heng.yaoRels.filter(p => p.isSY);
  chk('恒卦世应一对被标出', sy.length === 1 && sy[0].a === 3 && sy[0].b === 6, sy.map(p=>p.a+'-'+p.b));
  chk('恒卦世应为六害', sy[0] && sy[0].rels.includes('害'), sy[0] && sy[0].rels);
  chk('卦中无未，丑戌只写相刑不写三刑',
    api.relWords(sy.length ? ['刑'] : ['刑'], '丑', '戌', heng.rows.map(r=>r.zhi)) === '丑戌相刑',
    api.relWords(['刑'], '丑', '戌', heng.rows.map(r=>r.zhi)));

  /* 乾：子午、寅申、辰戌三对六冲，世六应三 -> 世应相冲 */
  const qian = api.buildCast(api.BY_NAME['乾'], [{v:7},{v:7},{v:7},{v:7},{v:7},{v:7}], at);
  const qsig = qian.yaoRels.map(p => p.az + p.bz + '/' + p.rels.join('')).sort();
  /* 寅申既是六冲，又同属寅巳申三刑组，所以是「冲刑」；子午只是冲，辰戌只是冲 */
  chk('乾卦三对：子午冲、寅申冲刑、辰戌冲',
    JSON.stringify(qsig) === JSON.stringify(['子午/冲','寅申/冲刑','辰戌/冲']), qsig);
  const qsy = qian.yaoRels.filter(p => p.isSY);
  chk('乾卦世应相冲', qsy.length === 1 && qsy[0].rels.includes('冲'), qsy.map(p=>p.az+p.bz));

  /* 静卦也要列：关系与动爻无关 */
  chk('静卦照样有爻间关系', heng.rows.every(r => !r.moving) && heng.yaoRels.length > 0);

  /* 越界与自洽：64 卦逐卦检查 */
  let bad = [];
  api.HEX.forEach(hx => {
    const c = api.buildCast(api.BY_NAME[hx.name], [{v:7},{v:7},{v:7},{v:7},{v:7},{v:7}], at);
    const seen = new Set();
    c.yaoRels.forEach(p => {
      const k = p.a + '-' + p.b;
      if (seen.has(k)) bad.push(hx.name + ' 重复 ' + k);
      seen.add(k);
      if (p.a >= p.b) bad.push(hx.name + ' 顺序错 ' + k);
      if (!p.rels.length) bad.push(hx.name + ' 空关系 ' + k);
      if (p.az === p.bz && !p.rels.includes('自刑')) bad.push(hx.name + ' 同支未标自刑 ' + k);
      const back = api.zhiRels(p.az, p.bz, true);
      if (JSON.stringify(back) !== JSON.stringify(p.rels)) bad.push(hx.name + ' 与 zhiRels 不一致 ' + k);
    });
  });
  chk('64 卦爻间关系自洽（无重复、顺序正确、与 zhiRels 一致）', bad.length === 0, bad.slice(0,6));
}

/* ---------- 12. 飞神与伏神 ---------- */
console.log('\n== 12. 飞伏生克方向 ==');
{
  const at = new Date(Date.UTC(2026, 11, 11, 1, 11));
  const heng = api.buildCast(api.BY_NAME['恒'], [{v:8},{v:7},{v:7},{v:7},{v:8},{v:8}], at);
  const fu = heng.rows.filter(r => r.fu);
  chk('恒卦只有一处伏神', fu.length === 1, fu.map(r=>r.pos));
  chk('恒卦伏神在二爻，庚寅木兄弟', fu[0] && fu[0].pos === 2 && fu[0].fu.zhi === '寅' && fu[0].fu.lq === '兄弟',
    fu[0] && (fu[0].pos + ' ' + fu[0].fu.lq + fu[0].fu.zhi));
  chk('飞神亥水生伏神寅木 -> 飞生伏', fu[0] && fu[0].fu.rel === '飞生伏', fu[0] && fu[0].fu.rel);

  /* 五种方向都要出现得到，且方向不能反 */
  const rels = new Set();
  api.HEX.forEach(hx => {
    const c = api.buildCast(api.BY_NAME[hx.name], [{v:7},{v:7},{v:7},{v:7},{v:7},{v:7}], at);
    c.rows.forEach(r => { if (r.fu) rels.add(r.fu.rel); });
  });
  /* 伏神取的是卦中缺失的那个六亲，六亲与五行一一对应，所以伏神与飞神
     不可能同五行——「比和」这一支在 64 卦里不可达，只作兜底。 */
  chk('四种飞伏关系都出现过', ['飞生伏','伏生飞','飞克伏','伏克飞'].every(x => rels.has(x)),
    [...rels].join(' '));
  chk('伏神与飞神不会同五行（故无比和）', !rels.has('比和'), [...rels].join(' '));

  /* 逐卦验算方向：以五行生克公式重算一遍 */
  const SHENG = {木:'火',火:'土',土:'金',金:'水',水:'木'};
  const KE = {木:'土',土:'水',水:'火',火:'金',金:'木'};
  let bad = [];
  api.HEX.forEach(hx => {
    const c = api.buildCast(api.BY_NAME[hx.name], [{v:7},{v:7},{v:7},{v:7},{v:7},{v:7}], at);
    c.rows.forEach(r => {
      if (!r.fu) return;
      const f = r.wx, v = r.fu.wx;
      const want = f === v ? '比和' : SHENG[f] === v ? '飞生伏' : SHENG[v] === f ? '伏生飞' :
                   KE[f] === v ? '飞克伏' : '伏克飞';
      if (r.fu.rel !== want) bad.push(hx.name + '第' + r.pos + '爻 ' + f + '/' + v + ' 得' + r.fu.rel + ' 应' + want);
    });
  });
  chk('64 卦飞伏方向全部正确', bad.length === 0, bad.slice(0,6));
}

console.log('\n结果：' + ok + ' 通过 / ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
