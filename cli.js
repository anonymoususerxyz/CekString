#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const {check, InputError, LIMIT, titles, describe} = require('./cekstring');
const usage = [
  'cekstring [--json] [--strict] source.xml translation.xml',
  'cekstring --demo [--json]',
  'Exit 0: passed, 1: findings, 2: invalid arguments, file or XML.'
].join('\n');

function read(path, side) {
  try {
    const stat = fs.statSync(path);
    if (!stat.isFile()) throw new Error('Pilih berkas biasa.');
    if (stat.size > LIMIT) throw new Error('Batas ukuran 2 MiB.');
    return new TextDecoder('utf-8', {fatal:true}).decode(fs.readFileSync(path));
  } catch (e) {
    throw new InputError(side, 1, e.code || e.message);
  }
}

function run(args) {
  if (args.includes('--help') || args.includes('-h')) {
    console.log(usage);
    return 0;
  }
  const json = args.includes('--json');
  const demo = args.includes('--demo');
  const files = args.filter(arg => !['--demo', '--json', '--strict'].includes(arg));
  try {
    if (files.some(path => path.startsWith('-')) || files.length !== (demo ? 0 : 2))
      throw new InputError('cli', 0, usage);
    const sample = demo && require('./examples.json');
    const report = demo ? check(sample.source, sample.translation)
      : check(read(files[0], 'source'), read(files[1], 'target'));
    const {total, present, errors, warnings} = report.stats;
    if (json) console.log(JSON.stringify(report, null, 2));
    else {
      for (const issue of report.issues) {
        console.log([issue.side + ':' + issue.line, issue.severity, issue.key,
          titles[issue.code] + '.', describe(issue)].join(' '));
      }
      console.log(present + '/' + total + ' kunci ditemukan, ' + errors + ' kesalahan, ' + warnings + ' peringatan.');
    }
    return errors || (warnings && args.includes('--strict')) ? 1 : 0;
  } catch (err) {
    if (!(err instanceof InputError)) throw err;
    const {side, line, message} = err;
    if (json) console.log(JSON.stringify({error: {side, line, message}}));
    else console.error(side + ':' + line + ' ' + message);
    return 2;
  }
}
process.exitCode = run(process.argv.slice(2));
