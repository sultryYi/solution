/* 复制给 AI 的导出文本 + 知识面板开关 —— 集成测试
   用 DOM 桩跑真实代码路径，验证：
   1) 64 卦 × 静/动，导出文本完整、无 undefined/NaN
   2) 面板 open/close/Esc/遮罩 的类切换正确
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
  return {showResult, state, HEX, copyAllText, openKnow, closeSide, openSide, sideOpen, go, buildCast, BY_NAME, GONG};
`)();

/* ---------- 断言 ---------- */
let ok = 0, fail = 0;
function chk(name, cond, extra){
  if (cond){ ok++; }
  else { fail++; console.log('  FAIL ' + name + (extra ? '\n         ' + extra : '')); }
}

function castWith(lines){
  api.state.question = '测试：这件事该不该推进？';
  api.state.baseline = '三个月后回看是否落地。';
  api.state.method = 'coin';
  api.state.day = new Date(2026, 11, 10, 15, 20);
  api.state.ts = api.state.day.getTime();
  api.state.lines = lines;
  api.state.slotsFilled = 6;
  api.showResult();
  return api.copyAllText();
}

/* ---------- 1. 64 卦导出 ---------- */
console.log('== 导出文本：64 卦 × 静/动 ==');
let minLen = 1e9, maxLen = 0, bad = 0;
api.HEX.forEach(h => {
  ['static', 'moving'].forEach(mode => {
    const bin = h.bin.split('');
    let lines = bin.map((b, i) => ({ v: b === '1' ? 7 : 8 }));
    if (mode === 'moving') lines = lines.map((l, i) => (i % 2 ? { v: l.v === 7 ? 9 : 6 } : l));
    const txt = castWith(lines);
    minLen = Math.min(minLen, txt.length);
    maxLen = Math.max(maxLen, txt.length);
    const problems = [];
    if (/undefined|NaN|\[object/.test(txt)) problems.push('含 undefined/NaN');
    if (!txt.includes(h.fullName)) problems.push('缺本卦名');
    if (!txt.includes('## 四、纳甲装卦')) problems.push('缺装卦表');
    if (!txt.includes('## 六、本次取断')) problems.push('缺取断');
    if (!txt.includes(h.guaCi)) problems.push('缺卦辞');
    if ((txt.match(/\n\| 第\d爻 \|/g) || []).length !== 6) problems.push('六爻表行数不对');
    if (/於/.test(txt)) problems.push('残留「於」');
    if (problems.length){ bad++; if (bad <= 3) console.log('  FAIL ' + h.fullName + '/' + mode + '：' + problems.join('，')); }
  });
});
chk('128 次导出全部合格', bad === 0, '不合格 ' + bad + ' 次');
console.log('  文本长度区间：' + minLen + ' ~ ' + maxLen + ' 字');

/* ---------- 2. 关键字段正确性 ---------- */
console.log('== 字段正确性 ==');
const jj = api.BY_NAME['既济'];
const t1 = castWith([{v:7},{v:8},{v:7},{v:8},{v:7},{v:8}]);
chk('静卦写明无变卦', t1.includes('变卦：无（六爻皆静'), t1.match(/变卦：.*/)?.[0]);
chk('静卦为既济', t1.includes('本卦：水火既济'), t1.match(/本卦：.*/)?.[0]);
chk('既济世应正确（世三应六）', /世爻：第3爻　应爻：第6爻/.test(t1), t1.match(/世爻：.*/)?.[0]);
chk('既济卦宫为坎宫水', t1.includes('卦宫：坎宫（水）'));

const t2 = castWith([{v:9},{v:7},{v:7},{v:7},{v:7},{v:6}]);
chk('两爻动写明 2 爻', t2.includes('共 2 爻动'), t2.match(/动爻：.*/)?.[0]);
chk('动爻标注老阳/老阴', t2.includes('初·老阳（动）') && t2.includes('上·老阴（动）'));
chk('动爻化出有干支', /→[\u4e00-\u9fa5]{2} [金木水火土]（/.test(t2));

/* ---------- 2b. 给 AI 的解读要求 ---------- */
console.log('== 解读要求 ==');
chk('不再写「未做吉凶判断」那句', !/未做吉凶判断/.test(t1), t1.split('\n')[2]);
chk('开头即为解题指令', /## 〇、你的任务：现在就解/.test(t1.split('## 一、所问')[0]));

/* 第一轮只看摘要不解卦的防线：命令必须在最前面（第一个标题之前），
   并且点名「这份文档是……总结如下」这类开头算错；末尾再推一次。 */
const firstLine = t1.split('\n')[0];
chk('第一行就是祈使句', /^请直接解下面这一卦/.test(firstLine), firstLine);
chk('命令排在第一个标题之前', t1.indexOf('请直接解下面这一卦') < t1.indexOf('# 六爻卦'));
chk('首段先给所问', /我要问的是：/.test(t1.split('# 六爻卦')[0]));
chk('声明不是待整理的文章', /不是要你整理的文章/.test(t1));
chk('点名「信息总结如下」算错', /完整信息总结如下/.test(t1));
chk('禁止「我先梳理一下卦象」', /我先梳理一下卦象/.test(t1));
chk('结尾再催一次开始', /数据到此为止。现在直接开始解卦/.test(t1));
chk('结尾禁止概述本文', /不要概述本文/.test(t1.split('数据到此为止')[1] || ''));
chk('结尾在全文末尾', /我要的就是你现在的判断/.test(t1.slice(-200)));
chk('明确要求「不要复述」', /不要复述/.test(t1));
chk('要求第一段就给三句结论', /第一段只写三句/.test(t1));
chk('要求先取用神并说明理由', /取用神/.test(t1) && /为什么取它/.test(t1));
chk('要求判旺衰', /看旺衰/.test(t1));
chk('要求定吉凶与应期', /定吉凶与应期/.test(t1) && /应期/.test(t1));
chk('要求给建议', /给建议/.test(t1));
chk('明确允许作判断', /你不必回避判断/.test(t1));
chk('不再限制「不要指定用神」', !/不要替我指定用神/.test(t1));
chk('不再限制「不要用大吉/凶」', !/不要用「大吉」/.test(t1));
chk('不出现「不判吉凶」「不给应期」', !/不判吉凶|不给应期/.test(t1));
chk('给出「龙战于野」的翻译示范', /龙战于野/.test(t1) && /青黄混杂/.test(t1));
chk('要求先翻白话再解释', /先翻成白话再解释/.test(t1));
chk('要求拆开术语', /六亲、世应、旬空/.test(t1));
chk('解读要求在「所问」之前', t1.indexOf('## 〇、你的任务') < t1.indexOf('## 一、所问'));
chk('静卦也带解题指令', /## 〇、你的任务：现在就解/.test(t1));
chk('动卦也带解题指令', /## 〇、你的任务：现在就解/.test(t2));

/* ---------- 3. 面板开关 ---------- */
console.log('== 知识面板开关 ==');
global.window.innerWidth = 900;
api.openKnow('shi-ying');
chk('窄屏点击术语后面板打开', api.sideOpen());
chk('遮罩同时打开', $('#side-mask').classList.contains('on'));
chk('切换按钮文案为「收起」', $('#side-toggle').textContent === '收起');
api.closeSide();
chk('关闭后面板收起', !api.sideOpen());
chk('关闭后遮罩收起', !$('#side-mask').classList.contains('on'));
chk('关闭后按钮文案复原', $('#side-toggle').textContent === '术语');

api.openKnow('liu-qin');
api.go('hist');
chk('切换页面时自动收起', !api.sideOpen());

global.window.innerWidth = 1440;
api.openKnow('liu-qin');
chk('宽屏点击术语不弹抽屉', !api.sideOpen());

/* ---------- 4. 按钮与降级 ---------- */
console.log('== 复制按钮 ==');
chk('结果页含复制按钮', $('#result-body').innerHTML.includes('btn-copy'));
chk('结果页含提示文案', $('#result-body').innerHTML.includes('给 AI 解读'));

/* ---------- 5. 已填的「我的对照」会被带出 ---------- */
console.log('== 对照带出 ==');
vals['#self-1'] = '水在火上，火向上、水向下，交汇处才是事的关键。';
vals['#self-2'] = '世爻是我，应爻是对方公司。';
const t3 = castWith([{v:7},{v:8},{v:7},{v:8},{v:7},{v:8}]);
chk('含对照小节', t3.includes('## 九、提问者已写的对照'));
chk('带出第一条', t3.includes('水在火上'));
chk('带出第二条', t3.includes('世爻是我'));
chk('空着的不占行', !t3.includes('我打算怎么做**：'));
delete vals['#self-1']; delete vals['#self-2'];

console.log('\n结果：' + ok + ' 通过 / ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
