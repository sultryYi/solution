/* 术语一致性 —— 页面术语卡与导出「术语约定」节
   1) KNOW 结构完整：键名无空格、分组合法、正文非空
   2) 页面里出现的每个 data-k 都要在 KNOW 里有定义（点了不能是死链）
   3) 月破 / 日冲 / 回头冲 这些新标记既能点开，也在导出里有定义
   4) 导出术语节按本卦实际出现的内容动态生成：静卦不出现变爻类条目，
      有月破的卦必须出现月破条目
   5) 64 卦 × 64 种动爻组合全量导出，章节编号连续、无 undefined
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
  return {KNOW, KGROUPS, termNotes, copyAllText, showResult, state, buildCast,
          BY_NAME, HEX, zhiTags, openKnow, hex2, zhuXi};
`)();

let ok = 0, fail = 0;
function chk(name, cond, extra){
  if (cond){ ok++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? '\n         ' + JSON.stringify(extra) : '')); }
}

const DAY = new Date(2026, 11, 10, 15, 20);   // 丙午年 庚子月 戊午日，旬空子丑

/* ---------- 1. KNOW 结构 ---------- */
console.log('\n== 1. 术语卡结构 ==');
{
  const keys = Object.keys(api.KNOW);
  chk('术语条目数 > 30', keys.length > 30, keys.length);

  const badKey = keys.filter(k => /[\s]/.test(k));
  chk('键名不含空格（空格键名会让 KNOW 取不到）', badKey.length === 0, badKey);

  const bad = [];
  keys.forEach(k => {
    const e = api.KNOW[k];
    if (!e || !e.t || !e.g || !e.d) { bad.push(k + ' 字段缺失'); return; }
    if (e.d.length < 20) bad.push(k + ' 正文过短');
    if (!api.KGROUPS.includes(e.g)) bad.push(k + ' 分组非法：' + e.g);
  });
  chk('每条都有标题、分组、正文，分组合法', bad.length === 0, bad);

  /* 分组里不能有空组，否则面板上出现空标题 */
  const empty = api.KGROUPS.filter(g => !keys.some(k => api.KNOW[k].g === g));
  chk('没有空分组', empty.length === 0, empty);

  ['yue-po', 'ri-chong', 'chu-kong'].forEach(k => chk('新增术语「' + k + '」已定义', !!api.KNOW[k]));
}

/* ---------- 2. 页面 data-k 不能是死链 ---------- */
console.log('\n== 2. 术语链接可达 ==');
{
  /* 源码里 data-k 也有拼接写法（data-k="'+k+'"），那不是真实键，
     只收形如汉字母/连字符组合的键，拼模板片段一律跳过 */
  const all = [...html.matchAll(/data-k="([^"]+)"/g)].map(m => m[1])
    .filter(k => /^[a-z0-9-]+$/.test(k));
  const uniq = [...new Set(all)];
  const dead = uniq.filter(k => !api.KNOW[k]);
  chk('静态模板里的 ' + uniq.length + ' 个术语键都有定义', dead.length === 0, dead);

  /* 渲染出全部 64 卦（静、全动两种），把结果页里的 data-k 也收一遍 */
  api.state.question = '术语可达性';
  api.state.day = DAY;
  const seen = new Set();
  const dead2 = new Set();
  for (let m = 0; m < 64; m++){
    const bin = m.toString(2).padStart(6, '0');
    for (const mode of ['static', 'moving']){
      api.state.lines = bin.split('').map(ch => {
        const yang = ch === '1';
        if (mode === 'static') return { v: yang ? 7 : 8 };
        return { v: yang ? 9 : 6 };
      });
      api.showResult();
      const h = $('#result-body').innerHTML;
      [...h.matchAll(/data-k="([^"]+)"/g)].forEach(mm => {
        seen.add(mm[1]);
        if (!api.KNOW[mm[1]]) dead2.add(mm[1]);
      });
    }
  }
  chk('渲染结果里的术语键都有定义（' + seen.size + ' 个）', dead2.size === 0, [...dead2]);
  chk('结果页确实用到了月破条目', seen.has('yue-po'), [...seen].filter(k => /po|chong/.test(k)));
  chk('结果页确实用到了日冲条目', seen.has('ri-chong'));
}

/* ---------- 3. 月破 / 日冲 标记可点 ---------- */
console.log('\n== 3. 表格标记可点 ==');
{
  const h1 = api.zhiTags(['冲'], true);
  chk('月建冲标「冲·月破」并指向 yue-po',
    h1.includes('冲·月破') && h1.includes('data-k="yue-po"'), h1);
  const h2 = api.zhiTags(['冲'], false);
  chk('日辰冲标「冲」并指向 ri-chong',
    h2.includes('冲') && h2.includes('data-k="ri-chong"') && !h2.includes('月破'), h2);
  chk('合刑害仍是静态标签', !api.zhiTags(['合'], false).includes('data-k'));

  /* 点开这几个术语不能拿不到内容 */
  api.openKnow('yue-po');
  chk('月破面板可打开', $('#side-body').innerHTML.includes('月破'));
}

/* ---------- 4. termNotes 按需生成 ---------- */
console.log('\n== 4. 术语节按本卦内容裁剪 ==');
{
  const build = lines => {
    const hx = api.hex2(lines);
    const cast = api.buildCast(hx.primary, lines, DAY);
    const mv = lines.map((l, i) => ({ v: l.v, p: i + 1 })).filter(x => x.v === 6 || x.v === 9).map(x => x.p);
    const rule = api.zhuXi(mv, lines, hx.primary, hx.changed);
    return { txt: api.termNotes(cast, hx.primary, hx.changed, mv, rule).join('\n'), cast, mv };
  };

  /* 乾，六爻皆静 */
  const still = build([{v:7},{v:7},{v:7},{v:7},{v:7},{v:7}]);
  chk('静卦不列变卦条目', !still.txt.includes('**变卦（之卦）**'), still.txt.split('\n')[1]);
  chk('静卦列「静卦」条目', still.txt.includes('**静卦**'));
  chk('静卦不列回头冲条目', !still.txt.includes('回头冲 / 回头合 / 回头害'));
  chk('静卦不列变爻之间条目', !still.txt.includes('**变爻之间的关系**'));

  /* 乾全动：六爻皆化，其中子化未等，必有回头害 */
  const allMv = build([{v:9},{v:9},{v:9},{v:9},{v:9},{v:9}]);
  chk('全动卦列变爻之间条目', allMv.txt.includes('**变爻之间的关系**'));
  chk('全动卦列回头冲合害条目', allMv.txt.includes('回头冲 / 回头合 / 回头害'));
  chk('回头关系说明「与五行层并列」', /并列/.test(allMv.txt));

  /* 未济（离宫三世，三爻戊午）× 月建子 → 月破 */
  const poCase = build([{v:8},{v:7},{v:6},{v:7},{v:6},{v:7}]);
  chk('卦例确有月破', poCase.cast.rows.some(r => r.po));
  chk('有月破就列月破条目', poCase.txt.includes('**月破**'));
  chk('月破定义写明来历是「冲」不是「克」', /来历是「冲」不是「克」/.test(poCase.txt));
  chk('月破定义提到「破而不破」', /破而不破/.test(poCase.txt));

  /* 日辰戊午冲子：乾初爻甲子 → 日冲 */
  const rcCase = build([{v:7},{v:7},{v:7},{v:7},{v:7},{v:7}]);
  chk('卦例确有日冲', rcCase.cast.rows.some(r => r.riZ.includes('冲')));
  chk('有日冲就列日冲条目', rcCase.txt.includes('**日冲 / 暗动 / 日破**'));
  chk('日冲定义区分暗动与日破', /暗动/.test(rcCase.txt) && /日破/.test(rcCase.txt));

  /* 边界口径必须一直写明 */
  chk('用神条要求 AI 取定并说明理由', still.txt.includes('**用神**') && /取定用神/.test(still.txt));
  chk('术语节不再出现「不判吉凶」这类限制', !/不判吉凶|不给应期|不指定用神/.test(still.txt));
  chk('总列旬空落点', still.txt.includes('**旬空落点**') && /无所着落/.test(still.txt));
  chk('总列克与冲分开', /不是重复/.test(still.txt));

  /* 爻与爻、飞伏两层的口径必须给出，否则 AI 会自己按错的读法补 */
  chk('列「爻与爻的关系（卦内）」', still.txt.includes('**爻与爻的关系（卦内）**'));
  chk('说明静爻之间的刑害照常成立', /静爻之间的刑害照样成立/.test(still.txt));
  chk('列「日辰、月建能不能入局」', still.txt.includes('**日辰、月建能不能入局**'));
  chk('说明借日辰成局力量次一等', /次一等/.test(still.txt));
  /* 乾卦六亲俱全、没有伏神，换恒卦（二爻飞神亥水压伏神寅木）来验 */
  const heng = build([{v:8},{v:7},{v:7},{v:7},{v:8},{v:8}]);
  chk('恒卦确有伏神', heng.cast.rows.some(r => r.fu));
  chk('伏神条给出飞伏方向', /飞生伏|伏生飞|飞克伏|伏克飞/.test(heng.txt), heng.txt.slice(0,80));
  chk('伏神条点名「飞神生伏神」而不是反着写', /飞生伏——飞神生伏神/.test(heng.txt));
  chk('伏神条警告不要反着读', /不要反着读/.test(heng.txt));
}

/* ---------- 5. 全量导出 ---------- */
console.log('\n== 5. 64 卦 × 64 种动爻组合导出 ==');
{
  const want = ['## 五、术语约定', '## 六、本次取断', '## 七、本卦全经', '## 九、'];  // 九只在填了对照时出现
  let bad = 0, minN = 999, maxN = 0;
  const problems = [];
  api.state.question = '导出术语';
  api.state.day = DAY;
  api.HEX.forEach(h => {
    /* 由卦反推阴阳，再按 mask 决定哪些爻动 */
    const bin = h.bin;
    for (let mask = 0; mask < 64; mask++){
      const lines = bin.split('').map((ch, i) => {
        const yang = ch === '1';
        const mv = (mask >> i) & 1;
        return { v: yang ? (mv ? 9 : 7) : (mv ? 6 : 8) };
      });
      api.state.lines = lines;
      api.showResult();
      const t = api.copyAllText();
      const p = [];
      want.slice(0, 3).forEach(s => { if (!t.includes(s)) p.push('缺 ' + s); });
      if (/undefined|NaN|\[object/.test(t)) p.push('含 undefined/NaN');
      const i1 = t.indexOf('## 五、术语约定'), i2 = t.indexOf('## 六、本次取断');
      if (!(i1 > 0 && i2 > i1)) p.push('术语节位置不对');
      const sec = t.slice(i1, i2);
      const n = (sec.match(/^- \*\*/gm) || []).length;
      minN = Math.min(minN, n); maxN = Math.max(maxN, n);
      if (n < 14 || n > 34) p.push('术语条目数异常 ' + n);
      if (p.length){ bad++; if (problems.length < 4) problems.push(h.fullName + '/mask' + mask + '：' + p.join('，')); }
    }
  });
  chk('4096 次导出章节完整、无 undefined', bad === 0, problems);
  chk('术语条目数在 14–40 之间', minN >= 14 && maxN <= 40, minN + '~' + maxN);
  console.log('  术语条目数区间：' + minN + ' ~ ' + maxN);
}

console.log('\n结果：' + ok + ' 通过 / ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
