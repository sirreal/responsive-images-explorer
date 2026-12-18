'use strict';
const $ = id => document.getElementById(id);
const probe = ImageProbe.create();
const presets = [
  ['Fluid layout','peak.jpg','peak-480.jpg 480w,\npeak-800.jpg 800w,\npeak-1200.jpg 1200w,\npeak-1600.jpg 1600w','(max-width: 640px) 100vw,\n(max-width: 1200px) 50vw, 600px',1024,2],
  ['Density descriptors','lake.jpg','lake@2x.jpg 2x, lake@3x.jpg 3x','',768,1.5],
  ['Column with gutters','tree.jpg','tree-sm.jpg 320w, tree-md.jpg 640w, tree-lg.jpg 960w','(width < 720px) calc(100vw - 32px), min(40vw, 560px)',900,2],
  ['Ignored candidates','dusk.jpg','dusk-small.jpg 0w, dusk-medium.jpg 800w,\ndusk-copy.jpg 800w, dusk-big.jpg 1600w 2x','75vw',800,1],
  ['Commas in URLs','','crop/20,10.jpg 1x, crop/40,20.jpg 2x','',960,2],
  ['Eager image with auto','','bay.jpg 100w, bay-lg.jpg 1000w','auto, 72px',1024,1]
];
let revision = 0;
const px = n => Number(n.toFixed(2)) + ' px';
const ratio = n => Number(n.toFixed(3)) + '×';
const fmt = row => row?.url || 'None';
function el(parent, tag, text = '', cls = '') {
  const child = document.createElement(tag);
  child.className = cls;
  child.textContent = text;
  parent.append(child);
  return child;
}
function notice(s) {
  $('notice').textContent = s;
  $('notice').hidden = !s;
}
function steps(m) {
  $('steps').replaceChildren();
  const statuses = {matched:'Used',skipped:'Already matched',unmatched:'No match',auto:'Skipped for eager loading',invalid:'Invalid or unsupported'};
  for (const s of m.steps) {
    const li = el($('steps'),'li','',s.status === 'matched' ? 'match' : '');
    el(li,'h3',[s.condition,s.value].join(' ').trim() || '(empty)');
    el(li,'p',statuses[s.status] + (s.px == null ? '' : ' · ' + px(s.px)));
  }
  if (m.fallback) {
    const li = el($('steps'),'li','','match');
    el(li,'h3','100vw');
    el(li,'p','Default · ' + px(m.slot));
  }
}
function candidates(a,nativeIndex) {
  $('total').textContent = a.choices.length + ' eligible · ' + a.rows.length + ' total';
  $('warning').hidden = !a.mixed;
  $('warning').textContent = 'This source set mixes width and density descriptors. The parser can still accept candidates.';
  $('rows').replaceChildren();
  for (const [index,r] of a.rows.entries()) {
    const tr = el($('rows'),'tr','',r.error ? 'invalid' : r.ignored ? 'ignored' : r === a.pick ? 'chosen' : '');
    const jump = el(el(tr,'td'),'button',r.url,'link');
    jump.onclick = () => {
      const target = $(r.fallback ? 'src' : 'srcset');
      target.focus();
      target.setSelectionRange(r.start ?? 0, r.end ?? target.value.length);
    };
    el(tr,'td',r.fallback ? 'src' : r.descriptors.join(' ') || 'implicit 1x');
    el(tr,'td',r.effective == null ? '–' :
      (r.width == null ? '' : r.width + ' ÷ ' + Number(a.slot.toFixed(2)) + ' = ') + ratio(r.effective));
    const status = el(tr,'td', r.error || r.ignored || '');
    if (r === a.pick) el(status,'span','Model','badge');
    if (index === nativeIndex) el(status,'span','Browser','badge native');
    if (!status.textContent) status.textContent = 'Eligible';
    for (const s of r.warnings) el(status,'p',s,'note');
  }
}
const comparisonWidths = [320,390,640,768,1024,1440,1920];
function compare(srcset,src,sizes,dpr) {
  $('widths').replaceChildren();
  $('subtitle').textContent = 'Model at ' + ratio(dpr) + '. Bars show source size in pixels. Select a width to test it.';
  const examples = comparisonWidths.map(width => {
    const {slot} = probe.measure(sizes,width);
    return {width,slot,url:fmt(Srcset.analyze(srcset,src,slot,dpr).pick)};
  });
  const scale = Math.max(1,...examples.map(e => e.slot));
  for (const {width,slot,url} of examples) {
    const button = el($('widths'),'button');
    button.title = px(width) + ' · ' + px(slot) + ' · ' + url;
    button.onclick = () => { $('viewport').value = width; changed(); };
    el(button,'span',px(width));
    const info = el(button,'span',px(slot));
    const track = el(info,'span','','track');
    el(track,'span','','bar').style.width = slot / scale * 100 + '%';
    el(button,'span',url);
  }
}
async function update() {
  const run = ++revision;
  const srcset = $('srcset').value, src = $('src').value, sizes = $('sizes').value;
  const width = +$('viewport').value, dpr = +$('density').value;
  $('width').value = width;
  $('dpr').value = dpr;
  compare(srcset,src,sizes,dpr);
  const m = probe.measure(sizes,width);
  const a = Srcset.analyze(srcset,src,m.slot,dpr);
  a.slot = m.slot;
  steps(m);
  $('slot').textContent = px(m.slot);
  $('art').style.width = Math.min(100,m.slot / width * 100) + '%';
  $('ratio').textContent = Number((m.slot/width*100).toFixed(1)) + '% of ' + px(width) + (m.slot>width ? ' (clipped)' : '');
  $('target').textContent = a.widths ? 'Target ' + px(m.slot*dpr) : 'Density descriptors only';
  $('model-label').textContent = 'Model · ' + ratio(dpr);
  $('model').textContent = fmt(a.pick);
  $('reason').textContent = !a.pick ? 'No eligible sources' :
    ratio(a.pick.effective) + (a.pick.effective >= dpr ? ' meets the target' : ' is the highest available');
  $('native-label').textContent = 'Browser · ' + ratio(m.dpr);
  $('native').textContent = 'Measuring…';
  $('measurement').textContent = '';
  $('actual').disabled = m.dpr < 0.5 || m.dpr > 4;
  $('actual').onclick = () => { $('density').value = m.dpr; changed(); };
  candidates(a,-1);
  const native = await probe.current(srcset,src,sizes,width).catch(() => null);
  if (run !== revision) return;
  $('native').textContent = native ? fmt(a.rows[native.index]) : 'Unavailable';
  $('measurement').textContent = native?.slot == null ? 'No size measurement' : 'Measured size ' + px(native.slot);
  candidates(a,native?.index ?? -1);
}
let frame;
function changed() {
  notice('');
  $('samples').value = '';
  revision++;
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(update);
}
function load([src,set,sizes,width,dpr]) {
  cancelAnimationFrame(frame);
  $('src').value = src;
  $('srcset').value = set;
  $('sizes').value = sizes;
  $('viewport').value = width;
  $('density').value = dpr;
  notice('');
  update();
}
// The URL fragment stores the shared example.
document.querySelector('.skip').onclick = event => {
  event.preventDefault();
  $('main').focus();
};
$('samples').onchange = () => { if ($('samples').value) load(presets[+$('samples').value].slice(1)); };
for (const id of ['src','srcset','sizes','viewport','density']) $(id).oninput = changed;
for (const [id,to] of [['width','viewport'],['dpr','density']]) $(id).onchange = () => {
  if ($(id).value) $(to).value = $(id).value;
  changed();
};
presets.forEach(([label],i) => $('samples').add(new Option(label,i)));
$('share').onclick = async () => {
  const values = ['src','srcset','sizes','viewport','density'].map(id => $(id).value);
  const url = location.href.split('#')[0] + '#' + encodeURIComponent(JSON.stringify(values));
  try { await navigator.clipboard.writeText(url); notice('Link copied.'); }
  catch { window.prompt('Copy this link',url); }
};
function restore() {
  if (location.hash) {
    try {
      const values = JSON.parse(decodeURIComponent(location.hash.slice(1)));
      if (Array.isArray(values) && values.length === 5 && values.every(v => typeof v === 'string')) {
        $('samples').value = '';
        load(values);
        return;
      }
    } catch {}
  }
  $('samples').value = '0';
  load(presets[0].slice(1));
  if (location.hash) notice('Invalid link. Showing the first example.');
}
window.onhashchange = restore;
restore();
