import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { Header } from '@/components/Header';
import { STATE_LABEL } from '@/domain/attempt';
import {
  DEFAULT_DATAPROOF_EXAM_DOWNLOAD_URL,
  EXAM_QUIT_PATH,
  OFFICIAL_SEB_DOWNLOAD_URL,
  SEB_CONFIG_PATH,
  dataproofLaunchUrl,
  isExamBrowserUserAgent,
} from '@/domain/exam-browser';
import { PROHIBITED_EXECUTABLE_NAMES } from '@/domain/seb-config';
import { getTrack } from '@/domain/tracks';
import { env } from '@/server/env';
import { NotFoundError, getOwnAttempt } from '@/server/learning';
import { requireUser } from '@/server/session';
import { canUseExam } from '@/server/exam-access';
import './instrucoes.css';

export const dynamic = 'force-dynamic';

const RULES = [
  'A prova roda em tela cheia, sem trocar de programa, aba ou janela. Tentativas de sair ficam registradas. O modo kiosk está disponível nos aplicativos de prova.',
  'Durante a prova, o site usa câmera e microfone para sinais de integridade. Na entrevista, o microfone grava apenas quando você inicia cada resposta.',
  `Feche acesso remoto, gravadores, câmeras virtuais e assistentes de IA antes de começar. O DataProof Exam no Windows confere ${PROHIBITED_EXECUTABLE_NAMES.length} processos proibidos.`,
  'Use apenas 1 monitor ativo e conexão estável. No Windows, pressione Win+P e selecione Somente tela do computador. O tempo continua correndo se recarregar.',
] as const;

export default async function Instrucoes({ params }: PageProps<'/tentativas/[id]/instrucoes'>) {
  const { id } = await params;
  const session = await requireUser(`/tentativas/${id}/instrucoes`);
  const attempt = await getOwnAttempt(session, id).catch(error => {
    if (error instanceof NotFoundError) notFound();
    throw error;
  });
  const track = getTrack(attempt.trackId);
  if (!track) notFound();

  const requestHeaders = await headers();
  // Informativo: identifica o User-Agent do app. A validação criptográfica do header (C7) ainda não está implementada no servidor.
  const userAgent = requestHeaders.get('user-agent');
  const examBrowserDetected = isExamBrowserUserAgent(userAgent);
  const insideExamBrowser = canUseExam(session, id, userAgent);
  const attemptOpen = attempt.state === 'in_progress';
  const downloadUrl = env().DATAPROOF_EXAM_DOWNLOAD_URL ?? DEFAULT_DATAPROOF_EXAM_DOWNLOAD_URL;
  const launchUrl = dataproofLaunchUrl(id);
  const examUrl = `/tentativas/${id}/desafio`;

  return (
    <>
      <Header />
      <main className="instructions-page"><div className="instructions-shell">
        <p className="instructions-back">
          <Link href={`/tentativas/${id}`}>← Voltar à trilha</Link>
        </p>
        <div className="instructions-intro">
          <div>
            <h1>Antes de começar a prova</h1>
            <p className="instructions-summary">
              Perfil: <b>{track.title}</b> · Trilha versão {track.version}
            </p>
          </div>
          <span className="instructions-status">{STATE_LABEL[attempt.state]}</span>
        </div>

        <section className="card instructions-rules" aria-label="Regras da prova">
          <h3>Regras obrigatórias</h3>
          <ul className="small">
            {RULES.map(rule => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </section>

        {!attemptOpen ? (
          <section className="card" aria-label="Tentativa encerrada">
            <h3>Esta tentativa não está mais aberta</h3>
            <p className="small muted">
              Ela já foi enviada ou encerrada. Use o link abaixo para revisar o conteúdo.
            </p>
            <a className="btn ghost" href={examUrl}>
              Ver desafio
            </a>
          </section>
        ) : examBrowserDetected && !insideExamBrowser ? (
          <section className="card" aria-label="Abrir a prova pelo navegador comum">
            <h3>Abra a prova pelo navegador comum</h3>
            <p className="small muted">Esta sessão do Safe Exam Browser não foi vinculada à tentativa. Volte ao site no seu navegador comum e use o botão “Abrir prova no Safe Exam Browser” para entrar direto na prova.</p>
          </section>
        ) : insideExamBrowser ? (
          <section className="card" aria-label="Iniciar no aplicativo de prova">
            <h3>Ambiente DataProof Exam detectado</h3>
            <p className="small muted">
              Seu navegador de exame está ativo. Ao iniciar, permaneça na tela da prova até concluir o envio final.
            </p>
            <div className="row">
              {/* Carga HTTP completa (<a>) para enviar o header do app; hoje ele não é validado no servidor. */}
              <a className="btn" href={examUrl}>
                Iniciar prova
              </a>
              <a className="btn ghost" href={EXAM_QUIT_PATH}>
                Encerrar aplicativo de prova
              </a>
            </div>
          </section>
        ) : (
          <>
            <section className="card instructions-primary" aria-label="Fazer prova no navegador">
              <div className="spread">
                <h3>1. Fazer prova no navegador</h3>
                <span className="tag ok">Sem instalação</span>
              </div>
              <p className="small muted">
                Comece nesta conta e nesta tentativa. A prova usa tela cheia, sessão única, câmera e microfone para os sinais de integridade descritos acima.
              </p>
              <div className="row">
                <Link className="btn" href={examUrl}>Iniciar prova no navegador</Link>
              </div>
            </section>

            <section className="card" aria-label="Abrir no DataProof Exam">
              <div className="spread">
                <h3>2. DataProof Exam (opcional)</h3>
                <span className="tag ok">Windows x64</span>
              </div>
              <p className="small muted">
                O aplicativo oficial <b>DataProof Exam</b> trava a estação de trabalho em modo kiosk isolado, valida programas proibidos no início e abre diretamente o desafio desta tentativa.
              </p>
              <div className="row">
                <a className="btn" href={launchUrl}>
                  Abrir no DataProof Exam
                </a>
                <a className="btn ghost" href={downloadUrl} target="_blank" rel="noreferrer">
                  Baixar DataProof Exam
                </a>
                <a className="small" href="#guia-instalacao">
                  Guia de instalação
                </a>
              </div>
              <p className="small muted">
                O aplicativo abre esta tentativa. Se precisar entrar na sua conta, você volta a estas instruções após o login para iniciar a prova.
              </p>
            </section>

            <section className="card" id="guia-instalacao" aria-label="Guia de instalação do DataProof Exam">
              <h3>Guia rápido de instalação (Windows 10/11 x64)</h3>
              <ol className="small" style={{ margin: '8px 0 0', paddingLeft: 20 }}>
                <li>
                  Baixe e extraia o pacote <code>DataProofExam-Release-x64.zip</code> em uma pasta local.
                </li>
                <li>
                  No PowerShell, execute{' '}
                  <code>.\scripts\Deploy-DataProofDemo.ps1 -TargetDir &quot;C:\DataProofExam&quot; -UnblockFiles</code>{' '}
                  para instalar os binários e registrar o protocolo <code>dataproof://</code>.
                </li>
                <li>
                  Desconecte monitores extras (<code>Win+P</code> → <b>Somente tela do computador</b>) e feche aplicativos de acesso remoto, captura/câmera virtual ou IA.
                </li>
                <li>
                  Se o Windows SmartScreen exibir aviso de editor na primeira execução, clique em{' '}
                  <b>Mais informações</b> → <b>Executar assim mesmo</b>.
                </li>
              </ol>
            </section>

            <section className="card instructions-fallback" aria-label="Plano B com Safe Exam Browser oficial">
              <div className="spread">
                <h3>3. Safe Exam Browser oficial (opcional)</h3>
                <span className="tag warn">Navegação restrita</span>
              </div>
              <p className="small muted">
                Caso sua máquina bloqueie executáveis sem assinatura comercial ou utilize macOS, use o{' '}
                <b>Safe Exam Browser oficial</b> com a configuração da DataProof para navegação restrita e saída por <code>{EXAM_QUIT_PATH}</code>. A lista de processos proibidos é aplicada no Windows; no macOS, a proteção depende dos controles do SEB.
              </p>
              <p className="small muted">Entre no site antes de abrir o SEB. A prova desta tentativa aparece diretamente nele. Depois do envio final, a entrevista continua no SEB, usando o microfone e sem novo login. A vigilância de câmera da prova não continua na entrevista.</p>
              <div className="row">
                <form method="post" action="/seb/launch">
                  <input type="hidden" name="attemptId" value={id} />
                  <button className="btn ghost" type="submit">Abrir prova no Safe Exam Browser</button>
                </form>
                <a className="btn ghost" href={`${SEB_CONFIG_PATH}?attemptId=${id}`}>
                  Baixar configuração manual
                </a>
                <a className="small" href={OFFICIAL_SEB_DOWNLOAD_URL} target="_blank" rel="noreferrer">
                  Instalar Safe Exam Browser oficial
                </a>
              </div>
            </section>
          </>
        )}
      </div></main>
    </>
  );
}
