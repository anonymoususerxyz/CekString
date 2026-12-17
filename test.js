'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {check, signature, describe, InputError, LIMIT} = require('./cekstring');
const ex = require('./examples.json');

const xml = s => '<resources>\n' + s + '\n</resources>';
const str = (s, attrs = '') => '<string name="test" ' + attrs + '>' + s + '</string>';
const run = (a,b) => check(xml(a), xml(b));
const codes = (a,b) => run(a,b).issues.map(x => x.code);
const plural = text => '<plurals name="books">' + text + '</plurals>';
const item = (quantity,text) => '<item quantity="' + quantity + '">' + text + '</item>';
const array = text => '<string-array name="menu">' + text + '</string-array>';

test('the demo identifies three independent actions at the right lines', () => {
  const result = check(ex.source, ex.translation);
  assert.deepEqual(result.stats, {total:6, present:5, errors:2, warnings:1});
  assert.deepEqual(result.issues.map(i => [i.code,i.side,i.line]), [
    ['format','target',3], ['empty','target',6], ['missing','source',5]
  ]);
  for (const issue of result.issues) assert.ok(describe(issue));
  assert.equal(check(ex.source, ex.clean).issues.length, 0);
});
test('compares by name, including the item alias and styling', () => {
  const a = str('<b>%s</b>') + '<string name="next">Next</string>';
  const b = '<string name="next">Lanjut</string><item type="string" name="test"><i>%1$s</i></item>';
  assert.deepEqual(codes(a,b), []);
});
test('handles CDATA, escaped ampersands, XLIFF and comments', () => {
  const a = str('<xliff:g id="count">%1$d</xliff:g> &amp; <!-- %s --> %2$s');
  assert.deepEqual(codes(a,str('<![CDATA[%2$s & %1$d]]>')), []);
});
test('honors non-translatable entries and flags unexpected copies', () => {
  const fixed = str('GPS','translatable="false"');
  assert.equal(run(fixed,'').stats.total, 0);
  assert.deepEqual(codes(fixed, str('GPS')), ['locked']);
});
test('distinguishes extra and missing keys from a duplicate', () => {
  const b = '<string name="other">Hai</string>';
  assert.deepEqual(codes(str('Hi'),b+b), ['duplicate','missing','extra']);
});
test('uses a Map even for prototype-like resource names', () => {
  assert.equal(run('<string name="__proto__">X</string>', '').issues[0].key,'string/__proto__');
});
test('CRLF, unicode, leading BOM and multiline tags preserve line numbers', () => {
  const b = '\uFEFF<resources>\r\n<!-- 🚙 -->\r\n<string\r\n name="test"> </string>\r\n</resources>';
  assert.equal(check(xml(str('X')),b).issues[0].line,3);
});
test('compares array counts and individual positions', () => {
  const a = array('<item>%d</item><item>GPS</item>');
  const b = array('<item>%s</item>');
  assert.deepEqual(codes(a,b), ['count','format']);
  assert.equal(run(a,b).issues[1].key,'string-array/menu[0]');
});
test('does not demand English plural forms from Indonesian', () => {
  const other = item('other','%d files');
  assert.deepEqual(codes(plural(item('one','%d file')+other), plural(item('other','%1$d berkas'))), []);
});
test('new plural categories are compared against other', () => {
  const other = item('other','%d files');
  assert.deepEqual(codes(plural(other), plural(item('few','%s files')+other)), ['format']);
});
test('detects missing other and duplicate quantity', () => {
  const one = item('one','Book');
  assert.deepEqual(codes(plural(item('other','Books')),plural(one+one)), ['duplicate','other']);
});
test('ignores %% and %n, supports relative indexes, width and dates', () => {
  assert.deepEqual(signature('%1$02d %<x %s %% %n %2$tY %2$tm %3$.1f'), ['%1$d','%1$s','%1$x','%2$tY','%2$tm','%3$f']);
  assert.deepEqual(signature('100% charge'), []);
});
test('accepts indexed reordering, detects missing and repeated arguments', () => {
  assert.deepEqual(codes(str('%1$s %2$d'),str('%2$d %1$s')), []);
  assert.deepEqual(codes(str('%1$s %2$d'),str('%2$d')), ['format']);
  assert.deepEqual(codes(str('%1$s'),str('%1$s %1$s')), ['format']);
});
test('supports formatted=false in the original', () => {
  assert.deepEqual(codes(str('%s','formatted="false"'),str('teks')), []);
});
test('a target cannot suppress a missing argument via formatted=false', () => {
  assert.deepEqual(codes(str('%d'),str('tiga','formatted="false"')), ['format']);
});
test('empty strings generate one diagnostic, even when formatted', () => {
  assert.deepEqual(codes(str('%s'),str('  ')), ['empty']);
  assert.deepEqual(codes(str(''),str('')), []);
});
test('reports source problems separately from translation problems', () => {
  assert.throws(() => check('<wrong/>',ex.clean),e=> e instanceof InputError && e.side === 'source');
  assert.throws(() => check(ex.source, '<resources>\n</oops>'),e=>e.side === 'target' && e.line === 2);
});
for (const [name, input] of Object.entries({
  'empty file':'',
  'wrong root':'<strings/>',
  'multiple roots': '<resources/><resources/>',
  'missing name':xml('<string>?</string>'),
  'unknown XML entity':xml(str('&nbsp;')),
  'unsupported encoding':'<?xml version="1.0" encoding="UTF-16"?>'+xml(str('x')),
  'unknown plural quantity':xml(plural(item('manyy','X'))),
  'a DTD':'<!DOCTYPE resources [<!ENTITY t "hi">]>'+xml(str('&t;')),
  'invalid control character':xml(str('\u0000')),
  'deep input':xml(str('<b>'.repeat(70) + 'x' + '</b>'.repeat(70))),
  'oversize input':'x'.repeat(LIMIT+1)
})) test('rejects ' + name, () => assert.throws(() => check(ex.source,input),InputError));
test('ignores non-string resources in mixed XML', () => {
  assert.deepEqual(codes(str('hello')+'<color name="ink">#222</color>',str('halo')),[]);
});
test('CLI works outside its installation directory and reports all exit codes', t => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(),'cekstring-'));
  t.after(() => fs.rmSync(cwd, {recursive:true,force:true}));
  const call = (...args) => spawnSync(process.execPath,[path.join(__dirname,'cli.js'),...args],{cwd,encoding:'utf8'});
  fs.writeFileSync(path.join(cwd,'a.xml'),ex.source);
  fs.writeFileSync(path.join(cwd,'b.xml'),'<resources/>');
  fs.writeFileSync(path.join(cwd,'bad.xml'),Buffer.from([255,254]));
  assert.equal(call('a.xml','b.xml').status,0);
  assert.equal(call('--strict','a.xml','b.xml').status,1);
  assert.equal(call('a.xml','missing.xml').status,2);
  assert.equal(call('a.xml','bad.xml').status,2);
  assert.equal(call('--unknown').status,2);
  assert.equal(call('--help').status,0);
  const demo = call('--demo','--json');
  assert.equal(demo.status,1);
  assert.deepEqual(JSON.parse(demo.stdout),check(ex.source,ex.translation));
  assert.equal(JSON.parse(call('--json','missing','b.xml').stdout).error.side,'source');
});
