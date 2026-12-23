import { isEmpty, isEqual, isNil, last } from 'lodash-es';

export const SUMMARY_SECTIONS = ['Pedido', 'Feito', 'Decisões', 'Pendente'] as const;
export type SummarySectionTitle = (typeof SUMMARY_SECTIONS)[number];

export interface SummarySection {
  title?: SummarySectionTitle;
  items: string[];
}

const headingOf = (line: string) => {
  const bare = line.replace(/[#*:]/g, '').trim();
  return SUMMARY_SECTIONS.find((title) => isEqual(title, bare));
};

const withoutBullet = (line: string): string => line.replace(/^(?:[-*•]|\d+\.)\s+/, '');

/** Divide o resumo em seções; um texto sem os títulos conhecidos vira um bloco único. */
export function parseSummary(text: string): SummarySection[] {
  const sections: SummarySection[] = [];
  for (const line of text.split('\n').map((raw) => raw.trim())) {
    if (isEmpty(line)) continue;
    const title = headingOf(line);
    if (!isNil(title)) {
      sections.push({ title, items: [] });
      continue;
    }
    const current = last(sections);
    if (isNil(current)) sections.push({ items: [withoutBullet(line)] });
    else current.items.push(withoutBullet(line));
  }
  return sections.filter((section) => !isEmpty(section.items));
}
