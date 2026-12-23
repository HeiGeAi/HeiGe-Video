import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import {parseSrt} from '../lib/project.mjs';

// Execute the renderer's actual exported TypeScript function, not a test copy.
const rendererSource = fs.readFileSync(new URL('../src/motion.ts', import.meta.url), 'utf8');
const compiledRenderer = ts.transpileModule(rendererSource, {
  compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022},
}).outputText.replace('../lib/captions.mjs', new URL('../lib/captions.mjs', import.meta.url).href);
const {captionText} = await import(`data:text/javascript;base64,${Buffer.from(compiledRenderer).toString('base64')}`);

const examples = [
  {name: 'two leading decimals with opposite signs', input: '利率 .5%，变化 -.5%。', expected: '利率 .5%变化 -.5%'},
  {name: 'signed fullwidth leading decimals', input: '变化－．５％，增量＋．３％。', expected: '变化－．５％增量＋．３％'},
  {name: 'spaced negative number', input: '温度- 2.5度。', expected: '温度- 2.5度'},
  {name: 'negative fractional bounds', input: '区间-.5 – −.1。', expected: '区间-.5 – −.1'},
  {name: 'temperature bounds', input: '气温10℃–20℃。', expected: '气温10℃–20℃'},
  {name: 'mass bounds', input: '重量1kg–2kg。', expected: '重量1kg–2kg'},
  {name: 'Chinese quantities', input: '规模1万–2万。', expected: '规模1万–2万'},
  {name: 'spaced units and fractional bounds', input: '读数．５ kg — ．８ kg。', expected: '读数．５ kg — ．８ kg'},
  {name: 'punctuation after units in prose', input: '重2kg——真重！', expected: '重2kg真重'},
  {name: 'range, model and per mille together', input: '区间1–2，型号A-20，读数3.5‰。', expected: '区间1–2型号A-20读数3.5‰'},
  {name: 'fullwidth endpoints and per ten thousand', input: '范围１—２，约３．５‱。', expected: '范围１—２约３．５‱'},
  {name: 'nonbreaking and figure dashes', input: '1‑2、３‒４。', expected: '1‑2、３‒４'},
  {name: 'wave dash and mixed percentages', input: '１〜2，３％–４％。', expected: '１〜2，３％–４％'},
  {name: 'spaced ranges and signed bounds', input: '温度-3 – -1度，1 – 2‰。', expected: '温度-3 – -1度1 – 2‰'},
  {name: 'a prose dash is still punctuation', input: '出发——去北京！', expected: '出发去北京'},
  {name: 'fullwidth decimal and percent', input: '读数１２．５％。', expected: '读数１２．５％'},
  {name: 'fullwidth negative decimal beside Chinese', input: '温度－２．５度。', expected: '温度－２．５度'},
  {name: 'fullwidth numeric ratio', input: '比例３：２。', expected: '比例３：２'},
  {name: 'fullwidth fraction', input: '取值３／２。', expected: '取值３／２'},
  {name: 'mixed-width decimal notation', input: '读数１2．５%，比例３:2。', expected: '读数１2．５%比例３:2'},
  {name: 'ASCII negative decimal beside Chinese', input: '温度-2.5度。', expected: '温度-2.5度'},
  {name: 'numeric range retains its separator', input: '区间1-2。', expected: '区间1-2'},
  {name: 'mathematical minus and plus keep their original glyphs', input: '温度−２．５度，增量＋２。', expected: '温度−２．５度增量＋２'},
  {name: 'already-supported ASCII numeric notation', input: '读数 12.5% 比例 3:2 和 -2.5。', expected: '读数 12.5% 比例 3:2 和 -2.5'},
  {name: 'percent unit after a parenthesized number', input: '比例(2.5)%。', expected: '比例2.5%'},
  {name: 'fullwidth percent unit after a fullwidth parenthesized number', input: '比例（１２．５）％。', expected: '比例１２．５％'},
  {name: 'percent unit separated from its number by whitespace', input: '比例12.5 %。', expected: '比例12.5 %'},
  {name: 'classification never normalizes the displayed copy', input: '品牌ＡＩ与①的读数１２．５％。', expected: '品牌ＡＩ与①的读数１２．５％'},
  {name: 'ordinary punctuation is still removed', input: '你好，世界！今天（见面）。', expected: '你好世界今天见面'},
  {name: 'multiline numeric cue preserves the line break', input: '温度－２．５度！\n比例３：２。', expected: '温度－２．５度\n比例３：２'},
];

const cue = copy => `1\n00:00:00,123 --> 00:00:02,345\n${copy}\n`;
for (const example of examples) {
  test(`SRT parser preserves number meaning: ${example.name}`, () => {
    const parsed = parseSrt(cue(example.input), 3);
    assert.deepEqual(parsed.issues.errors, []);
    assert.deepEqual(parsed.captions, [{start: .123, end: 2.345, text: example.expected}]);
  });
  test(`actual renderer captionText preserves number meaning: ${example.name}`, () => {
    assert.equal(captionText(example.input), example.expected);
  });
  test(`parser-to-renderer cleanup retains the same numeric cue: ${example.name}`, () => {
    const parsed = parseSrt(cue(example.input), 3);
    assert.deepEqual(parsed.issues.errors, []);
    assert.equal(captionText(parsed.captions[0].text), example.expected);
  });
}

test('ambiguous punctuation between numbers is left visible for review, never fused', () => {
  const input = '核对第1、2项，读数１，２３４。';
  const expected = '核对第1、2项读数１，２３４';
  const parsed = parseSrt(cue(input), 3);
  assert.deepEqual(parsed.issues.errors, []);
  assert.equal(parsed.captions[0].text, expected);
  assert.equal(captionText(input), expected);
  assert.equal(captionText(parsed.captions[0].text), expected);
  assert.equal(parsed.issues.warnings.length, 1);
  assert.equal(parsed.issues.warnings[0].path, 'srt[0]');
  assert.match(parsed.issues.warnings[0].message, /复核/);
});

test('typeset spacing around range marks does not remove the mark', () => {
  const text = '范围１\u2009–\u2009２‰';
  const parsed = parseSrt(cue(text), 3);
  assert.equal(parsed.captions[0].text, text);
  assert.equal(captionText(text), text);
  assert.deepEqual(parsed.issues.warnings, []);
});

test('comparisons and technical names survive SRT parsing and rendering', () => {
  const input = 'x < 10 且 y > 5，使用 heige-image、Node.js 和 UTF-8。';
  const expected = 'x < 10 且 y > 5使用 heige-image Node.js 和 UTF-8';
  const parsed = parseSrt(cue(input), 3);
  assert.deepEqual(parsed.issues.errors, []);
  assert.equal(parsed.captions[0].text, expected);
  assert.equal(captionText(input), expected);
  assert.equal(captionText(parsed.captions[0].text), expected);
});

test('style markup is rejected before punctuation cleanup can hide it', () => {
  for (const text of ['<b>重点</b>', '<FONT color="red">标题</FONT>', '上行<br/>下行', '{\\an8}标题']) {
    const parsed = parseSrt(cue(text), 3);
    assert.ok(parsed.issues.errors.some(e => e.message.includes('样式')), text);
  }
});

test('a second clock without a blank separator must not become caption text', () => {
  for (const sequence of ['', '2\n']) {
    const parsed = parseSrt(cue('第一句\n' + sequence + '00:00:02,400 --> 00:00:03,000\n第二句'), 3);
    assert.ok(parsed.issues.errors.some(e => e.path === 'srt[0]' && e.message.includes('空行')));
    assert.ok(!parsed.captions.some(c => c.text.includes('00:00')));
  }
  const ok = parseSrt(cue('第一行\n第二行') + ' \n \n2\n00:00:02,400 --> 00:00:03,000\n第三行', 3);
  assert.deepEqual(ok.issues.errors, []);
  assert.deepEqual(ok.captions.map(c => c.text), ['第一行\n第二行', '第三行']);
});

test('a clock must not overflow to an infinite timestamp', () => {
  const parsed = parseSrt('00:00:00,000 --> ' + '9'.repeat(320) + ':00:00,000\n第一句');
  assert.ok(parsed.issues.errors.length);
  assert.deepEqual(parsed.captions, []);
});
