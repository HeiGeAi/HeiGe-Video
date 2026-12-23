// Both the SRT reader and the renderer use this filter. Only classify NFKC
// tokens: changing the displayed glyphs can change the author's copy.
const identifier = token => /^[a-z0-9]$/iu.test(token ?? '');
const digit = token => /^\p{Nd}$/u.test(token ?? '');
const percent = token => /^[%‰‱٪؉؊]$/u.test(token ?? '');
const sign = token => /^[+−-]$/u.test(token ?? '');

export function captionText(text, onAmbiguous = () => {}) {
  const chars = [...text];
  const tokens = chars.map(c => c.normalize('NFKC'));
  const skipSpaces = (i, step) => {
    while (/^[\p{Zs}\t]$/u.test(tokens[i] ?? '')) i += step;
    return i;
  };
  const startsNumber = i => digit(tokens[i]) || (tokens[i] === '.' && digit(tokens[i + 1]));
  const endsQuantity = i => {
    let left = skipSpaces(i, -1);
    // Allow a unit with or without a space, e.g. 10℃, 1万 or .5 kg.
    while (/^[\p{L}\p{M}°%‰‱٪؉؊]+$/u.test(tokens[left] ?? '')) left--;
    return digit(tokens[skipSpaces(left, -1)]);
  };

  return chars.map((char, i) => {
    if (!/\p{P}/u.test(char)) return char;
    const token = tokens[i];
    if (percent(token)) return char;
    const insideName = identifier(tokens[i - 1]) && identifier(tokens[i + 1]);
    if (insideName && ['.', '-', '_'].includes(token)) return char;
    if (token === '.' && digit(tokens[i + 1])) return char;
    if ([':', '/'].includes(token) && digit(tokens[i - 1]) && digit(tokens[i + 1])) return char;
    if (/^\p{Pd}$/u.test(token)) {
      let right = skipSpaces(i + 1, 1);
      if (token === '-' && startsNumber(right)) return char;
      if (sign(tokens[right])) right = skipSpaces(right + 1, 1);
      if (startsNumber(right) && endsQuantity(i - 1)) return char;
    }
    // Do not silently join two values, including a list such as 1、.5.
    if (digit(tokens[i - 1]) && startsNumber(i + 1)) {
      onAmbiguous();
      return char;
    }
    // Keep adjacent names distinct when removing their list separator.
    if (insideName && [',', ';', '、'].includes(token)) return ' ';
    return '';
  }).join('').replace(/[ \t]+/gu, ' ').trim();
}
