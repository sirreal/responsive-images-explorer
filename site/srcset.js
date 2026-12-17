// https://html.spec.whatwg.org/multipage/images.html#parse-a-srcset-attribute
const Srcset = (() => {
  'use strict';

  const space = /[\t\n\f\r ]/;
  const density = /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?x$/;

  function readDescriptors(row) {
    for (const token of row.descriptors) {
      const value = Number(token.slice(0, -1));
      if (/^\d+w$/.test(token)) {
        if (!value) return 'A width must be greater than zero.';
        if (row.width != null) return 'Only one width is allowed.';
        if (row.density != null) return 'Width and density cannot share a candidate.';
        row.width = value;
      } else if (density.test(token)) {
        if (value < 0) return 'A density cannot be negative.';
        if (row.density != null) return 'Only one density is allowed.';
        if (row.width != null || row.height != null) return 'Density cannot accompany a dimension.';
        row.density = value;
      } else if (/^\d+h$/.test(token)) {
        if (!value || row.height != null || row.density != null) return 'Unexpected height descriptor.';
        row.height = value;
        row.warnings.push('The parser tolerates h with w for future compatibility.');
      } else {
        return 'Unrecognized descriptor “' + token + '”.';
      }
    }
    if (row.height != null && row.width == null) return 'A height requires a width.';
    return null;
  }

  function parse(input) {
    const rows = [];
    let i = 0;
    while (i < input.length) {
      const separator = i;
      while (i < input.length && (space.test(input[i]) || input[i] === ',')) i++;
      const extra = input.slice(separator, i).includes(',');
      if (i === input.length) {
        if (extra && rows.length) rows.at(-1).warnings.push('Extra trailing separator.');
        break;
      }
      const start = i;
      while (i < input.length && !space.test(input[i])) i++;
      let end = i;
      while (input[end - 1] === ',') end--;
      const row = {
        start, end, url: input.slice(start, end), descriptors: [], warnings: [],
        width: null, height: null, density: null,
      };
      if (extra) row.warnings.push('Skipped an extra separator before this URL.');
      if (i - end > 1) row.warnings.push('Removed multiple trailing commas.');
      if (end === i) {
        while (i < input.length) {
          while (space.test(input[i])) i++;
          if (i === input.length) break;
          if (input[i] === ',') { i++; break; }
          const from = i;
          let parens = false;
          while (i < input.length) {
            const c = input[i];
            if (!parens && (space.test(c) || c === ',')) break;
            if (c === '(') parens = true;
            if (c === ')') parens = false;
            i++;
          }
          row.descriptors.push(input.slice(from, i));
          row.end = i;
        }
      }
      row.error = readDescriptors(row);
      rows.push(row);
    }
    return rows;
  }

  function analyze(input, src, slot, dpr) {
    const rows = parse(input);
    const valid = rows.filter(row => !row.error);
    const widths = valid.some(row => row.width != null);
    const mixed = widths && valid.some(row => row.width == null);
    if (src) {
      const ignored = widths ? 'A width descriptor excludes src.' :
        valid.some(row => row.density === 1) ? 'An explicit 1x candidate excludes src.' : null;
      rows.push({ url: src, fallback: true, descriptors: [], warnings: [], ignored, density: 1 });
    }
    const seen = new Map();
    for (const [index, row] of rows.entries()) {
      if (row.ignored || row.error) continue;
      row.effective = row.width == null ? row.density ?? 1 : row.width / slot;
      if (seen.has(row.effective)) {
        row.ignored = 'Same density as candidate ' + seen.get(row.effective) + '. The first wins.';
      } else {
        seen.set(row.effective, index + 1);
      }
    }
    const choices = rows.filter(row => !row.error && !row.ignored).sort((a, b) => a.effective - b.effective);
    // HTML leaves the final choice to the browser. This is a comparison policy.
    const pick = choices.find(row => row.effective >= dpr) ?? choices.at(-1) ?? null;
    return { rows, choices, pick, widths, mixed };
  }

  return { parse, analyze };
})();

if (typeof module !== 'undefined') module.exports = Srcset;
