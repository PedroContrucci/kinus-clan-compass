import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import kinuLogo from '@/assets/KINU_logo.png';

const CONTATO_EMAIL = 'pedrocontrucci@hotmail.com';

/** Versão e data do texto. Mudou o texto, muda aqui. */
export const PRIVACIDADE_VERSAO = '2';
export const PRIVACIDADE_DATA = '21 de dezembro de 2026';

const Privacidade = () => {
  return (
    <div className="min-h-screen bg-background pb-16">
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-lg border-b border-border px-4 py-3">
        <div className="flex items-center gap-3">
          <Link to="/" className="text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft size={20} />
          </Link>
          <div className="flex items-center gap-2">
            <img src={kinuLogo} alt="KINU" className="h-8 w-8 object-contain" />
            <span className="font-bold text-xl font-['Outfit'] text-foreground">KINU</span>
          </div>
        </div>
      </header>

      <main className="px-4 py-6 max-w-2xl mx-auto">
        <h1 className="text-2xl font-bold mb-1 font-['Outfit'] text-foreground">Privacidade no KINU</h1>
        <p className="mb-6 text-xs text-muted-foreground font-['Plus_Jakarta_Sans']" data-testid="privacidade-versao">
          Versão {PRIVACIDADE_VERSAO} · atualizada em {PRIVACIDADE_DATA}
        </p>

        <section className="mb-6">
          <h2 className="text-lg font-semibold mb-2 font-['Outfit'] text-foreground">O que guardamos</h2>
          <ul className="list-disc pl-5 space-y-1 text-muted-foreground font-['Plus_Jakarta_Sans']">
            <li>Nome e e-mail da sua conta;</li>
            <li>Suas viagens: destinos, datas, número de viajantes, idade das crianças, orçamento e roteiro;</li>
            <li>Um registro do que você faz no app, como criar uma viagem, confirmar um item ou abrir um hotel;</li>
            <li>O que você publica no Clã: dicas, indicações de lugares, roteiros compartilhados, votos e reações;</li>
            <li>O feedback que você enviar, com o nome que você informar, a página em que estava e o tipo de navegador.</li>
          </ul>
          <p className="mt-3 text-muted-foreground font-['Plus_Jakarta_Sans']">
            Não guardamos suas conversas com o KINU AI: elas ficam só na tela.
          </p>
        </section>

        <section className="mb-6">
          <h2 className="text-lg font-semibold mb-2 font-['Outfit'] text-foreground">Para que usamos</h2>
          <p className="text-muted-foreground font-['Plus_Jakarta_Sans']">
            Para o app funcionar e para melhorar o KINU. Nesta fase de testes, o fundador acompanha o que cada testador conseguiu fazer no app (se criou conta, montou viagem, enviou feedback) para descobrir onde o produto trava.
          </p>
        </section>

        <section className="mb-6">
          <h2 className="text-lg font-semibold mb-2 font-['Outfit'] text-foreground">Onde ficam</h2>
          <ul className="list-disc pl-5 space-y-1 text-muted-foreground font-['Plus_Jakarta_Sans']">
            <li>Conta, viagens, registro de uso, Clã e feedback: em um banco de dados no Brasil (São Paulo);</li>
            <li>A nota que você dá no check-in depois da viagem, sem o seu nome, e contadores técnicos de uso, guardados por cerca de 7 dias: em um banco de dados na Europa;</li>
            <li>Uma cópia das suas viagens fica no seu aparelho para uso offline. Ela continua lá depois que você sai da conta; em aparelho compartilhado, limpe os dados do navegador ao terminar.</li>
          </ul>
        </section>

        <section className="mb-6">
          <h2 className="text-lg font-semibold mb-2 font-['Outfit'] text-foreground">Com quem compartilhamos para o app funcionar</h2>
          <p className="mb-3 text-muted-foreground font-['Plus_Jakarta_Sans']">
            Estes serviços processam dados fora do Brasil.
          </p>
          <ul className="list-disc pl-5 space-y-1 text-muted-foreground font-['Plus_Jakarta_Sans']">
            <li><span className="text-foreground">Anthropic</span> — recebe o que você escreve ao KINU AI junto com o contexto das suas viagens (destinos, datas, viajantes, idade das crianças, orçamento e roteiro), sua cidade de origem e o roteiro que você colar para importar. Recebe também o texto do feedback, para resumi-lo;</li>
            <li><span className="text-foreground">Google e OpenStreetMap</span> — busca de lugares, fotos, mapas e as fontes das telas. O Google também faz o login, se você entrar com a sua conta Google;</li>
            <li><span className="text-foreground">Travelpayouts</span> — preços de referência de voos e os links dos parceiros de reserva; um código da Travelpayouts roda nas páginas do app para isso;</li>
            <li><span className="text-foreground">Resend e CallMeBot</span> — avisam o fundador, por e-mail e WhatsApp, quando chega um feedback, com o texto e o nome informado;</li>
            <li><span className="text-foreground">OpenWeather, Unsplash, Viator e serviços de câmbio</span> — recebem só o destino ou a moeda, nada que identifique você;</li>
            <li><span className="text-foreground">Supabase, Lovable e Cloudflare</span> — hospedam o app e os bancos de dados. A Cloudflare também conta as visitas às páginas;</li>
            <li>Parceiros de reserva quando você clica em uma oferta (como Kiwi e Klook).</li>
          </ul>
          <p className="mt-3 text-muted-foreground font-['Plus_Jakarta_Sans']">
            Não vendemos seus dados e não usamos publicidade. Quando você reserva por um parceiro, o KINU pode receber uma comissão.
          </p>
        </section>

        <section className="mb-6">
          <h2 className="text-lg font-semibold mb-2 font-['Outfit'] text-foreground">Por quanto tempo</h2>
          <p className="text-muted-foreground font-['Plus_Jakarta_Sans']">
            Enquanto a sua conta existir. Hoje não há prazo automático de expiração.
          </p>
        </section>

        <section className="mb-6">
          <h2 className="text-lg font-semibold mb-2 font-['Outfit'] text-foreground">Crianças</h2>
          <p className="text-muted-foreground font-['Plus_Jakarta_Sans']">
            As viagens guardam a idade das crianças, nunca o nome. A conta do KINU é para maiores de 18 anos.
          </p>
        </section>

        <section className="mb-6">
          <h2 className="text-lg font-semibold mb-2 font-['Outfit'] text-foreground">Seus direitos</h2>
          <ul className="list-disc pl-5 space-y-1 text-muted-foreground font-['Plus_Jakarta_Sans']">
            <li><span className="text-foreground">Excluir:</span> em Perfil → Excluir minha conta, a qualquer momento. A exclusão é imediata e irreversível. Ela apaga sua conta, suas viagens, o registro de uso e seus votos e reações no Clã. Dicas, indicações e roteiros que você compartilhou com o Clã continuam disponíveis, sem nenhuma ligação com você. Feedbacks enviados ficam anônimos;</li>
            <li><span className="text-foreground">Ver, corrigir ou receber uma cópia dos seus dados:</span> escreva para o contato abaixo.</li>
          </ul>
        </section>

        <section className="mb-6">
          <h2 className="text-lg font-semibold mb-2 font-['Outfit'] text-foreground">Contato</h2>
          <p className="text-muted-foreground font-['Plus_Jakarta_Sans']">
            Responsável pelos dados: <a href={`mailto:${CONTATO_EMAIL}`} className="text-primary hover:underline">{CONTATO_EMAIL}</a>
          </p>
        </section>

        <p className="text-center text-xs text-muted-foreground/50 mt-10 font-['Plus_Jakarta_Sans']">
          KINU — The Travel OS 🌿
        </p>
      </main>
    </div>
  );
};

export default Privacidade;
