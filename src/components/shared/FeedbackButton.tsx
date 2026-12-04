import { useEffect, useState } from 'react';
import { Send, Star } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { kinuBeta } from '@/integrations/kinu-beta/client';
import { loadJson } from '@/lib/safeStorage';
import { getActiveTrip, subscribeTrips } from '@/lib/tripStore';
import { trackEvent } from '@/lib/kinuEvents';
import { EVENTO_ABRIR_FEEDBACK } from '@/lib/modoApp';

const FEEDBACK_WHATSAPP = '5511981362866';

export const FeedbackButton = ({ semAba = false }: { semAba?: boolean }) => {
  const [testerName, setTesterName] = useState(() => localStorage.getItem('kinu_tester_name') || '');
  const [isOpen, setIsOpen] = useState(false);
  // M36c: o cabeçalho do modo assistente abre este mesmo formulário.
  useEffect(() => {
    const abrir = () => setIsOpen(true);
    window.addEventListener(EVENTO_ABRIR_FEEDBACK, abrir);
    return () => window.removeEventListener(EVENTO_ABRIR_FEEDBACK, abrir);
  }, []);
  const [rating, setRating] = useState(0);
  const [category, setCategory] = useState('');
  const [message, setMessage] = useState('');
  const [missingFeature, setMissingFeature] = useState('');
  const [improvement, setImprovement] = useState('');
  const [wantedDestination, setWantedDestination] = useState('');
  const [page, setPage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [activeTrip, setActiveTrip] = useState<any>(null);
  // Trava de envio: um toque duplo no botão chegava a gravar o feedback duas vezes.
  const [sending, setSending] = useState(false);

  // Monta fora do <Routes> (App.tsx:74), logo nunca desmonta: sem o sino, a leitura
  // de mount seria uma leitura por sessão inteira e o feedback anexaria a viagem velha.
  useEffect(() => {
    const load = () => setActiveTrip(getActiveTrip());

    load();
    return subscribeTrips(load);
  }, []);

  const categories = [
    { id: 'bug', label: '🐛 Bug', desc: 'Algo quebrou' },
    { id: 'confusing', label: '😕 Confuso', desc: 'Não entendi' },
    { id: 'suggestion', label: '💡 Sugestão', desc: 'Ideia de melhoria' },
    { id: 'love', label: '❤️ Adorei', desc: 'Algo que gostei' },
  ];

  const handleSubmit = async () => {
    if (sending) return;
    if (!category || !message.trim()) {
      toast.error('Selecione uma categoria e escreva seu feedback');
      return;
    }
    if (!testerName.trim()) {
      toast.error('Informe seu nome');
      return;
    }

    const trimmedName = testerName.trim();
    localStorage.setItem('kinu_tester_name', trimmedName);

    // A trava liga antes de qualquer await: posta só na linha do insert, o segundo
    // toque passaria pelo guard enquanto a sessão ainda está sendo lida (:105).
    setSending(true);

    const pagePath = page || window.location.pathname;
    const screenSize = `${window.innerWidth}x${window.innerHeight}`;
    const appVersion = 'v0.1.0';

    // Antes dos dois envios, de propósito: o feedback é salvo no aparelho mesmo sem rede
    // (:111), então o fato "mandou feedback" já é verdade aqui — e nenhum `await` fica
    // entre o clique e o evento. Chamada direta ao emissor: um ponto de emissão, uma prop.
    trackEvent('cla.feedback_sent', { page: pagePath });

    const trimmedMissing = missingFeature.trim().slice(0, 1000);
    const trimmedImprovement = improvement.trim().slice(0, 1000);
    let composedMessage = message.trim();
    if (trimmedMissing) {
      composedMessage += `\n\n[Sente falta]: ${trimmedMissing}`;
    }
    if (trimmedImprovement) {
      composedMessage += `\n\n[Deveria melhorar]: ${trimmedImprovement}`;
    }

    const trimmedDestination = wantedDestination.trim().slice(0, 60);
    if (trimmedDestination) {
      trackEvent('cla.wanted_destination', { destination: trimmedDestination });
    }

    const feedbackRecord = {
      id: `fb-${Date.now()}`,
      timestamp: new Date().toISOString(),
      tester_name: trimmedName,
      rating,
      category,
      message: composedMessage,
      page: pagePath,
      userAgent: navigator.userAgent,
      screenSize,
      appVersion,
    };

    // Uma sessão só: dela saem o user_id do insert (kinu-beta, public.feedback) e o
    // header do feedback-notify. Sem sessão, o insert falha por RLS e o notify sai
    // sem header — mesmo comportamento de antes, sem bloquear nada.
    let userId: string | null = null;
    let kinuHeaders: Record<string, string> = {};
    try {
      const { data } = await kinuBeta.auth.getSession();
      userId = data?.session?.user?.id ?? null;
      const token = data?.session?.access_token;
      if (token) kinuHeaders = { 'x-kinu-authorization': `Bearer ${token}` };
    } catch {
      // sessão indisponível: segue sem user_id e sem header
    }

    let success = false;
    try {
      // message = só o texto do usuário. "Sente falta"/"Deveria melhorar" e os
      // metadados de tela/aparelho viram chaves do context jsonb.
      const { error } = await kinuBeta.from('feedback').insert({
        user_id: userId,
        tester_name: trimmedName,
        message: message.trim(),
        rating: rating > 0 ? rating : null,
        wanted_destination: trimmedDestination || null,
        context: {
          category,
          missing_feature: trimmedMissing || null,
          improvement: trimmedImprovement || null,
          page: pagePath,
          trip_id: activeTrip?.id ?? null,
          user_agent: navigator.userAgent,
          screen_size: screenSize,
          app_version: appVersion,
        },
      } as never);
      if (error) {
        console.warn('feedback insert failed', error);
      }
      success = !error;
    } catch (err) {
      console.warn('feedback insert failed', err);
      success = false;
    } finally {
      setSending(false);
    }

    // Fire-and-forget instant notification (always send, even if table insert fails)
    // Payload inalterado: o texto composto (com [Sente falta]/[Deveria melhorar])
    // continua indo para o WhatsApp/e-mail como hoje.
    supabase.functions.invoke('feedback-notify', {
      headers: kinuHeaders,
      body: {
        tester_name: trimmedName,
        rating,
        category,
        message: composedMessage,
        page: pagePath,
      },
    }).catch((err) => console.error('feedback-notify invoke failed', err));

    const existing = loadJson<any[]>('kinu_feedback', []);
    existing.push(feedbackRecord);
    localStorage.setItem('kinu_feedback', JSON.stringify(existing));

    setSubmitted(true);
    if (success) {
      toast.success('Feedback enviado!');
    } else {
      toast.error('Sem conexão — feedback salvo no aparelho');
    }

    setTimeout(() => {
      setIsOpen(false);
      setSubmitted(false);
      setRating(0);
      setCategory('');
      setMessage('');
      setMissingFeature('');
      setImprovement('');
      setWantedDestination('');
      setPage('');
    }, 1500);
  };

  return (
    <>
      {/* Edge tab — mesma aba lateral em todas as larguras.
          Substitui o antigo FAB redondo do mobile, que sobrepunha cards na zona
          inferior direita (bottom-44) e competia com o FAB do KINU AI.
          Largura tocável: line-height do text-sm (20px) + 12px de padding de cada
          lado = 44px, no mínimo do HIG. Em writing-mode vertical-rl o padding
          horizontal é que define a largura. C.2.2: no meio da tela cobria as ações
          do card do cockpit; desce para logo acima do FAB (bottom 6rem). */}
      {!semAba && <button
        onClick={() => setIsOpen(true)}
        className="flex fixed right-0 bottom-[calc(10rem+env(safe-area-inset-bottom))] z-40 bg-amber-500 text-white shadow-lg shadow-amber-500/30 hover:bg-amber-600 transition-colors rounded-l-lg items-center justify-center font-semibold text-sm tracking-wide"
        style={{ writingMode: 'vertical-rl', padding: '12px' }}
        aria-label="Enviar feedback"
      >
        Feedback
      </button>}

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-md mx-auto max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold font-['Outfit']">📝 Feedback Beta</DialogTitle>
          </DialogHeader>

          {submitted ? (
            <div className="py-8 text-center space-y-2">
              <div className="text-4xl">🎉</div>
              <p className="font-semibold text-foreground">Obrigado!</p>
              <p className="text-sm text-muted-foreground">Seu feedback foi salvo.</p>
            </div>
          ) : (
            <div className="space-y-5">
              {!localStorage.getItem('kinu_tester_name') && (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-foreground">Seu nome <span className="text-destructive">*</span></p>
                  <input
                    type="text"
                    value={testerName}
                    onChange={(e) => setTesterName(e.target.value)}
                    placeholder="Como podemos te chamar?"
                    className="w-full px-3 py-2 bg-background border border-border rounded-xl text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary placeholder:text-muted-foreground"
                  />
                </div>
              )}

              {/* Star Rating */}
              <div className="space-y-2">
                <p className="text-sm font-medium text-foreground">Como está a experiência?</p>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map(n => (
                    <button key={n} onClick={() => setRating(n)} className="p-1 transition-transform hover:scale-110">
                      <Star size={24} className={n <= rating ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/30'} />
                    </button>
                  ))}
                </div>
              </div>

              {/* Category */}
              <div className="space-y-2">
                <p className="text-sm font-medium text-foreground">Tipo de feedback:</p>
                <div className="grid grid-cols-2 gap-2">
                  {categories.map(cat => (
                    <button
                      key={cat.id}
                      onClick={() => setCategory(cat.id)}
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        category === cat.id
                          ? 'border-primary bg-primary/10'
                          : 'border-border hover:border-primary/30'
                      }`}
                    >
                      <span className="text-sm font-medium">{cat.label}</span>
                      <p className="text-xs text-muted-foreground">{cat.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Page selector */}
              <div className="space-y-2">
                <p className="text-sm font-medium text-foreground">Sobre qual tela?</p>
                <select
                  value={page}
                  onChange={(e) => setPage(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-border rounded-xl text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="">Tela atual ({window.location.pathname})</option>
                  <option value="/planejar">Criação de viagem (Wizard)</option>
                  <option value="/viagens-painel">Painel da viagem</option>
                  <option value="/viagens-roteiro">Roteiro detalhado</option>
                  <option value="/viagens-financeiro">Aba Financeiro</option>
                  <option value="/viagens-preparacao">Aba Preparação</option>
                  <option value="/cla">Clã / Comunidade</option>
                  <option value="/dashboard">Dashboard / Home</option>
                  <option value="/pdf">PDF Export</option>
                  <option value="/kinu-ai">KINU AI Chat</option>
                  <option value="/geral">Geral / App inteiro</option>
                </select>
              </div>

              {/* Message */}
              <div className="space-y-2">
                <p className="text-sm font-medium text-foreground">Descreva:</p>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Ex: O botão de confirmar não apareceu quando cliquei..."
                  rows={3}
                  className="w-full px-3 py-2 bg-background border border-border rounded-xl text-foreground text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary placeholder:text-muted-foreground"
                />
              </div>

              {/* Optional research fields */}
              <div className="space-y-2">
                <p className="text-sm font-medium text-foreground">Qual funcionalidade você sente falta no KINU?</p>
                <textarea
                  value={missingFeature}
                  onChange={(e) => setMissingFeature(e.target.value)}
                  placeholder="Opcional"
                  rows={2}
                  className="w-full px-3 py-2 bg-background border border-border rounded-xl text-foreground text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary placeholder:text-muted-foreground"
                />
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium text-foreground">O que já existe mas deveria melhorar?</p>
                <textarea
                  value={improvement}
                  onChange={(e) => setImprovement(e.target.value)}
                  placeholder="Opcional"
                  rows={2}
                  className="w-full px-3 py-2 bg-background border border-border rounded-xl text-foreground text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary placeholder:text-muted-foreground"
                />
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium text-foreground">Qual destino você quer ver no KINU?</p>
                <input
                  type="text"
                  value={wantedDestination}
                  onChange={(e) => setWantedDestination(e.target.value.slice(0, 60))}
                  placeholder="ex.: Recife, Buenos Aires, Punta Cana"
                  maxLength={60}
                  className="w-full px-3 py-2 bg-background border border-border rounded-xl text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary placeholder:text-muted-foreground"
                />
              </div>

      <button
        onClick={handleSubmit}
        disabled={sending}
        aria-busy={sending}
        className="w-full py-3 bg-primary text-primary-foreground rounded-xl font-semibold flex items-center justify-center gap-2 hover:bg-primary/90 transition-colors"
      >
        <Send size={16} />
        {sending ? 'Enviando…' : 'Enviar Feedback'}
      </button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};
