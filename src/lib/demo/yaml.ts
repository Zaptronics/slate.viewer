// A small reader for the YAML a tour's front matter is written in (Viewer 0.72.0): nested
// mappings and lists by indentation, "- " items (an item may start a mapping), flow lists
// [a, b] and maps { a: b }, and plain, 'single' and "double" quoted scalars. Values are
// strings, except true and false. It is not a full YAML reader and doesn't try to be.

export type YamlValue = string | boolean | YamlValue[] | { [key: string]: YamlValue };

interface Line { indent: number; text: string; no: number }

const KEY = /^([A-Za-z_][\w.-]*)\s*:(?:\s+|$)/;

export class YamlError extends Error {}

/** The front matter of `text` read as YAML, or null when it has none. */
export function frontMatterYaml(text: string): Record<string, YamlValue> | null {
  const lines = text.replace(/\r\n/g, '\n').replace(/^﻿/, '').split('\n');
  if (lines[0]?.trimEnd() !== '---') return null;
  const end = lines.findIndex((l, i) => i > 0 && (l.trimEnd() === '---' || l.trimEnd() === '...'));
  if (end < 0) return null;
  const value = parseYaml(lines.slice(1, end).join('\n'));
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

export function parseYaml(source: string): YamlValue {
  const lines: Line[] = [];
  source.split('\n').forEach((raw, i) => {
    const text = raw.replace(/\t/g, '  ');
    const trimmed = text.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    lines.push({ indent: text.length - text.trimStart().length, text: trimmed, no: i + 2 });
  });
  if (!lines.length) return {};
  const [value] = block(lines, 0, lines[0].indent);
  return value;
}

const isItem = (text: string) => text === '-' || text.startsWith('- ');

function block(lines: Line[], at: number, indent: number): [YamlValue, number] {
  return isItem(lines[at].text) ? list(lines, at, indent) : mapping(lines, at, indent);
}

function list(lines: Line[], at: number, indent: number): [YamlValue[], number] {
  const out: YamlValue[] = [];
  while (at < lines.length && lines[at].indent === indent && isItem(lines[at].text)) {
    const line = lines[at];
    const content = line.text === '-' ? '' : line.text.slice(2).trim();
    if (!content) {
      if (at + 1 < lines.length && lines[at + 1].indent > indent) {
        const [v, next] = block(lines, at + 1, lines[at + 1].indent);
        out.push(v);
        at = next;
      } else { out.push(''); at++; }
      continue;
    }
    if (KEY.test(content) && !/^["'[{]/.test(content)) {
      // "- key: value" starts a mapping whose keys line up with "key".
      const inner = indent + (line.text.length - line.text.slice(2).trimStart().length);
      const copy = lines.slice();
      copy[at] = { indent: inner, text: content, no: line.no };
      const [v, next] = mapping(copy, at, inner);
      out.push(v);
      at = next;
      continue;
    }
    out.push(scalarOrFlow(content, line.no));
    at++;
  }
  return [out, at];
}

function mapping(lines: Line[], at: number, indent: number): [{ [key: string]: YamlValue }, number] {
  const out: { [key: string]: YamlValue } = {};
  while (at < lines.length && lines[at].indent === indent && !isItem(lines[at].text)) {
    const line = lines[at];
    const m = KEY.exec(line.text);
    if (!m) throw new YamlError(`Line ${line.no}: expected "name: value", found "${line.text}".`);
    const rest = line.text.slice(m[0].length).trim();
    at++;
    if (rest) { out[m[1]] = scalarOrFlow(rest, line.no); continue; }
    const next = lines[at];
    if (next && (next.indent > indent || (next.indent === indent && isItem(next.text)))) {
      const [v, after] = block(lines, at, next.indent);
      out[m[1]] = v;
      at = after;
    } else out[m[1]] = '';
  }
  if (at < lines.length && lines[at].indent > indent) throw new YamlError(`Line ${lines[at].no}: unexpected indentation.`);
  return [out, at];
}

function scalarOrFlow(text: string, no: number): YamlValue {
  if (text.startsWith('[') || text.startsWith('{')) {
    const reader = new Flow(text, no);
    const v = reader.value();
    reader.skip();
    if (reader.i < text.length && !text.slice(reader.i).trim().startsWith('#')) throw new YamlError(`Line ${no}: unexpected text after ${text.slice(0, reader.i)}.`);
    return v;
  }
  if (text.startsWith('"') || text.startsWith("'")) {
    const reader = new Flow(text, no);
    return reader.quoted();
  }
  return plain(text.replace(/\s+#.*$/, ''));
}

function plain(text: string): YamlValue {
  const t = text.trim();
  if (t === 'true') return true;
  if (t === 'false') return false;
  return t;
}

class Flow {
  i = 0;
  readonly s: string;
  readonly no: number;
  constructor(s: string, no: number) { this.s = s; this.no = no; }
  skip() { while (this.i < this.s.length && /\s/.test(this.s[this.i])) this.i++; }
  fail(what: string): never { throw new YamlError(`Line ${this.no}: ${what}.`); }
  value(): YamlValue {
    this.skip();
    const c = this.s[this.i];
    if (c === '[') return this.seq();
    if (c === '{') return this.map();
    if (c === '"' || c === "'") return this.quoted();
    return this.word();
  }
  seq(): YamlValue[] {
    this.i++;
    const out: YamlValue[] = [];
    this.skip();
    if (this.s[this.i] === ']') { this.i++; return out; }
    for (;;) {
      out.push(this.value());
      this.skip();
      const c = this.s[this.i++];
      if (c === ']') return out;
      if (c !== ',') this.fail('expected , or ] in a list');
    }
  }
  map(): { [key: string]: YamlValue } {
    this.i++;
    const out: { [key: string]: YamlValue } = {};
    this.skip();
    if (this.s[this.i] === '}') { this.i++; return out; }
    for (;;) {
      this.skip();
      const key = this.s[this.i] === '"' || this.s[this.i] === "'" ? this.quoted() : this.key();
      this.skip();
      if (this.s[this.i++] !== ':') this.fail('expected : after a name in { }');
      out[String(key)] = this.value();
      this.skip();
      const c = this.s[this.i++];
      if (c === '}') return out;
      if (c !== ',') this.fail('expected , or } in { }');
    }
  }
  key(): string {
    const start = this.i;
    while (this.i < this.s.length && !/[:,{}[\]]/.test(this.s[this.i])) this.i++;
    return this.s.slice(start, this.i).trim();
  }
  word(): YamlValue {
    const start = this.i;
    let depth = 0;
    while (this.i < this.s.length) {
      const c = this.s[this.i];
      // {{today}} and the like are part of a word.
      if (c === '{' && this.s[this.i + 1] === '{') { depth++; this.i += 2; continue; }
      if (c === '}' && depth && this.s[this.i + 1] === '}') { depth--; this.i += 2; continue; }
      if (!depth && /[,\]}]/.test(c)) break;
      this.i++;
    }
    return plain(this.s.slice(start, this.i));
  }
  quoted(): string {
    const q = this.s[this.i++];
    let out = '';
    while (this.i < this.s.length) {
      const c = this.s[this.i++];
      if (q === "'" && c === "'") {
        if (this.s[this.i] === "'") { out += "'"; this.i++; continue; }
        return out;
      }
      if (q === '"' && c === '"') return out;
      if (q === '"' && c === '\\') {
        const e = this.s[this.i++];
        out += e === 'n' ? '\n' : e === 't' ? '\t' : e === 'u' ? String.fromCharCode(parseInt(this.s.slice(this.i, (this.i += 4)), 16)) : e;
        continue;
      }
      out += c;
    }
    this.fail('a quoted text has no closing quote');
  }
}
