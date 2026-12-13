import Link from 'next/link';
import { Header } from '@/components/Header';
import { AuthForm } from '@/components/AuthForm';
import { signIn } from '@/app/auth-actions';
import { authPageUrl, safeAuthReturnTo } from '@/domain/auth-return';

export default async function Entrar({ searchParams }: PageProps<'/entrar'>) {
  const returnTo = safeAuthReturnTo((await searchParams).returnTo);
  return (<><Header returnTo={returnTo} /><main className="auth-page"><div className="auth-layout">
    <section className="auth-intro"><h1>Continue de onde parou.</h1><p>Entre para retomar seu Path, suas respostas e os resultados da sua avaliação.</p></section>
    <section className="auth-panel" aria-label="Entrar"><h2>Entrar</h2><p className="muted">Acesse sua conta para continuar.</p><AuthForm action={signIn} mode="entrar" returnTo={returnTo} /><p className="auth-switch">Não tem conta? <Link href={authPageUrl('cadastro', returnTo)}>Criar conta</Link></p></section>
  </div></main></>);
}
