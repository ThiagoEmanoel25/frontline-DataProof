import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Header } from '@/components/Header';
import { TRACKS } from '@/domain/tracks';
import { getAdminInsights } from '@/server/admin-insights';

export const dynamic = 'force-dynamic';

type Insights = Awaited<ReturnType<typeof getAdminInsights>>;

const CORRECTION_LABEL = { queued: 'Na fila', completed: 'Concluída', infra_failure: 'Falhou' };
const DEFENSE_LABEL = { entendimento: 'Entendimento', decisoes: 'Decisões', coerencia: 'Coerência' };

const trackName = (id: string) => TRACKS.find((track) => track.id === id)?.title ?? id;

export default async function IndicadoresAdmin() {
  if (process.env.ADMIN_INSIGHTS_ENABLED === '0') notFound();
  const data = await getAdminInsights();
  const largest = Math.max(1, ...data.popularity.map((row) => row.candidates));
  return <>
    <Header />
    <main>
      <p><Link href="/admin">← Administração</Link></p>
      <h1>Indicadores das trilhas</h1>
      <p className="muted">Últimos 90 dias · {data.sampledAttempts} de {data.totalAttempts} tentativas mais recentes analisadas.
        {data.totalAttempts > data.sampledAttempts && ' A amostra está limitada a 500 tentativas.'}</p>
      <p className="muted">Resultados por critério usam apenas correções concluídas e são separados por versão do banco de questões.
        Questões sem resposta não entram na contagem de acertos e erros.</p>
      <section className="card" aria-label="Trilhas iniciadas">
        <h2>Trilhas iniciadas</h2>
        {data.popularity.map((row) => <div key={row.trackId}>
          <p><b>{trackName(row.trackId)}</b>: {row.candidates} candidatos únicos · {row.attempts} tentativas</p>
          <div aria-hidden="true" style={{ height: 12, background: 'rgba(255, 255, 255, 0.1)', borderRadius: 6 }}>
            <div style={{ width: `${row.candidates / largest * 100}%`, height: '100%', background: '#c24a2c', borderRadius: 6 }} />
          </div>
        </div>)}
      </section>
      <p>Provas com correção completa na amostra: <b>{data.correctedAttempts}</b>.</p>
      <AiReviews reviews={data.reviews} calls={data.aiCalls} />
      <section className="card" aria-label="Critérios com menor desempenho">
        <h2>Maiores dificuldades</h2>
        <CriterionTable rows={data.weakest} />
      </section>
      <section className="card" aria-label="Critérios com melhor desempenho">
        <h2>Maiores acertos</h2>
        <CriterionTable rows={data.strongest} />
      </section>
      <section className="card" aria-label="Resultados por candidato">
        <h2>Resultados por candidato</h2>
        <p className="muted">Acerto: alternativa correta. Erro: alternativa incorreta.</p>
        <p className="muted">Exibindo {data.displayedCandidates} de {data.totalCandidates} candidatos no período e amostra analisados. Cada candidato aparece uma vez por trilha; os resultados somam suas tentativas corrigidas.</p>
        {data.candidates.length ? <div style={{ overflowX: 'auto' }}><table><thead><tr><th>Candidato</th><th>Trilha</th><th>Acertos</th><th>Erros</th><th>Maior acerto</th><th>Maior dificuldade</th><th>Itens avaliados</th></tr></thead>
          <tbody>{data.candidates.map((row, index) => <tr key={`${row.userId}-${row.trackId}-${index}`}>
            <td>{row.name}<br /><span className="muted small">{row.email}</span></td><td>{trackName(row.trackId)}</td>
            <td>{row.successes}</td><td>{row.errors}</td><td>{row.majorSuccess}</td><td>{row.majorError}</td><td>{row.assessed}</td>
          </tr>)}</tbody></table></div> : <p>Nenhuma correção concluída na amostra.</p>}
      </section>
    </main>
  </>;
}

function AiReviews({ reviews, calls }: { reviews: Insights['reviews']; calls: Insights['aiCalls'] }) {
  return <section className="card" aria-label="Avaliações da IA">
    <h2>Avaliações da IA</h2>
    <p><b>{reviews.counts.completed}</b> correções concluídas · <b>{reviews.counts.infra_failure}</b> com falha · <b>{reviews.counts.queued}</b> na fila · <b>{reviews.manipulations}</b> com aviso de manipulação</p>
    <p>Chamadas de correção usadas: <b>{calls.used}</b> de {calls.limit}.
      {calls.used >= calls.limit && <b role="alert"> Limite atingido: novas correções vão falhar.</b>}</p>
    <p className="muted">A falha é do serviço de IA, não do candidato, e não reprova ninguém. A nota da defesa vale até 15 pontos; cada critério vai de 0 a 5.</p>
    {reviews.rows.length ? <>
      <p className="muted">Exibindo {reviews.rows.length} de {reviews.total} tentativas, com avisos e falhas primeiro.</p>
      <div style={{ overflowX: 'auto' }}><table><thead><tr><th>Candidato</th><th>Correção</th><th>Manipulação</th><th>Defesa</th></tr></thead>
        <tbody>{reviews.rows.map((row) => <tr key={row.attemptId}>
          <td><Link href={`/admin/integridade/${row.attemptId}`}>{row.name}</Link><br /><span className="muted small">{trackName(row.trackId)}<br />{row.email}</span></td>
          <td>{row.status ? CORRECTION_LABEL[row.status] : '—'}</td>
          <td>{row.manipulationEvidence !== null ? <><b>Detectada</b><br /><span className="muted small">“{row.manipulationEvidence}”</span></>
            : row.status === 'completed' ? 'Não detectada' : '—'}</td>
          <td>{row.defense ? <><b>{row.defense.points}/15</b><br /><span className="muted small">
            {row.defense.criteria.map((item) => `${DEFENSE_LABEL[item.id]} ${item.score}`).join(' · ')}</span></> : '—'}</td>
        </tr>)}</tbody></table></div>
    </> : <p>Nenhuma avaliação da IA na amostra.</p>}
  </section>;
}

function CriterionTable({ rows }: { rows: Insights['weakest'] }) {
  if (!rows.length) return <p>Sem correções suficientes.</p>;
  return <div style={{ overflowX: 'auto' }}><table><thead><tr><th>Trilha</th><th>Critério</th><th>Média</th><th>Avaliações</th></tr></thead>
    <tbody>{rows.map((row, index) => <tr key={`${row.trackId}-${row.bankVersion}-${row.label}-${index}`}>
      <td>{trackName(row.trackId)}</td><td>{row.label}<br /><span className="muted small">Questão {row.questionId} · Banco {row.bankVersion}</span></td>
      <td>{row.averagePercent}%</td><td>{row.attempts}</td>
    </tr>)}</tbody></table></div>;
}
