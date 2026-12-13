import Link from 'next/link';
import { headers } from 'next/headers';
import { Header } from '@/components/Header';
import { EXAM_QUIT_PATH, isExamBrowserUserAgent } from '@/domain/exam-browser';
import './sair-prova.css';

export const dynamic = 'force-dynamic';

/**
 * Rota pública de encerramento limpo (`QuitUrl = {origem}/sair-prova`).
 * No DataProof Exam e no SEB oficial, a navegação HTTP completa para `/sair-prova`
 * é interceptada por `RequestHandler.OnBeforeBrowse`, encerrando o modo kiosk e
 * restaurando a área de trabalho do sistema operacional.
 */
export default async function SairProva() {
  const requestHeaders = await headers();
  const insideExamBrowser = isExamBrowserUserAgent(requestHeaders.get('user-agent'));

  return (
    <>
      <Header />
      <main className="exam-exit-page">
        <p className="exam-exit-kicker">Ambiente de prova</p>
        <h1>Encerrar sessão de prova</h1>
        <section className="card exam-exit-card" aria-label="Encerramento do aplicativo de prova">
          <h3>
            {insideExamBrowser
              ? 'Saída do ambiente de prova'
              : 'Sessão de prova finalizada'}
          </h3>
          <p className="small muted">
            {insideExamBrowser
              ? 'Se estiver no DataProof Exam, use o botão abaixo e confirme a saída. No Safe Exam Browser, use o comando de sair do próprio aplicativo.'
              : 'Você está no navegador comum. Pode voltar às suas trilhas.'}
          </p>
          <div className="row exam-exit-actions">
            {insideExamBrowser && (
              /* Link HTTP nativo para acionar OnBeforeBrowse no DataProof Exam. */
              <a className="btn" href={EXAM_QUIT_PATH}>Fechar DataProof Exam</a>
            )}
            <Link className="btn ghost" href="/trilhas">
              Voltar às trilhas
            </Link>
            <Link className="btn ghost" href="/">
              Página inicial
            </Link>
          </div>
        </section>
      </main>
    </>
  );
}
