import { describe, expect, it } from 'vitest';
import { parseSummary } from '../src';

describe('parseSummary', () => {
  it('splits the four sections into items', () => {
    const text = 'Pedido\n- Rebuild the list.\n\nFeito\n- Cards per day.\n- Week chart.\n\nDecisões\n- Keep rules.\n\nPendente\n- Real data.';
    expect(parseSummary(text)).toEqual([
      { title: 'Pedido', items: ['Rebuild the list.'] },
      { title: 'Feito', items: ['Cards per day.', 'Week chart.'] },
      { title: 'Decisões', items: ['Keep rules.'] },
      { title: 'Pendente', items: ['Real data.'] },
    ]);
  });

  it('accepts headings written as markdown', () => {
    expect(parseSummary('## Pedido:\n* One.\n**Feito**\n1. Two.')).toEqual([
      { title: 'Pedido', items: ['One.'] },
      { title: 'Feito', items: ['Two.'] },
    ]);
  });

  it('keeps an old free text summary as a single untitled block', () => {
    expect(parseSummary('It was done. Nothing is pending.')).toEqual([{ items: ['It was done. Nothing is pending.'] }]);
  });
});
