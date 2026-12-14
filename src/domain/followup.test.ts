import { describe, expect, it } from 'vitest';
import { followupQuoteOptions, parseFollowupQuestion } from './decision';

const transcripts = ['Removi duplicatas pela chave pedido.', 'Conferi a soma diária por loja.'];
const excerpts = [{ text: 'pedido-17,loja-B,2026-12-01' }];
const question = { questionId: 'acompanhamento', text: 'Você disse “Removi duplicatas”. Como testou isso no pedido-17?', quote: 'Removi duplicatas', deliveryQuote: 'pedido-17' };

describe('pergunta de acompanhamento', () => {
  it('oferece ao modelo apenas trechos literais da fala e da entrega', () => {
    const options = followupQuoteOptions(transcripts, excerpts);
    expect(options.speech.length).toBeGreaterThan(0);
    expect(options.delivery.length).toBeGreaterThan(0);
    expect(options.speech.every(quote => transcripts.some(text => text.includes(quote)))).toBe(true);
    expect(options.delivery.every(quote => excerpts.some(item => item.text.includes(quote)))).toBe(true);
  });
  it('aceita trechos literais da fala e da entrega', () => {
    expect(parseFollowupQuestion(question, transcripts, excerpts)).toEqual(question);
  });
  it('recusa trechos inventados e pergunta fora do limite', () => {
    expect(() => parseFollowupQuestion({ ...question, quote: 'inventado' }, transcripts, excerpts)).toThrow();
    expect(() => parseFollowupQuestion({ ...question, deliveryQuote: 'outra entrega' }, transcripts, excerpts)).toThrow();
    expect(parseFollowupQuestion({ ...question, text: 'Como testou a limpeza?' }, transcripts, excerpts).text)
      .toBe('Você disse “Removi duplicatas”. Como testou a limpeza?');
    expect(() => parseFollowupQuestion({ ...question, text: 'x'.repeat(401) }, transcripts, excerpts)).toThrow();
  });

  it('nunca oferece trecho com aspas duplas, que a saída estruturada da OpenAI recusa', () => {
    const options = followupQuoteOptions(['Usei o filtro "status = pago" antes de somar.'], [{ text: 'df["valor"] = df["valor"].fillna(0)' }]);
    expect([...options.speech, ...options.delivery].some(quote => quote.includes('"'))).toBe(false);
    expect(options.speech).toContain('status = pago');
    expect(options.delivery).toContain('valor');
  });
});
