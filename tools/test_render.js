/* 用最小 DOM 桩执行页面全部脚本，验证渲染路径无运行时错误 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const all = scripts.join('\n');

const cache = new Map();
function makeEl(id) {
  const e = {
    _id: id, innerHTML: '', textContent: '', value: '', disabled: false,
    dataset: {}, style: {}, scrollTop: 0, onclick: null, oninput: null,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    querySelector: () => makeEl('sub'),
    querySelectorAll: () => [],
    addEventListener() {},
    appendChild() {},
  };
  return e;
}
function get(sel) {
  if (!cache.has(sel)) cache.set(sel, makeEl(sel));
  return cache.get(sel);
}

global.document = {
  querySelector: get,
  querySelectorAll: () => [],
  addEventListener() {},
  getElementById: id => get('#' + id),
};
global.window = { innerWidth: 1440, scrollTo() {}, addEventListener() {} };
global.localStorage = {
  _s: {},
  getItem(k) { return k in this._s ? this._s[k] : null; },
  setItem(k, v) { this._s[k] = String(v); },
};
global.crypto = require('crypto').webcrypto;

let ok = 0, fail = 0;
function chk(name, cond, extra) {
  if (cond) { ok++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? '\n         ' + extra : '')); }
}

const runner = new Function(all + '\nreturn {showResult, state, renderHist, saveRecord, HEX, buildCast, BY_NAME};');
const api = runner();

console.log('\n== 装卦核对：水火既济（坎宫水·世三）==');
const jj = api.buildCast(api.BY_NAME['既济'], [{v:7},{v:7},{v:7},{v:7},{v:7},{v:7}], new Date(2026, 11, 10, 15, 0));
chk('卦宫坎·水', jj.gong.gong === '坎' && jj.gong.wx === '水');
chk('世三 应六', [jj.rows.filter(r=>r.isShi)[0].pos, jj.rows.filter(r=>r.isYing)[0].pos].join() === '3,6');
chk('纳甲自下而上', jj.rows.map(r=>r.gan+r.zhi).join(' ') === '己卯 己丑 己亥 戊申 戊戌 戊子');
chk('六亲正确', jj.rows.map(r=>r.lq).join() === '子孙,官鬼,兄弟,父母,官鬼,兄弟');
chk('伏神妻财在三位戊午', jj.rows[2].fu && jj.rows[2].fu.lq === '妻财' && jj.rows[2].fu.gan + jj.rows[2].fu.zhi === '戊午');

console.log('\n== 渲染：普通卦（二三爻动，既济）==');
api.state.question = '接受 A 公司 offer，还是留在现职？';
api.state.baseline = '三个月后回看收入与项目核心度';
api.state.day = new Date(2026, 11, 10, 15, 20);
api.state.ts = api.state.day.getTime();
api.state.lines = [{ v: 7 }, { v: 8 }, { v: 9 }, { v: 6 }, { v: 7 }, { v: 8 }];
api.showResult();
let out = get('#result-body').innerHTML;

chk('无 undefined / NaN 泄漏', !/undefined|NaN/.test(out), (out.match(/.{40}(undefined|NaN).{40}/) || [])[0]);
chk('含本卦「水火既济」', out.includes('水火既济'));
chk('标出二爻动规则', out.includes('二爻动'));
chk('含六爻表', out.includes('纳甲装卦') && out.includes('旬空'));
chk('含世应标签', out.includes('>世<') && out.includes('>应<'));
chk('含伏神或六亲', out.includes('六亲'));
chk('含日辰戊午', out.includes('戊午'));
chk('含月建子', out.includes('月建'));
chk('四段俱全', ['卦象', '经文', '纳甲装卦', '我的对照'].every(s => out.includes(s)));

console.log('\n== 渲染：六爻全动（乾）==');
api.state.lines = [{ v: 9 }, { v: 9 }, { v: 9 }, { v: 9 }, { v: 9 }, { v: 9 }];
api.showResult();
out = get('#result-body').innerHTML;
chk('走「乾 · 用九」例外', out.includes('用九'));
chk('读到「见群龙无首」', out.includes('见群龙无首'));
chk('无 undefined', !/undefined/.test(out));

console.log('\n== 渲染：六爻全动（坤）==');
api.state.lines = [{ v: 6 }, { v: 6 }, { v: 6 }, { v: 6 }, { v: 6 }, { v: 6 }];
api.showResult();
out = get('#result-body').innerHTML;
chk('走「坤 · 用六」例外', out.includes('用六'));
chk('读到「利永贞」', out.includes('利永贞'));

console.log('\n== 渲染：静卦（无动爻）==');
api.state.lines = [{ v: 7 }, { v: 8 }, { v: 7 }, { v: 8 }, { v: 7 }, { v: 8 }];
api.showResult();
out = get('#result-body').innerHTML;
chk('六爻皆静', out.includes('六爻皆静'));
chk('读本卦卦辞', out.includes('卦辞'));
chk('无 undefined', !/undefined/.test(out));

console.log('\n== 全 64 卦 × 全动/静 渲染不报错 ==');
let bad = 0;
for (const h of api.HEX) {
  // 由卦的二进制构造对应的六爻值
  const bin = h.bin.split('').map(Number);
  for (const mode of ['static', 'allmove']) {
    api.state.lines = bin.map(b => ({ v: mode === 'static' ? (b ? 7 : 8) : (b ? 9 : 6) }));
    try {
      api.showResult();
      const o = get('#result-body').innerHTML;
      if (/undefined|NaN/.test(o) || !o.includes(h.fullName)) { bad++; console.log('   异常：' + h.fullName + ' ' + mode); }
    } catch (e) {
      bad++; console.log('   报错：' + h.fullName + ' ' + mode + ' → ' + e.message);
    }
  }
}
chk('128 次渲染全部正常', bad === 0, '异常 ' + bad + ' 次');

console.log('\n结果：' + ok + ' 通过 / ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
