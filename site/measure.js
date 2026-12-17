// HTML source sizes are evaluated in a viewport, independently of the editor layout.
const ImageProbe = (() => {
  'use strict';
  const whitespace = /[\t\n\f\r ]/;
  const trim = s => s.replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, '');
  const math = /^(?:calc|min|max|clamp|round|mod|rem|sin|cos|tan|asin|acos|atan|atan2|pow|sqrt|hypot|log|exp|abs|sign)\(/i;

  function splitSizes(sizes) {
    const text = sizes.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, ' ');
    const list = [];
    let start = 0, stack = [], quote = '', last = 0;
    for (let i = 0; i <= text.length; i++) {
      const c = text[i];
      if (i === text.length || (!quote && !stack.length && c === ',')) {
        const condition = trim(text.slice(start, last));
        const value = trim(text.slice(last, i));
        list.push({ condition, value });
        last = start = i + 1;
      } else if (c === '\\') {
        if (i + 1 < text.length) i++;
      } else if (quote) {
        if (c === quote || /[\n\f\r]/.test(c)) quote = '';
      } else if (c === '"' || c === "'") {
        quote = c;
      } else if ('([{'.includes(c)) {
        stack.push(')]}'['([{'.indexOf(c)]);
      } else if (c === stack.at(-1)) {
        stack.pop();
      } else if (!stack.length && !whitespace.test(c) &&
        (whitespace.test(text[i - 1]) || text[i - 1] === ')')) {
        last = i;
      }
    }
    return list;
  }

  function create() {
    const frame = document.createElement('iframe');
    frame.title = 'Responsive image test viewport';
    frame.tabIndex = -1;
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;border:0;height:800px;width:800px;max-width:none';
    document.body.append(frame);
    const doc = frame.contentDocument;
    doc.open();
    doc.write('<!doctype html><html lang="en"><meta charset="utf-8"><title>Image probe</title><body></body></html>');
    doc.close();
    doc.documentElement.style.overflow = 'hidden';
    const win = frame.contentWindow;
    const ruler = doc.createElement('div');
    doc.body.append(ruler);
    let revision = 0;

    function resize(width) {
      frame.style.width = Math.max(1, Math.round(width)) + 'px';
      return win.innerWidth;
    }

    function length(value) {
      if (!value || value.includes('%')) return null;
      if (!/^[+.\d-]/.test(value) && !math.test(value)) return null;
      if ([...value.matchAll(/[a-z-]+\(/gi)].some(m => !math.test(m[0]))) return null;
      if (!win.CSS.supports('width', value)) return null;
      ruler.style.width = value;
      const px = parseFloat(win.getComputedStyle(ruler).width);
      return Number.isFinite(px) && px >= 0 ? px : null;
    }

    function measure(sizes, width) {
      const viewport = resize(width);
      let slot = null;
      const steps = (trim(sizes) ? splitSizes(sizes) : []).map(({condition, value}) => {
        const px = length(value);
        let status;
        if (slot !== null) status = 'skipped';
        else if (!condition && value.toLowerCase() === 'auto') status = 'auto';
        else if (px === null || (condition && !/^(?:not\s+)?\(/i.test(condition))) status = 'invalid';
        else if (condition && !win.matchMedia(condition).matches) status = 'unmatched';
        else {
          status = 'matched';
          slot = px;
        }
        return { condition, value, px, status };
      });
      return { slot: slot ?? viewport, steps, fallback: slot === null, dpr: win.devicePixelRatio };
    }

    function pixel(id, width) {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="1"><title>' + id + '</title></svg>';
      return URL.createObjectURL(new Blob([svg], {type: 'image/svg+xml'}));
    }

    function load(sizes, srcset, src) {
      const img = doc.createElement('img');
      return new Promise(resolve => {
        const timer = setTimeout(() => done(null), 3000);
        function done(result) {
          clearTimeout(timer);
          img.onload = img.onerror = null;
          img.remove();
          img.removeAttribute("src");
          img.removeAttribute("srcset");
          resolve(result);
        }
        img.onload = () => done({ url: img.currentSrc, width: img.naturalWidth });
        img.onerror = () => done(null);
        img.sizes = sizes;
        if (srcset) img.srcset = srcset;
        if (src) img.src = src;
        doc.body.append(img);
      });
    }

    async function current(srcset, src, sizes, width) {
      const run = ++revision;
      const viewport = resize(width);
      const rows = Srcset.parse(srcset);
      const urls = rows.map((_, i) => pixel(run + '-' + i, 32));
      const fallback = src ? pixel(run + '-src', 32) : '';
      const candidates = rows.map((row, i) => {
        // Replace all URLs, including candidates rejected by the independent parser.
        const safe = row.descriptors.map(d => /^[0-9a-z.+-]+$/i.test(d) ? d : 'invalid');
        return [urls[i], ...safe].join(' ');
      }).join(', ');
      if (fallback) urls.push(fallback);
      // A 1024px image declared as 1024w has a density-corrected width equal to the source size.
      const scale = pixel(run + '-size', 1024);
      const [chosen, sizing] = await Promise.all([
        candidates || fallback ? load(sizes, candidates, fallback) : null,
        load(sizes, scale + ' 1024w', ''),
      ]);
      for (const url of [...urls, scale]) URL.revokeObjectURL(url);
      if (run !== revision || win.innerWidth !== viewport) return null;
      return { index: chosen ? urls.indexOf(chosen.url) : -1, slot: sizing?.width ?? null, dpr: win.devicePixelRatio };
    }
    return { measure, current, destroy() { revision++; frame.remove(); } };
  }
  return { create, splitSizes };
})();

if (typeof module !== 'undefined') module.exports = ImageProbe;
