/* global CekString, samples */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const sides = ['source', 'target'];
  const labels = {source:'Sumber',target:'Terjemahan'};
  const examplePaths = ['values/strings.xml', 'values-in/strings.xml'];
  const pageSize = 50;
  let report, undo, filter, shown, ticket = 0;
  let names = ['', ''];

  function sampleMode() {
    if ($('source').value !== samples.source) return '';
    if ($('target').value === samples.translation) return 'translation';
    if ($('target').value === samples.clean) return 'clean';
    return '';
  }
  function update(side) {
    const input = $(side);
    const count = input.value ? input.value.split('\n').length : 0;
    const gutter = $('lines-' + side);
    gutter.textContent = Array.from({length:Math.min(50001,count)}, (_,i)=>i+1).join('\n');
    gutter.scrollTop = input.scrollTop;
    $('count-' + side).textContent = count + ' baris';
    $('name-' + side).textContent = names[sides.indexOf(side)] || (count ? 'Teks editor' : 'Belum ada berkas');
    $('mode').textContent = sampleMode() ? 'Mode contoh' : '';
    $('demoText').textContent = sampleMode() === 'translation' ? 'Contoh perbaikan' : 'Muat contoh';
  }
  function invalidate(message) {
    ticket++;
    report = null;
    $('status').textContent = message;
    $('results').hidden = $('problem').hidden = true;
    $('undo').hidden = !undo;
  }
  function snapshot() {
    return {texts:sides.map(side => $(side).value), names:[...names]};
  }
  function replace(texts, paths, message, remember = true) {
    undo = remember ? snapshot() : null;
    names = paths;
    sides.forEach((side,i) => {
      $(side).value = texts[i];
      $(side).scrollTop = $(side).scrollLeft = 0;
      update(side);
    });
    invalidate(message);
  }
  function alertUser(side, line, message) {
    invalidate('Periksa masukan.');
    $('problem').textContent = labels[side] + ' · Baris ' + line + ' — ' + message;
    $('problem').hidden = false;
    $('problem').scrollIntoView({block:'nearest'});
  }
  async function loadFile(side, file) {
    if (!file) return;
    const task = ++ticket;
    if (file.size > CekString.LIMIT) return alertUser(side,1,'Maksimal 2 MiB per berkas.');
    try {
      const text = new TextDecoder('utf-8', {fatal:true}).decode(await file.arrayBuffer());
      if (task !== ticket) return;
      undo = snapshot();
      $(side).value = text;
      names[sides.indexOf(side)] = file.name;
      $(side).scrollTop = $(side).scrollLeft = 0;
      update(side);
      invalidate('Berkas dibuka. Periksa ulang.');
    } catch {
      if (task === ticket) alertUser(side,1,'Berkas tidak terbaca. Pilih XML UTF-8.');
    }
  }
  for (const side of sides) {
    const editor = $(side), upload = $('load-' + side), panel = $('panel-' + side);
    document.querySelector('[data-pick="' + side + '"]').onclick = () => upload.click();
    upload.onchange = () => { loadFile(side, upload.files[0]); upload.value = ''; };
    editor.oninput = () => {
      names[sides.indexOf(side)] = '';
      undo = null;
      update(side);
      invalidate('Teks berubah. Periksa ulang.');
    };
    editor.onscroll = () => { $('lines-' + side).scrollTop = editor.scrollTop; };
    panel.ondragover = e => {
      if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); panel.classList.add('drag'); }
    };
    panel.ondragleave = () => panel.classList.remove('drag');
    panel.ondrop = e => {
      panel.classList.remove('drag');
      if (!e.dataTransfer.files.length) return;
      e.preventDefault();
      loadFile(side, e.dataTransfer.files[0]);
    };
  }

  function goTo(issue) {
    const input = $(issue.side);
    const lines = input.value.split('\n');
    const start = lines.slice(0,issue.line-1).reduce((n,s)=>n+s.length+1,0);
    input.focus({preventScroll:true});
    input.setSelectionRange(start, start + (lines[issue.line-1] || '').length);
    input.scrollTop = (issue.line-1)*parseFloat(getComputedStyle(input).lineHeight)-input.clientHeight/3;
    input.scrollLeft = 0;
    input.scrollIntoView({block:'center'});
  }
  function element(tag, style, text) {
    const e = document.createElement(tag);
    if (style) e.className = style;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    const use = document.createElementNS(svg.namespaceURI,'use');
    svg.setAttribute('class','i');
    svg.setAttribute('aria-hidden','true');
    use.setAttribute('href','#'+name);
    svg.append(use);
    return svg;
  }
  function row(issue) {
    const li = element('li');
    const button = element('button','issue ' + issue.severity);
    const marker = element('span','icon');
    marker.append(icon(issue.severity === 'error' ? 'alert' : 'warn'));
    const details = element('span','details');
    details.append(element('b','',CekString.titles[issue.code]), element('code','',issue.key),
      element('span','',CekString.describe(issue)));
    const jump = element('span','location',labels[issue.side] + ' · Baris ' + issue.line);
    jump.append(icon('arrow'));
    button.setAttribute('aria-label', [issue.severity === 'error' ? 'Kesalahan' : 'Peringatan',
      details.textContent, jump.textContent].join('. '));
    button.onclick = () => goTo(issue);
    button.append(marker,details,jump);
    li.append(button);
    return li;
  }
  function render() {
    if (!report) return;
    for (const b of document.querySelectorAll('[data-filter]'))
      b.setAttribute('aria-pressed',String(filter === b.dataset.filter));
    const needle = $('query').value.trim().toLowerCase();
    const rows = report.issues.filter(i => (filter === 'all' || i.severity === filter)
      && i.key.toLowerCase().includes(needle));
    $('list').replaceChildren(...rows.slice(0,shown).map(row));
    $('more').hidden = rows.length <= shown;
    $('empty').hidden = rows.length !== 0;
    $('empty').textContent = report.issues.length ? 'Tidak ada temuan yang cocok.' :
      report.stats.total ? 'Tidak ada masalah yang terdeteksi.' : 'Tidak ada kunci yang perlu diterjemahkan.';
  }
  function analyze(scroll) {
    try {
      report = CekString.check($('source').value,$('target').value);
    } catch (e) {
      if (!(e instanceof CekString.InputError)) throw e;
      return alertUser(e.side,e.line,e.message);
    }
    $('problem').hidden = true;
    const {total,present,errors,warnings} = report.stats;
    const percent = total ? Math.floor(present * 100 / total) : 0;
    $('ratio').textContent = total ? percent + '%' : '–';
    $('ratio').parentElement.style.setProperty('--amount',percent+'%');
    $('coverage').textContent = present + ' dari ' + total + ' kunci ditemukan';
    $('all').textContent = errors + warnings;
    $('errors').textContent = errors;
    $('warnings').textContent = warnings;
    $('query').value = '';
    $('results').hidden = false;
    $('status').textContent = errors + warnings ? (errors+warnings) + ' temuan. Ketuk untuk melihat barisnya.' : 'Pemeriksaan selesai.';
    filter = 'all';
    shown = pageSize;
    render();
    if (scroll) {
      $('results').focus({preventScroll:true});
      $('results').scrollIntoView({block:'start'});
    }
  }
  for (const button of document.querySelectorAll('[data-filter]')) {
    button.onclick = () => { filter = button.dataset.filter; shown = pageSize; render(); };
  }
  $('query').oninput = () => { shown = pageSize; render(); };
  $('more').onclick = () => { shown += pageSize; render(); };
  $('export').onclick = () => {
    if (!report) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}));
    const link = element('a');
    link.href = url;
    link.download = 'cekstring-report.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 3000);
  };
  $('demo').onclick = () => {
    const clean = sampleMode() === 'translation';
    replace([samples.source, clean ? samples.clean : samples.translation],[...examplePaths],'');
    analyze(false);
  };
  $('clear').onclick = () => {
    if ($('source').value || $('target').value)
      replace(['',''],['',''],'Buka berkas atau tempel teks XML.');
  };
  $('undo').onclick = () => {
    if (undo) replace(undo.texts,undo.names,'Masukan dipulihkan. Periksa ulang.',false);
  };
  $('swapFiles').onclick = () => replace(snapshot().texts.reverse(),[...names].reverse(),'Berkas ditukar. Periksa ulang.');
  $('run').onclick = () => analyze(true);
  $('help').onclick = () => $('guide').showModal();
  $('close').onclick = () => $('guide').close();
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !$('guide').open) {
      e.preventDefault(); analyze(true);
    }
  });
  replace([samples.source,samples.translation],[...examplePaths],'',false);
  analyze(false);
})();
