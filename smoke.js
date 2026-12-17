'use strict';
// Run after npm run build. Uses an existing Chrome installation.
const {chromium} = require('playwright-core');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const sample = require('./examples.json');

async function verify(browser,width,height) {
  const page = await browser.newPage({viewport:{width,height},isMobile:width<760,hasTouch:width<760});
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type()==='error') errors.push(msg.text()); });
  page.on('request', req => { if (/^https?:/.test(req.url())) errors.push(req.url()); });
  await page.goto(pathToFileURL(path.resolve(__dirname,'dist/CekString.html')).href);
  const $ = css => page.locator(css);
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(()=>document.body.scrollWidth <= innerWidth),true);
  assert.equal(await $('#list li').count(),3);
  await $('[data-filter="warning"]').click();
  assert.equal(await $('#list li').count(),1);
  await $('[data-filter="all"]').click();
  await $('#query').fill('BATTERY');
  assert.equal(await $('#list li').count(),1);
  await $('#list button').first().click();
  assert.match(await $('#target').evaluate(t=>t.value.substring(t.selectionStart,t.selectionEnd)),/name="battery"/);
  await $('#demo').click();
  assert.equal(await $('#all').innerText(),'0');
  assert.equal(await $('#ratio').innerText(),'100%');
  await $('#clear').click();
  assert.equal(await $('#target').inputValue(),'');
  await $('#undo').click();
  await $('#run').click();
  assert.equal(await $('#all').innerText(),'0');
  await $('#swapFiles').click();
  assert.match(await $('#source').inputValue(),/Baterai/);
  await $('#help').click();
  assert.ok(await $('#guide').isVisible());
  await $('#close').click();
  await $('#source').fill('<wrong/>');
  await $('#run').click();
  assert.match(await $('#problem').innerText(),/Sumber/);
  assert.ok(await $('#results').isHidden());
  for (const [side,xml] of [['source',sample.source],['target',sample.clean]]) {
    const picker = page.waitForEvent('filechooser');
    await $('[data-pick="' + side + '"]').click();
    await (await picker).setFiles({name:side+'.xml',mimeType:'text/xml',buffer:Buffer.from(xml)});
    await page.waitForFunction(s => document.getElementById('name-'+s).textContent===s+'.xml',side);
  }
  await $('#run').click();
  const download = page.waitForEvent('download');
  await $('#export').click();
  const json = fs.readFileSync(await (await download).path(),'utf8');
  assert.deepEqual(JSON.parse(json).stats,{total:6,present:6,errors:0,warnings:0});
  const many = Array.from({length:105}, (_,i)=>'<string name="n'+i+'">OK</string>').join('\n');
  await $('#source').fill('<resources>'+many+'</resources>');
  await $('#target').fill('<resources/>');
  assert.ok(await $('#results').isHidden());
  await $('#run').click();
  assert.equal(await $('#list li').count(),50);
  await $('#more').click();
  assert.equal(await $('#list li').count(),100);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('Passed at ' + width + ' x ' + height + ', no HTTP requests');
}

(async function main() {
  const browser = await chromium.launch(process.env.CHROME_PATH ?
    {executablePath:process.env.CHROME_PATH} : {channel:'chrome'});
  try {
    for (const [w,h] of [[1366,900],[768,1024],[390,844],[320,720]]) await verify(browser,w,h);
  } finally {
    await browser.close();
  }
})().catch(err=>{ console.error(err); process.exitCode=1; });
