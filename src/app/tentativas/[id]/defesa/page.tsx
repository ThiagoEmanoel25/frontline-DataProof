import Link from 'next/link';
import { notFound } from 'next/navigation';
import { acceptDefenseConsent } from '@/app/consent-actions';
import { ActionForm } from '@/components/ActionForm';
import { Header } from '@/components/Header';
import { DefenseRecorder } from '@/components/DefenseRecorder';
import { hasConsent } from '@/domain/integrity';
import { getOwnDefenseAttempt } from '@/server/defense-attempt';
import { getInterviewQuestions, MissingDefenseMaterialError } from '@/server/interview';
import { defenseProgress } from '@/server/transcription';
import { NotFoundError, PolicyError } from '@/server/learning';
import { requireUser, type Session } from '@/server/session';
import './defesa.css';

export const dynamic = 'force-dynamic';

async function loadInterview(session: Session, id: string) {
  try {
    const attempt = await getOwnDefenseAttempt(session, id);
    if (!hasConsent(attempt.consent)) return { status: 'consent' } as const;
    const questions = await getInterviewQuestions(session, id);
    const progress = await defenseProgress(session, id);
    return { status: 'ready', questions, progress } as const;
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    if (error instanceof MissingDefenseMaterialError) return { status: 'missing_material' } as const;
    const message = error instanceof PolicyError ? error.message : 'A entrevista está indisponível. Recarregue a página para tentar de novo.';
    return { status: 'error', message } as const;
  }
}

function DefenseConsent({ id }: { id: string }) {
  return <section className="defense-panel" aria-label="Consentimento para a entrevista">
  <h2>Antes de começar a entrevista</h2>
  <p>A OpenAI recebe trechos da prova para gerar perguntas. Você responde a três perguntas por escrito. A OpenAI usa suas respostas para elaborar a última pergunta e avaliar a entrevista.</p>
  <p>Suas respostas expiram em 7 dias e a avaliação pode ficar registrada. Você pode contestar decisões e pedir revisão humana.</p>
  <ActionForm action={acceptDefenseConsent} submit="Aceitar e abrir entrevista">
    <input type="hidden" name="attemptId" value={id} />
    <label className="defense-consent"><input type="checkbox" name="aceite" required /> Li e aceito o uso das minhas respostas escritas para a entrevista.</label>
  </ActionForm>
</section>;
}

export default async function Defesa({ params }: PageProps<'/tentativas/[id]/defesa'>) {
  const { id } = await params;
  const session = await requireUser();
  const interview = await loadInterview(session, id);
  const ready = interview.status === 'ready';
  return <><Header /><main className="defense-page"><div className="defense-shell">
    <Link className="defense-back" href={`/tentativas/${id}`}>← Voltar à trilha</Link>
    <header className="defense-intro">
      <p className="defense-kicker">Entrevista após a prova</p>
      <h1>{ready ? 'Defesa da sua entrega' : 'Defesa técnica'}</h1>
      <p>{ready ? 'Explique suas escolhas por escrito. Suas respostas aparecem aqui depois do envio.' : interview.status === 'missing_material' ? 'Sua prova foi enviada.' : 'Converse sobre as decisões da sua entrega.'}</p>
    </header>
    {interview.status === 'consent' && <DefenseConsent id={id} />}
    {interview.status === 'missing_material' && <section className="defense-panel" aria-labelledby="missing-material">
      <h2 id="missing-material">Faltam trechos para a entrevista</h2>
      <p>A entrevista pergunta sobre as justificativas escritas das questões de análise. Marcar alternativas, por si só, não fornece esse material.</p>
      <p>Suas respostas estão salvas. A decisão permanece pendente.</p>
      <Link className="defense-result" href={`/tentativas/${id}/resultado`}>Consultar situação da tentativa</Link>
    </section>}
    {interview.status === 'error' && <p className="defense-alert" role="status">{interview.message}</p>}
    {ready && <>
      <DefenseRecorder attemptId={id} questions={interview.questions.questions} initialProgress={interview.progress} />
      <Link className="defense-result" href={`/tentativas/${id}/resultado`}>Ver resultado e revisão humana <span aria-hidden="true">↗</span></Link>
    </>}
  </div></main></>;
}
