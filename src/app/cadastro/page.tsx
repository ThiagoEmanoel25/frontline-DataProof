import Link from 'next/link';
import { Header } from '@/components/Header';
import { AuthForm } from '@/components/AuthForm';
import { signUp } from '@/app/auth-actions';
import { authPageUrl, safeAuthReturnTo } from '@/domain/auth-return';

export default async function Cadastro({ searchParams }: PageProps<'/cadastro'>) {
  const returnTo = safeAuthReturnTo((await searchParams).returnTo);
  return (<><Header returnTo={returnTo} /><main className="auth-page"><div className="auth-layout">
    <section className="auth-intro"><h1>Crie sua conta e escolha seu Path.</h1><p>Comece uma trilha prática, resolva o desafio e acompanhe sua avaliação em um só lugar.</p></section>
    <section className="auth-panel" aria-label="Criar conta"><h2>Criar conta</h2><p className="muted">Use um e-mail que você possa acessar depois.</p><AuthForm action={signUp} mode="cadastro" returnTo={returnTo} /><p className="auth-privacy">Seu e-mail e suas respostas nunca aparecem em páginas públicas.</p><p className="auth-switch">Já tem conta? <Link href={authPageUrl('entrar', returnTo)}>Entrar</Link></p></section>
  </div></main></>);
}
