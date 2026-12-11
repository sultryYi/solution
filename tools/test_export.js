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
chk('开头即为任务书', /## 〇、任务书/.test(t1.split('## 一、所问')[0]));

/* 第一轮只看摘要不解卦的防线：命令必须在最前面（第一个标题之前），
   并且点名「这份文档是……总结如下」这类开头算错；末尾再推一次。 */
const firstLine = t1.split('\n')[0];
chk('第一行就是祈使句', /^请直接解下面这一卦/.test(firstLine), firstLine);
chk('命令排在第一个标题之前', t1.indexOf('请直接解下面这一卦') < t1.indexOf('# 六爻卦'));
chk('首段先给所问', /我要问的是：/.test(t1.split('# 六爻卦')[0]));
chk('声明不是待整理的文章', /不是一篇要你整理的文章/.test(t1));
chk('点名「信息总结如下」算错', /完整信息总结如下/.test(t1));
chk('禁止「我先梳理一下卦象」', /我先梳理一下卦象/.test(t1));
chk('结尾再催一次开始', /数据到此为止。现在直接开始解卦/.test(t1));
chk('结尾禁止概述本文', /不要概述本文/.test(t1.split('数据到此为止')[1] || ''));
chk('结尾在全文末尾', /我要的就是你现在的判断/.test(t1.slice(-200)));
chk('明确要求「不要复述」', /不要复述/.test(t1));

/* 判事优先：结论在最前，五档之一，不许用「平吉」这类模糊词 */
chk('第一行就给五档档位', /第一行加粗给出档位/.test(t1));
const five = ['**成**', '**偏成**', '**两可**', '**偏不成**', '**不成**'];
chk('五档齐全', five.every(s => t1.includes(s)));
chk('五档各带白话解释', /能成但有代价或波折/.test(t1) && /大概率不成，硬推多半亏/.test(t1));
chk('禁用「平吉」这类模糊词', /不许用「平吉/.test(t1));
chk('禁止和稀泥的原话', /「因人而异」「看你自己」/.test(t1));
chk('静卦不等于吉', /静卦不等于吉/.test(t1));

/* 输出要成 Markdown、分段、有骨架，不能写成一坨 */
chk('明确要求 Markdown 输出', /Markdown/.test(t1) && /别写成一整块文字/.test(t1));
const skeleton = ['**1. 结论**', '**2. 会怎么发展**', '**3. 卡在哪、谁能帮**',
                  '**4. 你该怎么做**', '**5. 什么时候见分晓**'];
chk('正文五段齐全', skeleton.every(s => t1.includes(s)));
chk('分段限行数', /每段 3–5 行/.test(t1));
chk('做法要分「现在／等到／别做」', /现在做什么/.test(t1) && /别做什么/.test(t1));
chk('要可验证信号', /出现 A 说明判断成立/.test(t1) && /出现 B 说明要改判/.test(t1));
chk('正文限字数', /900–1400 字/.test(t1));

/* 每一处依据都要落到所问之事上，不能只解释术语 */
chk('要求每步落回所问', /每一步都要跟一句「落到你这件事上就是/.test(t1));
chk('点名「只解释术语等于没写」', /等于没写/.test(t1));
chk('给出落回所问的示范', /你越急越推不动/.test(t1));

/* 简化不能简化掉正确性 */
chk('用神取法写明', /钱看妻财/.test(t1) && /感情男看妻财、女看官鬼/.test(t1));
chk('用神要给理由并分主辅', /说明为什么取它/.test(t1) && /档位只由主用神定/.test(t1));
chk('旺衰要翻成人话', /这事现在有没有根/.test(t1));
chk('世应写清谁主动谁受制', /应克世受制于人/.test(t1) && /应空是对方不实/.test(t1));
chk('要求看忌神原神', /忌神与原神/.test(t1));
chk('取断只按第六节', /取断只按第六节/.test(t1));
chk('附录承接依据并要与正文自洽', /附录：断卦依据/.test(t1) && /以附录的卦理为准/.test(t1));
chk('明确允许作判断', /不必回避判断/.test(t1));
chk('不再限制「不要指定用神」', !/不要替我指定用神/.test(t1));
chk('不再限制「不要用大吉/凶」', !/不要用「大吉」/.test(t1));
chk('不出现「不判吉凶」「不给应期」', !/不判吉凶|不给应期/.test(t1));
chk('时间落到日历', /时间落到日历/.test(t1));
chk('要求先翻白话再解释', /经文先一句白话/.test(t1));
chk('正文零术语并给白话对照', /正文零术语/.test(t1) && /拖后腿的那一方/.test(t1));
chk('特殊情况：问题不可判要改写', /问的不是可判之事/.test(t1));
chk('特殊情况：医疗法律要提示', /医疗、法律、钱的事/.test(t1));
chk('解读要求在「所问」之前', t1.indexOf('## 〇、任务书') < t1.indexOf('## 一、所问'));
chk('静卦也带任务书', /## 〇、任务书/.test(t1));
chk('动卦也带任务书', /## 〇、任务书/.test(t2));

/* 提示词不能越改越长：任务书这一节压到 3.2k 字以内 */
const book = t1.slice(t1.indexOf('## 〇、任务书'), t1.indexOf('## 一、所问'));
chk('任务书长度可控（<3200 字）', book.length > 800 && book.length < 3200, book.length + ' 字');
console.log('  任务书长度：' + book.length + ' 字');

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
