'use strict';
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.resolve(__dirname,name),'utf8').trim();
const notices = read('LICENSE') + '\n\nsax-js 1.6.1\n' + read(path.join(path.dirname(require.resolve('sax/package.json')),'LICENSE.md'));
const scripts = [
  '/*\n' + notices + '\n*/',
  // Keep HTML comment markers in parser comments out of the HTML tokenizer.
  read(require.resolve('sax')).replace(/<!--/g, '< !--'),
  read('cekstring.js'),
  'const samples = ' + JSON.stringify(require('./examples.json')).replace(/</g,'\\u003c') + ';',
  read('app.js')
].join('\n;\n');
if (/<\/script/i.test(scripts)) throw Error('Unsafe closing script tag in bundle');
const html = read('app.html').replace('/*STYLES*/', () => read('style.css')).replace('/*BUNDLE*/', () => scripts);
const dist = path.join(__dirname,'dist');
fs.mkdirSync(dist,{recursive:true});
fs.writeFileSync(path.join(dist,'CekString.html'),html+'\n');
console.log('Built dist/CekString.html (' + Buffer.byteLength(html+'\n') + ' bytes)');
