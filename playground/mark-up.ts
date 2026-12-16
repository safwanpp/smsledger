import { normalize, type CompiledTemplate } from '../src/parser.js';

export interface Segment {
  text: string;
  /** Set when this part of the message was read as a field */
  field?: string;
}

/** For each character of normalize(text), its position in the original text. */
function originalPositions(text: string): number[] {
  const positions: number[] = [];
  for (const { 0: run, index } of text.matchAll(/\s+|\S+/g)) {
    if (/\s/.test(run[0])) {
      if (positions.length > 0) positions.push(index);
    } else {
      for (let i = 0; i < run.length; i++) positions.push(index + i);
    }
  }
  return positions;
}

/** Splits a message, as typed, into plain text and the parts that became fields. */
export function markUp(text: string, source: string, templates: CompiledTemplate[]): Segment[] {
  const [templateId, patternId] = source.split('/');
  const pattern = templates
    .find((t) => t.def.id === templateId)
    ?.patterns.find((p) => p.def.id === patternId);
  const groups =
    pattern && new RegExp(pattern.re.source, 'id').exec(normalize(text))?.indices?.groups;
  if (!groups) return [{ text }];

  const positions = originalPositions(text);
  const ranges = Object.entries(groups)
    .filter(([, range]) => range && range[1] > range[0])
    .map(([field, range]) => ({
      field,
      start: positions[range![0]],
      end: positions[range![1] - 1] + 1,
    }))
    .sort((a, b) => a.start - b.start);

  const segments: Segment[] = [];
  let at = 0;
  for (const { field, start, end } of ranges) {
    if (start > at) segments.push({ text: text.slice(at, start) });
    segments.push({ text: text.slice(start, end), field });
    at = end;
  }
  if (at < text.length) segments.push({ text: text.slice(at) });
  return segments;
}
