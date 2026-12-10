/* 起卦流程测试：三钱 / 大衍两种起卦法在「摇」这个动作上到底有没有画面变化，
   换法时起卦台有没有回到该方法该有的样子。
   用法：node tools/test_cast.js   （依赖已构建的 index.html） */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

/* ---------- 极简 DOM 桩 ---------- */
function mkCL(init) {
  const s = new Set(init || []);
  return {
    _s: s,
    add(c) { s.add(c); },
    remove(c) { s.delete(c); },
    toggle(c, v) { v === undefined ? (s.has(c) ? s.delete(c) : s.add(c)) : (v ? s.add(c) : s.delete(c)); },
    contains(c) { return s.has(c); },
    get value() { return [...s].join(' '); }
  };
}

let slotSeq = 0;
function makeEl(id) {
  const el = {
    _id: id, _html: '', _text: '', _cls: '',
    dataset: {}, style: {}, scrollTop: 0, disabled: false,
    onclick: null, oninput: null,
    classList: mkCL(), _kids: new Map()
  };
  el.querySelector = s => {
    if (!el._kids.has(s)) el._kids.set(s, makeEl(id + '>' + s));
    return el._kids.get(s);
  };
  el.querySelectorAll = () => [];
  el.addEventListener = () => {};
  el.appendChild = () => {};
  el.remove = () => {};
  el.focus = () => {};
  el.select = () => {};
  const def = (k, get, set) => Object.defineProperty(el, k, { get, set, configurable: true });
  def('innerHTML', () => el._html, v => { el._html = String(v); });
  def('textContent', () => el._text, v => { el._text = String(v); });
  def('className', () => el._cls, v => { el._cls = String(v); });
  return el;
}

/* #coinrow 特殊处理：写入 innerHTML 时，按其中 class="coin" 的个数生成圆盘元素，
   让 $$('#coinrow .coin') 能拿到真实的一组节点（真实浏览器里就是这样）。 */
const cache = new Map();
function get(sel) {
  if (cache.has(sel)) return cache.get(sel);
  const el = makeEl(sel);
  cache.set(sel, el);
  if (sel === '#coinrow') {
    el._cells = [];
    const raw = el.innerHTML;
    let parse = v => {
      const n = (v.match(/class="coin"/g) || []).length;
      el._cells = Array.from({ length: n }, () => {
        const c = makeEl('#coin' + (slotSeq++));
        c.parentNode = { classList: mkCL() };
        return c;
      });
    };
    Object.defineProperty(el, 'innerHTML', {
      get: () => el._html,
      set: v => { el._html = String(v); parse(el._html); },
      configurable: true
    });
  }
  return el;
}

global.document = {
  querySelector: get,
  querySelectorAll: sel => {
    if (sel === '#coinrow .coin') return get('#coinrow')._cells || [];
    return [];
  },
  getElementById: i => get('#' + i),
  addEventListener: () => {},
  createElement: () => makeEl('tmp'),
  body: makeEl('body')
};
global.window = { innerWidth: 1440, scrollTo() {}, addEventListener() {} };
global.localStorage = {
  _s: {}, getItem(k) { return k in this._s ? this._s[k] : null; },
  setItem(k, v) { this._s[k] = String(v); }
};
global.crypto = require('crypto').webcrypto;

/* 把 sleep 压到 0，否则 300 次揲蓍要跑十几分钟 */
const realTimeout = setTimeout;
global.setTimeout = fn => realTimeout(fn, 0);

const api = new Function(scripts.join('\n') + `
  return {state, renderStage, onCast, buildCast, tossYarrow, yarrowStep, BY_NAME, HEX, showResult};
`)();

const row = get('#coinrow');
const coinres = get('#coinres');

/* 记录每一次写进结果行的内容，用来证明「摇的过程中画面在变」 */
const coinlog = [];
Object.defineProperty(coinres, 'innerHTML', {
  get: () => coinres._html,
  set: v => { coinres._html = String(v); coinlog.push(String(v)); },
  configurable: true
});
const stagetip = get('#stagetip');
const btn = get('#btn-cast');
get('#slots');

let ok = 0, fail = 0;
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { ok++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + g + '\n         want ' + w); }
}
function yes(name, cond, detail) {
  if (cond) { ok++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail !== undefined ? '\n         ' + JSON.stringify(detail) : '')); }
}
function cells() { return document.querySelectorAll('#coinrow .coin'); }

/* ============ 1. 起卦台按起卦法渲染 ============ */
console.log('== 起卦台 ==');
api.state.method = 'coin';
api.state.lines = []; api.state.slotsFilled = 0;
api.renderStage();
eq('三钱法摆三枚', cells().length, 3);
eq('三钱法圆盘无字', cells().map(c => c.textContent), ['', '', '']);
yes('三钱法无「变」标注', !row.innerHTML.includes('一变'), row.innerHTML);
yes('三钱法说明含背字', stagetip.innerHTML.includes('背＝三'), stagetip.innerHTML);
yes('三钱法不带蓍草样式', !row.className.includes('yarrow'), row.className);
eq('起卦台清空上次结果', coinres.innerHTML, '');

api.state.method = 'yarrow';
api.renderStage();
eq('大衍法也是三个圆盘', cells().length, 3);
yes('大衍法标注三变', ['一变', '二变', '三变'].every(t => row.innerHTML.includes(t)), row.innerHTML);
yes('大衍法挂蓍草样式', row.className.includes('yarrow'), row.className);
yes('大衍法说明含十八变', stagetip.innerHTML.includes('十八变'), stagetip.innerHTML);

/* ============ 2. 换法必须重画，不能留上一次的铜钱 ============ */
console.log('\n== 换法重画 ==');
api.state.method = 'coin';
api.state.lines = []; api.state.slotsFilled = 0;
api.renderStage();
// 先造出「上一次摇完」的样子
cells().forEach((c, i) => { c.textContent = i === 0 ? '背' : '字'; c.classList.add('back'); });
eq('造出旧铜钱面', cells().map(c => c.textContent), ['背', '字', '字']);

api.state.method = 'yarrow';
api.renderStage();
eq('切到大衍后圆盘清空', cells().map(c => c.textContent), ['', '', '']);
yes('切到大衍后无旧背字', !cells().some(c => c.classList.contains('back')),
  cells().map(c => c.classList.value));
yes('切到大衍后有变标注', row.innerHTML.includes('二变'), row.innerHTML);

api.state.method = 'coin';
api.renderStage();
eq('切回三钱同样清空', cells().map(c => c.textContent), ['', '', '']);
yes('切回三钱无蓍草样式', !row.className.includes('yarrow'), row.className);

/* ============ 3. 三钱摇一爻，画面要变 ============ */
(async () => {
  console.log('\n== 三钱摇卦 ==');
  api.state.method = 'coin';
  api.state.lines = []; api.state.slotsFilled = 0;
  api.renderStage();
  const before = cells().map(c => c.textContent);
  await api.onCast();
  const after = cells().map(c => c.textContent);
  yes('摇后圆盘出字或背', after.every(t => t === '字' || t === '背'), after);
  yes('摇后画面确实变了', JSON.stringify(after) !== JSON.stringify(before), { before, after });
  eq('三枚都有面向', after.length, 3);
  yes('结果行给出背数与爻数', /[0-3] 背 [0-3] 字 · [6789]/.test(coinres.innerHTML), coinres.innerHTML);
  eq('记下一爻', api.state.lines.length, 1);
  eq('槽位前进一格', api.state.slotsFilled, 1);
  const v = api.state.lines[0].v;
  yes('爻值为 6/7/8/9', [6, 7, 8, 9].includes(v), v);
  yes('背数对应爻值', api.state.lines[0].coins.filter(c => c === 'back').length === [6, 7, 8, 9].indexOf(v),
    { coins: api.state.lines[0].coins, v });
  yes('按钮切换到第二爻', /二 爻/.test(btn.textContent), btn.textContent);

  /* ============ 4. 大衍摇一爻，三变要逐个出现 ============ */
  console.log('\n== 大衍摇卦 ==');
  api.state.method = 'yarrow';
  api.state.lines = []; api.state.slotsFilled = 0;
  api.renderStage();
  eq('起摇前圆盘为空', cells().map(c => c.textContent), ['', '', '']);

  /* 每一变应该分别落笔，而不是一次性写完 */
  coinlog.length = 0;
  await api.onCast();
  const trail = coinlog.join('\u0001');
  yes('摇的过程逐变落笔', /揲蓍中/.test(trail) && trail.split('揲蓍中').length === 4, trail.split('\u0001'));
  yes('一变二变三变都有各自画面',
    ['一变 · 挂扐', '二变 · 挂扐', '三变 · 挂扐'].every(t => trail.includes(t)), coinlog);
  yes('三变之后才给最终结果', trail.indexOf('三变：') > trail.lastIndexOf('三变 · 挂扐'), coinlog);
  yes('结果行至少改写 6 次', coinlog.length >= 6, coinlog.length);
  const afterY = cells().map(c => c.textContent);
  yes('三变三个圆盘都有数', afterY.every(t => /^[0-9]$/.test(t)), afterY);
  yes('大衍结果行给出挂扐与余策', /三变：.*余策 \d+ ÷ 4 = [6789]/.test(coinres.innerHTML), coinres.innerHTML);
  yes('大衍结果行给出十八变进度', /第 3\/18 变/.test(coinres.innerHTML), coinres.innerHTML);
  eq('大衍记下一爻', api.state.lines.length, 1);
  const steps = api.state.lines[0].steps;
  eq('记下三变', steps.length, 3);
  eq('第一变起于 49 策', steps[0].n, 49);
  eq('挂扐首变二选一', [5, 9].includes(steps[0].gui), true);
  yes('后两变挂扐四或八', steps.slice(1).every(s => [4, 8].includes(s.gui)),
    steps.map(s => s.gui));
  eq('三变余策除以四即爻值', steps[2].rest / 4, api.state.lines[0].v);
  eq('余策与爻值一致', api.state.lines[0].v * 4, steps[2].rest);
  yes('爻值合法', [6, 7, 8, 9].includes(api.state.lines[0].v), api.state.lines[0].v);

  /* ============ 5. 大衍连摇六爻，结构与装卦要成立 ============ */
  console.log('\n== 大衍整卦 ==');
  api.state.method = 'yarrow';
  api.state.lines = []; api.state.slotsFilled = 0;
  api.renderStage();
  for (let k = 0; k < 6; k++) await api.onCast();
  eq('六爻齐', api.state.slotsFilled, 6);
  yes('六爻皆合法', api.state.lines.every(l => [6, 7, 8, 9].includes(l.v)),
    api.state.lines.map(l => l.v));
  yes('每爻都带三变', api.state.lines.every(l => l.steps && l.steps.length === 3));
  eq('六爻后按钮改为看卦象', btn.textContent, '看 卦 象');
  const c = api.buildCast(api.HEX[0], api.state.lines, new Date(2026, 11, 10, 15, 20));
  yes('整卦可装卦', !!c.gong && c.rows.length === 6, c.gong);

  /* ============ 5b. 逐变打出的数字必须当场算得对 ============ */
  console.log('\n== 逐变数字自洽 ==');
  {
    api.state.method = 'yarrow';
    api.state.lines = []; api.state.slotsFilled = 0;
    api.renderStage();
    coinlog.length = 0;
    await api.onCast();
    const raw = coinlog.join('');
    const st = api.state.lines[0].steps;
    const pat = /([一二三])变 · 挂扐 (\d+) 策<\/div><div class="n2">分二 (\d+) \/ (\d+)　揲余 (\d+) \/ (\d+)　余 (\d+)/g;
    const got = [...raw.matchAll(pat)].map(m => ({
      k: '一二三'.indexOf(m[1]), gui: +m[2], left: +m[3], right: +m[4],
      lr: +m[5], rr: +m[6], rest: +m[7]
    }));
    eq('三变都带完整算式', got.length, 3);
    let bad = [];
    got.forEach(g => {
      const step = st[g.k];
      if (g.left + g.right !== step.n - 1) bad.push('两堆之和应为 ' + (step.n - 1) + '，显示 ' + (g.left + g.right));
      if (g.lr !== (g.left % 4 || 4)) bad.push('左余与左堆不符');
      if (g.rr !== (g.right % 4 || 4)) bad.push('右余与右堆不符');
      if (g.gui !== 1 + g.lr + g.rr) bad.push('挂扐不等于 1+左余+右余');
      if (g.rest !== step.n - g.gui) bad.push('余策不等于策数减挂扐');
      if (g.gui !== step.gui) bad.push('圆盘数字与算式不符');
    });
    eq('算式自洽', bad, []);
    yes('三个圆盘数字与三变算式一致',
      got.every(g => String(g.gui) === String(st[g.k].gui)), got.map(g => g.gui));
  }

  /* ============ 5c. 画面变化度：分二比挂扐丰富得多 ============ */
  console.log('\n== 画面变化度 ==');
  {
    const pairs = new Set(), guis = new Set();
    for (let i = 0; i < 200; i++) {
      const st = api.yarrowStep(49);
      pairs.add(st.left + '/' + st.right);
      guis.add(st.gui);
    }
    yes('首变的分二有几十种', pairs.size > 40, pairs.size);
    yes('首变的挂扐只有两种', guis.size === 2, [...guis]);
    console.log('    200 次首变：分二出现 ' + pairs.size + ' 种，挂扐只有 ' + [...guis].sort().join('、') + ' 两种');
  }

  /* ============ 6. 分布不变量（三元验证不回归） ============ */
  console.log('\n== 揲蓍不变量 ==');
  let bad = [], dist = { 6: 0, 7: 0, 8: 0, 9: 0 };
  for (let i = 0; i < 3000; i++) {
    const r = api.tossYarrow();
    if (!(r.v in dist)) { bad.push(r.v); continue; }
    dist[r.v]++;
    const s = r.steps;
    if (s[0].n !== 49) bad.push('首变策数');
    if (![5, 9].includes(s[0].gui)) bad.push('首变挂扐');
    if (![4, 8].includes(s[1].gui) || ![4, 8].includes(s[2].gui)) bad.push('后变挂扐');
    if (s[1].n !== s[0].rest || s[2].n !== s[1].rest) bad.push('策数不接续');
    if (s[2].rest !== r.v * 4) bad.push('余策不符');
  }
  eq('3000 次三变结构全部合规', bad.slice(0, 3), []);
  yes('四象皆出现', Object.values(dist).every(n => n > 0), dist);
  console.log('    分布：' + Object.entries(dist).map(([k, n]) => k + ' ' + (n / 30).toFixed(1) + '%').join('  '));

  /* ============ 7. 三爻异步不串台 ============ */
  console.log('\n== 连续摇不串台 ==');
  api.state.method = 'coin';
  api.state.lines = []; api.state.slotsFilled = 0;
  api.renderStage();
  for (let k = 0; k < 6; k++) await api.onCast();
  eq('三钱六爻齐', api.state.slotsFilled, 6);
  yes('六爻都有铜钱面向', api.state.lines.every(l => l.coins && l.coins.length === 3));
  yes('背数与爻值逐爻相合',
    api.state.lines.every(l => l.coins.filter(x => x === 'back').length === [6, 7, 8, 9].indexOf(l.v)),
    api.state.lines.map(l => ({ v: l.v, b: l.coins.filter(x => x === 'back').length })));

  console.log('\n结果：' + ok + ' 通过 / ' + fail + ' 失败');
  process.exit(fail ? 1 : 0);
})();
