/* 随机性诊断：不是「我觉得」，是拿数字说话。
   检验项：
   1. 底层 randInt 的均匀性（卡方）
   2. 三钱法四象分布 vs 理论
   3. 大衍法四象分布 vs 理论，以及每一变挂扐的分布
   4. 相邻两爻相同率（「怎么老是同一个」的直接来源）
   5. 整卦重复率 vs 生日问题理论值
   6. 六爻内部的独立性（有没有串台/被前一次影响）
   7. 大衍「画面」的重复率——圆盘上显示的那三个数字，有多少种、哪种最常见
   用法：node tools/diag_random.js */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const s = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n');

const mk = () => ({
  innerHTML: '', textContent: '', className: '', dataset: {}, style: {}, disabled: false,
  onclick: null, oninput: null,
  classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
  querySelector: mk, querySelectorAll: () => [], addEventListener() {}, appendChild() {}
});
const objs = new Map();
const el = k => { if (!objs.has(k)) objs.set(k, mk()); return objs.get(k); };
global.document = {
  querySelector: el, querySelectorAll: () => [], getElementById: i => el('#' + i),
  addEventListener() {}, createElement: mk, body: mk()
};
global.window = { innerWidth: 1440, scrollTo() {}, addEventListener() {} };
global.localStorage = { _s: {}, getItem() { return null; }, setItem() {} };
global.crypto = require('crypto').webcrypto;

const api = new Function(s + `
  return {randInt, tossCoins, tossYarrow, yarrowStep, HEX, buildCast};
`)();

const N = 400000;

function chi2(obs, exp) {
  let x = 0;
  for (let i = 0; i < obs.length; i++) x += (obs[i] - exp[i]) ** 2 / exp[i];
  return x;
}
function Phi(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const p = d * t * (1.330274 * t ** 4 - 1.821256 * t ** 3 + 1.781478 * t ** 2 - 0.356538 * t + 0.319382);
  return z > 0 ? 1 - p : p;
}
/* Wilson–Hilferty 近似：把卡方换成标准正态 */
function chi2p(x, df) {
  const z = (Math.cbrt(x / df) - (1 - 2 / (9 * df))) / Math.sqrt(2 / (9 * df));
  return 1 - Phi(z);
}
function verdict(x, df) {
  const p = chi2p(x, df);
  return '卡方 ' + x.toFixed(2) + '  df=' + df + '  p=' + p.toFixed(3) + '  ' + (p > 0.05 ? '通过' : '不通过');
}

console.log('样本量：' + N.toLocaleString() + ' 次\n');

/* ---------- 1. randInt 均匀性 ---------- */
console.log('== 1. 底层随机源 randInt ==');
for (const n of [2, 4, 47]) {
  const c = new Array(n).fill(0);
  for (let i = 0; i < N; i++) c[api.randInt(n)]++;
  const exp = new Array(n).fill(N / n);
  console.log(`  randInt(${n})  ` + verdict(chi2(c, exp), n - 1));
}

/* ---------- 2. 三钱法 ---------- */
console.log('\n== 2. 三钱法四象 ==');
{
  const c = { 6: 0, 7: 0, 8: 0, 9: 0 };
  for (let i = 0; i < N; i++) c[api.tossCoins().v]++;
  const theo = { 6: 1 / 8, 7: 3 / 8, 8: 3 / 8, 9: 1 / 8 };
  const obs = [6, 7, 8, 9].map(k => c[k]);
  const exp = [6, 7, 8, 9].map(k => N * theo[k]);
  const x2 = chi2(obs, exp);
  for (const k of [6, 7, 8, 9]) {
    console.log(`  ${k} ${['老阴', '少阳', '少阴', '老阳'][k - 6]}  ${(c[k] / N * 100).toFixed(3)}%  理论 ${(theo[k] * 100).toFixed(2)}%`);
  }
  console.log('  ' + verdict(x2, 3));
}

/* ---------- 3. 大衍法 ---------- */
console.log('\n== 3. 大衍法四象 ==');
{
  const c = { 6: 0, 7: 0, 8: 0, 9: 0 };
  const gui = { 1: { 5: 0, 9: 0 }, 2: { 4: 0, 8: 0 }, 3: { 4: 0, 8: 0 } };
  for (let i = 0; i < N; i++) {
    const r = api.tossYarrow();
    c[r.v]++;
    r.steps.forEach((st, k) => { gui[k + 1][st.gui]++; });
  }
  const theo = { 6: 1 / 16, 7: 5 / 16, 8: 7 / 16, 9: 3 / 16 };
  const obs = [6, 7, 8, 9].map(k => c[k]);
  const exp = [6, 7, 8, 9].map(k => N * theo[k]);
  const x2 = chi2(obs, exp);
  for (const k of [6, 7, 8, 9]) {
    console.log(`  ${k} ${['老阴', '少阳', '少阴', '老阳'][k - 6]}  ${(c[k] / N * 100).toFixed(2)}%  经典理论 ${(theo[k] * 100).toFixed(2)}%`);
  }
  console.log('  ' + verdict(x2, 3) + '（与教科书模型）');
  console.log('  各变挂扐分布（经典模型：首变 5 占 3/4、9 占 1/4；后两变 4/8 各半）');
  for (const k of [1, 2, 3]) {
    const t = gui[k];
    const tot = t[5] ? t[5] + t[9] : t[4] + t[8];
    const [a, b] = t[5] ? [5, 9] : [4, 8];
    console.log(`    第${k}变：${a} ${(t[a] / tot * 100).toFixed(2)}%   ${b} ${(t[b] / tot * 100).toFixed(2)}%`);
  }
}

/* ---------- 4. 相邻两爻相同率 ---------- */
console.log('\n== 4. 相邻两爻相同率（「怎么老是同一个」的直接来源） ==');
{
  const run = (gen) => {
    let same = 0, tot = 0;
    for (let i = 0; i < 40000; i++) {
      let prev = null;
      for (let k = 0; k < 6; k++) {
        const v = gen();
        if (prev !== null) { tot++; if (v === prev) same++; }
        prev = v;
      }
    }
    return same / tot;
  };
  const coinRate = run(() => api.tossCoins().v);
  const yarrowRate = run(() => api.tossYarrow().v);
  /* 理论：iid 下 P(相同) = Σ p_i² */
  const c2 = [1 / 8, 3 / 8, 3 / 8, 1 / 8].reduce((a, p) => a + p * p, 0);
  const y2 = [1 / 16, 5 / 16, 7 / 16, 3 / 16].reduce((a, p) => a + p * p, 0);
  console.log(`  三钱法 实测 ${(coinRate * 100).toFixed(2)}%   理论 ${(c2 * 100).toFixed(2)}%`);
  console.log(`  大衍法 实测 ${(yarrowRate * 100).toFixed(2)}%   理论 ${(y2 * 100).toFixed(2)}%`);
  console.log('  → 这不是 bug：四象本来就不等概率，三次里就有一次连着一样。');
}

/* ---------- 5. 整卦重复率 ---------- */
console.log('\n== 5. 整卦（六爻）重复率 ==');
{
  const N2 = 600000;
  const freq = new Map();
  for (let i = 0; i < N2; i++) {
    const key = Array.from({ length: 6 }, () => api.tossYarrow().v).join('');
    freq.set(key, (freq.get(key) || 0) + 1);
  }
  /* P(两次相同) = Σ p_i²，用频率平方和估计；不能数「是否见过」，
     样本一大每个键都见过，那个数会趋近 100%。 */
  let pSame = 0;
  for (const n of freq.values()) pSame += (n / N2) ** 2;
  console.log(`  样本内出现过 ${freq.size} / 4096 种六爻组合`);
  console.log(`  大衍法：任意起两次，六爻完全相同的概率 ≈ ${(pSame * 100).toFixed(4)}%  （约 1/${Math.round(1 / pSame)}）`);
  console.log(`  起 10 卦，至少撞一次的概率 ≈ ${((1 - Math.pow(1 - pSame, 45)) * 100).toFixed(1)}%`);
  console.log(`  起 30 卦，至少撞一次的概率 ≈ ${((1 - Math.pow(1 - pSame, 435)) * 100).toFixed(1)}%`);
  console.log('  → 撞卦是生日问题，不是随机源有问题。');
}

/* ---------- 6. 独立性 ---------- */
console.log('\n== 6. 六爻独立性（有没有被上一次影响 / 串台） ==');
{
  /* 位置 1..6 的四象分布是否一致；若实现里有残留状态，位置间会有系统性差异 */
  const pos = Array.from({ length: 6 }, () => ({ 6: 0, 7: 0, 8: 0, 9: 0 }));
  for (let i = 0; i < 30000; i++) {
    for (let k = 0; k < 6; k++) pos[k][api.tossYarrow().v]++;
  }
  /* 基准要用同一批抽样里的总体占比，不能拿经典理论 18.75% 当基准——
     本次模拟本身就偏 21%，拿理论比会把「整体偏移」误判成「位置偏差」。 */
  const tot = { 6: 0, 7: 0, 8: 0, 9: 0 };
  for (let k = 0; k < 6; k++) for (const v in tot) tot[v] += pos[k][v];
  const all = Object.values(tot).reduce((a, b) => a + b, 0);
  let worst = 0, worstAt = 0;
  for (let k = 0; k < 6; k++) {
    const n = Object.values(pos[k]).reduce((a, b) => a + b, 0);
    for (const v of ['6', '7', '8', '9']) {
      const d = Math.abs(pos[k][v] / n - tot[v] / all) * 100;
      if (d > worst) { worst = d; worstAt = k + 1; }
    }
  }
  const se = Math.sqrt(0.25 / 30000) * 100;
  console.log(`  六个位置与总体占比的最大偏离 ${worst.toFixed(2)} 个百分点（第 ${worstAt} 爻）`);
  console.log(`  30,000 样本下单项标准误约 ${se.toFixed(2)} 个百分点 → ${worst < se * 3 ? '在噪声范围内，无位置偏差' : '超出噪声，存在位置偏差'}`);
}

/* ---------- 7. 大衍「画面」有多少种 ---------- */
console.log('\n== 7. 大衍圆盘上那三个数字的组合 ==');
{
  const c = new Map();
  const N3 = 200000;
  for (let i = 0; i < N3; i++) {
    const r = api.tossYarrow();
    const key = r.steps.map(x => x.gui).join('-');
    c.set(key, (c.get(key) || 0) + 1);
  }
  const list = [...c.entries()].sort((a, b) => b[1] - a[1]);
  console.log(`  一共只有 ${list.length} 种组合：`);
  for (const [k, n] of list) console.log(`    ${k}  ${(n / N3 * 100).toFixed(2)}%`);
  const top = list[0];
  console.log(`  最常见的一种占 ${(top[1] / N3 * 100).toFixed(1)}%，起六爻至少碰上它一次的概率约 ${((1 - Math.pow(1 - top[1] / N3, 6)) * 100).toFixed(0)}%`);
  console.log('  → 画面熵太低，这才是「看着总一样」的主因。');
}
