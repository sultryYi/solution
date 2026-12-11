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
chk('结论首句加粗给档位', /第一句加粗给档位/.test(t1));
const five = ['**成**', '**偏成**', '**两可**', '**偏不成**', '**不成**'];
chk('五档齐全', five.every(s => t1.includes(s)));
chk('五档各带白话解释', /能成但有代价或波折/.test(t1) && /大概率不成，硬推多半亏/.test(t1));
chk('禁用「平吉」这类模糊词', /不许用「平吉/.test(t1));
chk('禁止和稀泥的原话', /「因人而异」「看你自己」/.test(t1));

/* 输出要成 Markdown、分段、有骨架，不能写成一坨 */
chk('明确要求 Markdown 输出', /Markdown/.test(t1) && /别写成一整块文字/.test(t1));
const skeleton = ['`### 1. 结论`', '`### 2. 会怎么发展`', '`### 3. 卡在哪、谁能帮`',
                  '`### 4. 你该怎么做`', '`### 5. 什么时候见分晓`'];
chk('正文五段齐全且是真标题', skeleton.every(s => t1.includes(s)));
chk('点名不许省掉第 1 节', /不许省掉 1/.test(t1));
chk('分段限行数', /每段 3–5 行/.test(t1));
chk('做法要分「现在／等到／别做」', /现在做什么/.test(t1) && /别做什么/.test(t1));
chk('要可验证信号', /A 成立、B 改判/.test(t1));
chk('正文限字数', /1200–1800 字/.test(t1));
chk('超字数砍解释不砍判断', /砍解释、不砍判断/.test(t1));

/* 核心结构：先判后写。工作台七项必须先落成判定词，填不出就不许写正文。
   上一版让模型先写结论再补附录，它只会拿卦去圆结论——「用神伏藏」就是这么来的。 */
chk('工作台先行', /### 生成顺序（硬性）：先填工作台，再写正文/.test(t1));
chk('七项逐项落成判定词', /逐项落成一个判定词/.test(t1));
chk('填不出就不许写正文', /不许写正文/.test(t1));
chk('工作台含原神忌神仇神', /原神、忌神、仇神/.test(t1) && /这一项不许省/.test(t1));
chk('静卦要逐爻判引动', /静卦要逐爻判/.test(t1));
chk('三刑三合要判借位', /是否借日辰月建补位/.test(t1));
chk('有支点一项', /\*\*支点\*\*/.test(t1));
chk('支点要做反事实检验', /若这两个事实反过来，档位会变成哪一档/.test(t1));
chk('正文只能用已判定的结论', /正文只能使用工作台里已经判定的结论/.test(t1));
chk('禁止「对应……」贴标签', /不许用「对应……」/.test(t1));

/* 附录骨架必须与工作台对齐，否则模型按骨架写、整步消失 */
chk('附录含飞伏与空破', /取用神（含飞伏）→ 旺衰（含空破）/.test(t1));
chk('附录含原神忌神仇神', /原神／忌神／仇神/.test(t1));
chk('附录先放工作台表', /先把\*\*工作台那张表\*\*放上去/.test(t1));
chk('冲突以附录为准并回改', /以附录为准并回改正文/.test(t1));

/* 应期硬规则：取法＋干支＋公历，不许只说「本月下旬」 */
chk('应期三步都要写', /每条窗口都要写取法＋干支＋公历/.test(t1));
chk('应期示范带公历', /12月15日（癸亥）/.test(t1));
chk('点名「本月下旬」不合格', /「本月下旬」「十天之内」不合格/.test(t1));
chk('推不出就说推不出', /这一卦给不出具体日期/.test(t1));

/* 落卦检验：反套话。拿掉卦象仍成立 = 这一卦没起作用 */
chk('有落卦检验', /### 落卦检验/.test(t1));
chk('拿掉卦象看是否还成立', /把正文里的卦象全拿掉/.test(t1));
chk('套话建议要删', /测试任何软件功能」也成立，删掉/.test(t1));
chk('点名不给卦也能说的话', /做好记录/.test(t1) && /别急着下结论/.test(t1));
chk('至少 3 个只此一卦的判断', /至少写出 3 个\*\*只有这一卦才会这么说\*\*/.test(t1));

/* 零术语 vs 要依据：矛盾改成因果链，不再用「落到你这件事上」贴标签 */
chk('因果链写法', /因为\*\*（卦里的事实）→ \*\*所以\*\*（你会看到的现象）→ \*\*因此\*\*/.test(t1));
chk('术语只准括号括注', /句末用括号带一个术语/.test(t1));
chk('禁的是卦理术语而非产品名', /这一行禁卦理术语，产品名和所问原话里的词不算/.test(t1));
chk('正文除括注外零术语', /正文除「依据括注」外零术语/.test(t1));
chk('白话对照仍在', /拖后腿的那一方/.test(t1));

/* 例外优先：评估类问题不许把档位落在「你能不能测」上 */
chk('例外优先在最前', t1.indexOf('### 例外优先') < t1.indexOf('### 生成顺序'));
chk('档位落在被评估物上', /档位落在被评估的那样东西上/.test(t1));
chk('评估题要翻成可判的话', /把问题翻成一句可判的话/.test(t1));
chk('问本工具自身要声明', /不能证明解卦准不准/.test(t1));
chk('问别人落自己这边', /你这边能做什么/.test(t1));
chk('医疗法律要提示', /医疗、法律、钱的事/.test(t1));

/* 简化不能简化掉正确性 */
chk('用神取法写明', /钱看妻财/.test(t1) && /感情男看妻财、女看官鬼/.test(t1));
chk('分主辅但档位由主用神定', /档位只由主用神定/.test(t1));
chk('世应读法写明', /世空是你心虚想退/.test(t1) && /应空是对方不实/.test(t1));
chk('取断只按第六节', /按第六节该读哪一条/.test(t1));
chk('明确允许作判断', /不必回避判断/.test(t1));
chk('不许联网引外部卦例', /不要联网、不要引用外部卦例/.test(t1));
chk('经文先翻白话', /经文先一句白话/.test(t1));
chk('不再限制「不要指定用神」', !/不要替我指定用神/.test(t1));
chk('不再限制「不要用大吉/凶」', !/不要用「大吉」/.test(t1));
chk('不出现「不判吉凶」「不给应期」', !/不判吉凶|不给应期/.test(t1));
chk('解读要求在「所问」之前', t1.indexOf('## 〇、任务书') < t1.indexOf('## 一、所问'));
chk('静卦也带任务书', /## 〇、任务书/.test(t1));
chk('动卦也带任务书', /## 〇、任务书/.test(t2));

/* 数据层：把散在表里的客观事实压成判定卡，模型不必自己爬表。
   评审给的错例是「父母在二爻是飞神，却被读成用神伏藏」——表里写清了，
   但埋在一列括号里。这一节直接写成判定句「父母：第2爻」。 */
chk('数据含事实速查', /\*\*事实速查\*\*/.test(t1));
chk('六亲分布单独成行', /六亲分布/.test(t1));
chk('分清飞神与伏神', /只有「伏于……下」的才是伏神/.test(t1));
chk('世应两层都给', /五行：.+；地支：/.test(t1));
chk('日冲要判暗动还是日破', /暗动\*\*，休囚为\*\*日破\*\*/.test(t1) || /旺相静爻被日冲为\*\*暗动\*\*/.test(t1));

/* 提示词不能越改越长：任务书压到 3k 字以内 */
const book = t1.slice(t1.indexOf('## 〇、任务书'), t1.indexOf('## 一、所问'));
chk('任务书长度可控（<3100 字）', book.length > 800 && book.length < 3100, book.length + ' 字');
console.log('  任务书长度：' + book.length + ' 字');

/* ---------- 2c. 恒卦回归：评审给的错例 ----------
   雷风恒、六爻皆静、月建子、日辰己未、旬空子丑。这一卦被 AI 解错五处：
   ① 把二爻飞神父母读成「用神伏藏」② 应期建立在伏藏上 ③ 恒=恒久却写成「起伏明显」
   ④ 档位落在「能不能测」而非「功能行不行」⑤ 初爻丑旬空+日冲完全没判。
   前两条是读表读错，所以把事实压成判定句直接摆在数据里。 */
function castHeng(){
  api.state.question = '这一版解卦功能值不值得继续投入';
  api.state.baseline = '';
  api.state.method = 'coin';
  api.state.day = new Date(2026, 11, 11, 9, 47);
  api.state.ts = api.state.day.getTime();
  api.state.lines = [{v:8},{v:7},{v:7},{v:7},{v:8},{v:8}];
  api.state.slotsFilled = 6;
  api.showResult();
  return api.copyAllText();
}
const tH = castHeng();
console.log('== 恒卦事实速查（评审错例回归） ==');
chk('恒卦确实是雷风恒', tH.includes('本卦：雷风恒'));
chk('恒卦确实六爻皆静', tH.includes('无，六爻皆静'));
chk('月建子、日辰己未', tH.includes('月建：子') && tH.includes('日辰：己未'));
chk('父母在卦上，不是伏神', /父母：第2爻/.test(tH), (tH.match(/六亲分布[^\n]*/)||[])[0]);
chk('兄弟不上卦、伏于二爻下', /兄弟：不上卦，伏于第2爻下/.test(tH));
chk('飞伏方向写明飞生伏', /第2爻飞神 父母 亥 压着伏神 兄弟 庚寅，飞生伏/.test(tH));
chk('四爻午火标月破', /\*\*月破\*\*：第4爻 午/.test(tH));
chk('初爻丑日冲', /\*\*日冲\*\*：第1爻 丑/.test(tH));
chk('丑旬空落在初爻', /丑（土）落于第1爻/.test(tH));
chk('子为月建不以空论', /临月建者不以空论/.test(tH));
chk('世应两层：应生世 + 六害', /五行：应生世；地支：六害/.test(tH));
chk('丑戌借日辰成三刑', /可借位成局/.test(tH) && /丑戌相刑，第三支未在\*\*日辰\*\*/.test(tH),
    (tH.match(/可借位成局[^\n]*/)||[])[0]);
chk('静卦要判「会不会自己变」', /会不会自己变/.test(tH));
chk('日合不等于生扶', /日合只是合住，不等于生扶/.test(tH));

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
