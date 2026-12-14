'use client';

import { useEffect, useState } from 'react';
import type { FollowupQuestion, InterviewQuestions } from '@/domain/decision';

const MAX_ANSWER_CHARS = 2000;

type Phase = 'ready' | 'sending' | 'preparing' | 'followupRetry' | 'done';
type TranscriptProgress = { questionIndex: number; transcript: string };

async function recoverTranscript(endpoint: string, questionIndex: number) {
  try {
    const response = await fetch(endpoint);
    if (!response.ok) return undefined;
    const { transcripts } = await response.json() as { transcripts: TranscriptProgress[] };
    return transcripts.find(answer => answer.questionIndex === questionIndex)?.transcript;
  } catch {
    return undefined;
  }
}

/** Uma resposta digitada por pergunta. Em falha de rede, recupera a resposta salva ou mantém o texto para reenviar. */
export function DefenseRecorder({ attemptId, questions, initialProgress }: { attemptId: string; questions: InterviewQuestions['questions']; initialProgress: { completed: number[]; transcripts: TranscriptProgress[]; followupQuestion?: FollowupQuestion | null } }) {
  const nextIndex = [0, 1, 2].find(i => !initialProgress.completed.includes(i)) ?? 3;
  const [index, setIndex] = useState(nextIndex);
  const [phase, setPhase] = useState<Phase>(nextIndex === 3 ? 'done' : nextIndex === 2 && !initialProgress.followupQuestion ? 'preparing' : 'ready');
  const [followup, setFollowup] = useState<FollowupQuestion | null>(initialProgress.followupQuestion ?? null);
  const [error, setError] = useState('');
  const [typed, setTyped] = useState('');
  const [transcripts, setTranscripts] = useState<string[]>([0, 1, 2].map(i => initialProgress.transcripts.find(x => x.questionIndex === i)?.transcript ?? ''));
  const [evaluation, setEvaluation] = useState<'pending' | 'sending' | 'retry' | 'blocked' | 'complete'>('pending');
  const [evaluationError, setEvaluationError] = useState('');
  const allQuestions = followup ? [...questions, followup] : questions;
  const question = allQuestions[index];

  useEffect(() => {
    if (phase !== 'preparing') return;
    const run = async () => {
      try {
        const response = await fetch(`/tentativas/${attemptId}/defesa/acompanhamento`, { method: 'POST' });
        if (!response.ok) throw new Error('Acompanhamento indisponível');
        const result = await response.json() as FollowupQuestion;
        if (result.questionId !== 'acompanhamento' || !result.text) throw new Error('Pergunta inválida');
        setFollowup(result);
        setPhase('ready');
      } catch { setPhase('followupRetry'); }
    };
    void run();
  }, [attemptId, phase]);

  useEffect(() => {
    if (phase !== 'done' || evaluation !== 'pending') return;
    const run = async () => {
      setEvaluation('sending');
      try {
        const response = await fetch(`/tentativas/${attemptId}/defesa/avaliacao`, { method: 'POST' });
        if (!response.ok) {
          const message = await response.text();
          if (response.status === 409 && message.includes('transcrições expiraram')) {
            setEvaluationError(message);
            setEvaluation('blocked');
            return;
          }
          throw new Error('Avaliação indisponível');
        }
        setEvaluation('complete');
      } catch {
        setEvaluation('retry');
      }
    };
    void run();
  }, [attemptId, phase, evaluation]);

  async function send(text: string, questionIndex: number) {
    setPhase('sending');
    setError('');
    const endpoint = `/tentativas/${attemptId}/defesa/transcricao`;
    let transcript: string | undefined;
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ questionIndex, text }) });
      if (!response.ok) throw new Error('Falha no envio');
      const result: unknown = await response.json();
      const saved = (result as { transcript?: unknown }).transcript;
      if (typeof saved !== 'string') throw new Error('Resposta inválida');
      transcript = saved;
    } catch {
      transcript = await recoverTranscript(endpoint, questionIndex);
    }
    if (!transcript) {
      setError('Não foi possível enviar a resposta. Seu texto continua no campo; tente de novo.');
      setPhase('ready');
      return;
    }
    const savedTranscript = transcript;
    setTranscripts(previous => previous.map((value, i) => i === questionIndex ? savedTranscript : value));
    setTyped('');
    if (questionIndex === 2) setPhase('done');
    else { setIndex(questionIndex + 1); setPhase(questionIndex === 1 ? 'preparing' : 'ready'); }
  }

  const conversation = <ol aria-label="Conversa da defesa" className="defense-chat">{allQuestions.slice(0, Math.min(index + 1, 3)).map((item, i) => <li key={item.questionId}>
    <p className="defense-chat-model"><b>Entrevistador:</b> {item.text}</p>
    {transcripts[i] && <p className="defense-chat-student"><b>Você:</b> {transcripts[i]}</p>}
    {!transcripts[i] && initialProgress.completed.includes(i) && <p className="defense-chat-student"><b>Você:</b> Resposta removida após o prazo de retenção.</p>}
  </li>)}</ol>;

  if (phase === 'done') return <section className="defense-panel defense-finished" aria-label="Defesa concluída"><div className="defense-panel-heading"><span className="defense-step">Conversa completa</span><h2>Defesa concluída</h2><p>As três respostas foram enviadas para avaliação.</p></div>
    {evaluation === 'sending' && <p role="status">Avaliando a defesa…</p>}
    {evaluation === 'retry' && <><p role="alert">A avaliação está temporariamente indisponível. Suas respostas foram guardadas.</p><button onClick={() => setEvaluation('pending')}>Tentar avaliação novamente</button></>}
    {evaluation === 'blocked' && <p role="alert">{evaluationError}</p>}
    {evaluation === 'complete' && <p role="status">Avaliação registrada.</p>}
    {conversation}</section>;

  return <section className="defense-panel" aria-label="Defesa escrita">
    <div className="defense-panel-heading"><span className="defense-step">Pergunta {index + 1} de 3</span><h2>Defesa técnica</h2><p>Responda cada pergunta por escrito, com suas palavras. Depois de enviada, a resposta não pode ser editada.</p></div>
    {conversation}
    {question && <p className="defense-quote">{index === 2 ? 'Trecho da sua resposta' : 'Trecho da sua entrega'}: <q>{question.quote}</q></p>}
    <div className="defense-controls">
    {(phase === 'ready' || phase === 'sending') && <form className="defense-typed" onSubmit={event => { event.preventDefault(); if (typed.trim() && phase === 'ready') void send(typed, index); }}>
      <label htmlFor="defense-typed">Sua resposta {index + 1}</label>
      <textarea id="defense-typed" value={typed} onChange={event => setTyped(event.target.value)} maxLength={MAX_ANSWER_CHARS} rows={6} required disabled={phase === 'sending'} />
      <p className="small muted">{typed.length}/{MAX_ANSWER_CHARS} caracteres</p>
      <button type="submit" disabled={!typed.trim() || phase === 'sending'}>Enviar resposta {index + 1}</button>
    </form>}
    {phase === 'sending' && <p role="status">Enviando resposta…</p>}
    {phase === 'preparing' && <p role="status">Preparando pergunta de acompanhamento…</p>}
    {phase === 'followupRetry' && <><p role="alert">Não foi possível preparar a pergunta de acompanhamento. Suas respostas continuam salvas.</p><button onClick={() => setPhase('preparing')}>Tentar pergunta novamente</button></>}
    {error && <p className="error" role="alert">{error}</p>}</div>
  </section>;
}
