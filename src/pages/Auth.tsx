
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Loader2, Eye, EyeOff, MailCheck, RefreshCw } from "lucide-react";
import logo from "@/assets/logo-fisioaccordo.png";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { withAuthRetry, isServerError, SERVER_BUSY_MESSAGE } from "@/lib/authRetry";

import { messaggioErrore } from '@/lib/errors';
const Auth = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(false);
  // Dalla landing (/inizia) si arriva con ?registrati=1: si apre «Crea account».
  const [activeTab, setActiveTab] = useState<'signin' | 'signup'>(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('registrati') === '1' ? 'signup' : 'signin');
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  // Evidenzia la casella dei termini se si preme "Crea account" senza spuntarla:
  // prima il pulsante restava sbiadito e non succedeva nulla, senza spiegazioni.
  const [termsMissing, setTermsMissing] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  // Email per cui e stato chiesto il recupero: Supabase risponde "ok" anche se
  // l'account non esiste (per non rivelare chi e iscritto), quindi diciamo
  // all'utente cosa fare se l'email non arriva.
  const [forgotSentTo, setForgotSentTo] = useState<string | null>(null);
  const [forgotLoading, setForgotLoading] = useState(false);
  // post-signup state
  const [emailSent, setEmailSent] = useState(false);
  const [sentToEmail, setSentToEmail] = useState('');
  // email-not-confirmed state
  const [emailNotConfirmed, setEmailNotConfirmed] = useState(false);
  const [loginError, setLoginError] = useState<'invalid_credentials' | 'email_not_confirmed' | 'server_busy' | null>(null);
  const [resendLoading, setResendLoading] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    firstName: '',
    lastName: '',
    clinicName: ''
  });

  // Redirect to home if already authenticated (reactive via AuthContext)
  useEffect(() => {
    if (!authLoading && user) navigate('/');
  }, [user, authLoading, navigate]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    if (e.target.name === 'email' || e.target.name === 'password') {
      setEmailNotConfirmed(false);
      setLoginError(null);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreedToTerms) {
      setTermsMissing(true);
      document.getElementById('terms-box')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      toast({ title: "Manca un passaggio", description: "Spunta la casella dei termini per creare l'account.", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const redirectUrl = `${window.location.origin}/`;
      const { data, error } = await withAuthRetry(() => supabase.auth.signUp({
        email: formData.email,
        password: formData.password,
        options: {
          emailRedirectTo: redirectUrl,
          data: { first_name: formData.firstName, last_name: formData.lastName, clinic_name: formData.clinicName }
        }
      }));
      if (error) {
        if (error.message.includes('already registered') || (error as any).code === 'user_already_exists') {
          toast({ title: "Email già registrata", description: "Hai già un account! Ti portiamo al Login." });
          setActiveTab('signin');
          return;
        }
        if (isServerError(error)) {
          toast({ title: "Registrazione non completata", description: SERVER_BUSY_MESSAGE, variant: "destructive" });
          return;
        }
        toast({ title: "Registrazione non riuscita", description: messaggioErrore(error), variant: "destructive" });
      } else if (data.user && data.user.identities && data.user.identities.length === 0) {
        // Supabase returns a fake user with no identities when email already exists
        toast({ title: "Email già registrata", description: "Hai già un account! Ti portiamo al Login." });
        setActiveTab('signin');
      } else {
        setSentToEmail(formData.email);
        setEmailSent(true);
      }
    } catch {
      toast({ title: "Registrazione non completata", description: SERVER_BUSY_MESSAGE, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setLoginError(null);
    setEmailNotConfirmed(false);
    try {
      const { error } = await withAuthRetry(() => supabase.auth.signInWithPassword({ email: formData.email, password: formData.password }));
      if (error) {
        if (isServerError(error)) {
          setLoginError('server_busy');
        } else if (error.message.includes('Email not confirmed') || (error as any).code === 'email_not_confirmed') {
          setEmailNotConfirmed(true);
          setLoginError('email_not_confirmed');
        } else {
          setLoginError('invalid_credentials');
        }
      } else {
        toast({ title: "Benvenuto!", description: "Accesso effettuato con successo" });
        // Navigation happens automatically via useEffect when AuthContext updates
      }
    } catch {
      setLoginError('server_busy');
    } finally {
      setLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    setResendLoading(true);
    try {
      const { error } = await withAuthRetry(() => supabase.auth.resend({ type: 'signup', email: formData.email }));
      if (error) {
        toast({ title: "Errore", description: isServerError(error) ? SERVER_BUSY_MESSAGE : messaggioErrore(error), variant: "destructive" });
      } else {
        toast({ title: "Email inviata!", description: "Controlla la tua casella di posta e la cartella spam." });
        setEmailNotConfirmed(false);
        setSentToEmail(formData.email);
        setEmailSent(true);
      }
    } catch {
      toast({ title: "Errore", description: "Impossibile inviare l'email", variant: "destructive" });
    } finally {
      setResendLoading(false);
    }
  };

  /* ── Shared field label ── */
  const FieldLabel: React.FC<{ children: React.ReactNode; htmlFor?: string }> = ({ children, htmlFor }) => (
    <label
      htmlFor={htmlFor}
      className="block text-[10px] font-black uppercase mb-1.5"
      style={{ color: 'var(--ink2)', letterSpacing: '0.8px' }}
    >
      {children}
    </label>
  );

  const inputStyle: React.CSSProperties = {
    backgroundColor: 'var(--bg)',
    border: '1px solid var(--line)',
    borderRadius: '9px',
    color: 'var(--ink)',
    fontSize: '12px',
    fontWeight: 500,
    fontFamily: 'Montserrat, sans-serif',
  };

  // Show loading spinner while checking auth state
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: 'var(--bg)' }}>
        <Loader2 className="h-8 w-8 animate-spin" style={{ color: 'var(--viola)' }} />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ backgroundColor: 'var(--bg)' }}>
      <div className="w-full max-w-md">

        {/* ── Logo / brand ── */}
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <img src={logo} alt="FisioAccordo PoliPartner Logo" className="h-14 w-auto" />
          </div>
          <p className="text-[13px] font-medium" style={{ color: 'var(--ink3)' }}>
            Genera contenuti professionali per i tuoi social media
          </p>
        </div>

        {/* ── Card ── */}
        <div
          className="rounded-2xl overflow-hidden"
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--line)',
            boxShadow: '0 2px 12px rgba(85,70,151,0.07)',
          }}
        >
          {/* ── Email sent state ── */}
          {emailSent ? (
            <div className="p-8 text-center space-y-4">
              <div className="flex justify-center">
                <div className="w-14 h-14 rounded-2xl flex items-center justify-center" style={{ backgroundColor: 'var(--viola-dim)' }}>
                  <MailCheck className="w-7 h-7" style={{ color: 'var(--viola)' }} />
                </div>
              </div>
              <div>
                <h2 className="text-[16px] font-black mb-1" style={{ color: 'var(--ink)' }}>Controlla la tua email</h2>
                <p className="text-[12px] leading-relaxed" style={{ color: 'var(--ink3)' }}>
                  Abbiamo inviato un link di conferma a<br />
                  <span className="font-semibold" style={{ color: 'var(--ink)' }}>{sentToEmail}</span>
                </p>
              </div>
              <div className="p-3 rounded-xl text-[11px] leading-relaxed" style={{ backgroundColor: 'var(--viola-dim)', color: 'var(--ink3)' }}>
                Clicca il link nell'email per attivare l'account. Controlla anche la cartella <strong>spam</strong> o <strong>promozioni</strong>.
              </div>
              <button
                onClick={() => { setEmailSent(false); setActiveTab('signin'); }}
                className="w-full text-white text-[12px] font-black uppercase py-3.5 rounded-xl"
                style={{ backgroundColor: 'var(--rosa)' }}
              >
                Torna al Login
              </button>
              <button
                onClick={async () => {
                  setResendLoading(true);
                  try {
                    await supabase.auth.resend({ type: 'signup', email: sentToEmail });
                    toast({ title: "Email reinviata!", description: "Controlla la tua casella di posta." });
                  } catch {
                    toast({ title: "Errore", description: "Impossibile reinviare", variant: "destructive" });
                  } finally {
                    setResendLoading(false);
                  }
                }}
                disabled={resendLoading}
                className="w-full text-[11px] font-semibold flex items-center justify-center gap-1.5 py-2 disabled:opacity-50"
                style={{ color: 'var(--ink3)', background: 'transparent', border: 'none' }}
              >
                {resendLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                Non hai ricevuto l'email? Reinvia
              </button>
            </div>
          ) : (
            <>
              {/* Tab switcher */}
              <div style={{ borderBottom: '1.5px solid var(--line)' }} className="flex">
                {(['signin', 'signup'] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => { setActiveTab(tab); setEmailNotConfirmed(false); }}
                    className="flex-1 py-3 text-[11px] font-black uppercase relative transition-colors"
                    style={{
                      color: activeTab === tab ? 'var(--ink)' : 'var(--ink3)',
                      letterSpacing: '0.6px',
                      background: 'transparent',
                      border: 'none',
                    }}
                  >
                    {tab === 'signin' ? 'Accedi' : 'Registrati'}
                    {activeTab === tab && (
                      <span
                        className="absolute bottom-[-1.5px] left-0 right-0 h-[2px] rounded-t"
                        style={{ backgroundColor: 'var(--rosa)' }}
                      />
                    )}
                  </button>
                ))}
              </div>

              <div className="p-6">
                {activeTab === 'signin' && (
                  <form onSubmit={handleSignIn} className="space-y-4">
                    <div>
                      <FieldLabel htmlFor="email-signin">Email</FieldLabel>
                      <Input id="email-signin" type="email" name="email" value={formData.email} onChange={handleInputChange} style={inputStyle} placeholder="tua-email@esempio.com" required />
                    </div>
                    <div>
                      <FieldLabel htmlFor="pwd-signin">Password</FieldLabel>
                      <div className="relative">
                        <Input id="pwd-signin" type={showPassword ? "text" : "password"} name="password" value={formData.password} onChange={handleInputChange} style={{ ...inputStyle, paddingRight: '40px' }} placeholder="••••••••" required />
                        <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--ink3)' }}>
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Persistent error banner */}
                    {loginError && (
                      <div
                        className="p-3 rounded-xl space-y-2"
                        style={{
                          backgroundColor: loginError === 'email_not_confirmed' ? 'var(--viola-dim)' : 'rgba(230,0,126,0.07)',
                          border: `1px solid ${loginError === 'email_not_confirmed' ? 'var(--line)' : 'rgba(230,0,126,0.2)'}`,
                        }}
                      >
                        {loginError === 'server_busy' ? (
                          <p className="text-[11px] font-semibold" style={{ color: 'var(--ink)' }}>
                            ⏳ {SERVER_BUSY_MESSAGE}
                          </p>
                        ) : loginError === 'invalid_credentials' ? (
                          <>
                            <p className="text-[11px] font-semibold" style={{ color: 'var(--ink)' }}>
                              🔑 Email o password non corretti
                            </p>
                            <button
                              type="button"
                              onClick={() => setShowForgotPassword(true)}
                              className="flex items-center gap-1.5 text-[11px] font-black uppercase py-2 px-3 rounded-lg w-full justify-center"
                              style={{ backgroundColor: 'var(--rosa)', color: 'white' }}
                            >
                              Reimposta Password →
                            </button>
                            <button
                              type="button"
                              onClick={handleResendConfirmation}
                              disabled={resendLoading}
                              className="flex items-center gap-1.5 text-[11px] font-semibold underline w-full justify-center disabled:opacity-50"
                              style={{ color: 'var(--ink3)', background: 'transparent', border: 'none', padding: 0 }}
                            >
                              {resendLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                              Oppure: reinvia email di conferma
                            </button>
                          </>
                        ) : (
                          <>
                            <p className="text-[11px] font-semibold" style={{ color: 'var(--ink)' }}>
                              ✉️ Email non ancora confermata
                            </p>
                            <p className="text-[11px]" style={{ color: 'var(--ink3)' }}>
                              Controlla la tua casella di posta (anche spam) e clicca il link di conferma.
                            </p>
                            <button
                              type="button"
                              onClick={handleResendConfirmation}
                              disabled={resendLoading}
                              className="flex items-center gap-1.5 text-[11px] font-semibold underline disabled:opacity-50"
                              style={{ color: 'var(--viola)', background: 'transparent', border: 'none', padding: 0 }}
                            >
                              {resendLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                              Reinvia email di conferma
                            </button>
                          </>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <Checkbox id="rememberMe" checked={rememberMe} onCheckedChange={(c) => setRememberMe(c as boolean)} />
                        <label htmlFor="rememberMe" className="text-[11px] font-medium cursor-pointer" style={{ color: 'var(--ink3)' }}>
                          Ricordami
                        </label>
                      </div>
                      <button type="button" onClick={() => setShowForgotPassword(true)} className="text-[11px] font-semibold underline" style={{ color: 'var(--viola)' }}>
                        Password dimenticata?
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full text-white text-[12px] font-black uppercase py-3.5 rounded-xl flex items-center justify-center gap-2 disabled:opacity-60 transition-opacity"
                      style={{ backgroundColor: 'var(--rosa)', letterSpacing: '0.6px' }}
                    >
                      {loading ? <><Loader2 className="h-4 w-4 animate-spin" />Accesso in corso...</> : 'Accedi'}
                    </button>
                  </form>
                )}

                {activeTab === 'signup' && (
                  <form onSubmit={handleSignUp} className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <FieldLabel>Nome</FieldLabel>
                        <Input type="text" name="firstName" value={formData.firstName} onChange={handleInputChange} style={inputStyle} placeholder="Mario" required />
                      </div>
                      <div>
                        <FieldLabel>Cognome</FieldLabel>
                        <Input type="text" name="lastName" value={formData.lastName} onChange={handleInputChange} style={inputStyle} placeholder="Rossi" required />
                      </div>
                    </div>
                    <div>
                      <FieldLabel>Studio / Clinica</FieldLabel>
                      <Input type="text" name="clinicName" value={formData.clinicName} onChange={handleInputChange} style={inputStyle} placeholder="Studio XYZ (fisioterapia, nutrizione, personal training...)" />
                    </div>
                    <div>
                      <FieldLabel>Email</FieldLabel>
                      <Input type="email" name="email" value={formData.email} onChange={handleInputChange} style={inputStyle} placeholder="tua-email@esempio.com" required />
                    </div>
                    <div>
                      <FieldLabel>Password</FieldLabel>
                      <div className="relative">
                        <Input type={showPassword ? "text" : "password"} name="password" value={formData.password} onChange={handleInputChange} style={{ ...inputStyle, paddingRight: '40px' }} placeholder="Min. 6 caratteri" required />
                        <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--ink3)' }}>
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div
                      id="terms-box"
                      className="p-4 rounded-xl space-y-2 cursor-pointer"
                      style={{
                        backgroundColor: termsMissing ? 'rgba(220,38,38,0.06)' : 'var(--viola-dim)',
                        border: termsMissing ? '2px solid #dc2626' : '1px solid var(--line)',
                      }}
                    >
                      {termsMissing && (
                        <p className="text-[12px] font-bold" style={{ color: '#dc2626' }}>
                          ☝️ Spunta qui per continuare
                        </p>
                      )}
                      <div className="flex items-start space-x-2">
                        <Checkbox
                          id="terms"
                          className="h-5 w-5 mt-0.5 shrink-0"
                          checked={agreedToTerms}
                          onCheckedChange={(c) => { setAgreedToTerms(c as boolean); if (c) setTermsMissing(false); }}
                        />
                        <label htmlFor="terms" className="text-[11px] leading-relaxed cursor-pointer" style={{ color: 'var(--ink3)' }}>
                          Accetto i <a href="/terms" className="underline font-semibold" style={{ color: 'var(--viola)' }}>Termini di Servizio</a>, la{' '}
                          <a href="/privacy" className="underline font-semibold" style={{ color: 'var(--viola)' }}>Privacy Policy</a> e autorizzo
                          Cimmi LLC a trattare i miei dati personali per l'erogazione del servizio,
                          comunicazioni commerciali e analisi statistica dei contenuti generati.
                        </label>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full text-white text-[12px] font-black uppercase py-3.5 rounded-xl flex items-center justify-center gap-2 disabled:opacity-50 transition-opacity"
                      style={{ backgroundColor: 'var(--rosa)', letterSpacing: '0.6px' }}
                    >
                      {loading ? <><Loader2 className="h-4 w-4 animate-spin" />Registrazione in corso...</> : 'Crea Account'}
                    </button>
                  </form>
                )}
              </div>
            </>
          )}
        </div>

        {/* ── Footer note ── */}
        <div className="text-center mt-6 space-y-1">
          <p className="text-[12px] font-medium" style={{ color: 'var(--ink3)' }}>
            Crea contenuti professionali per Instagram, LinkedIn e Facebook
          </p>
          <p className="text-[11px]" style={{ color: 'var(--ink3)' }}>
            Copywriting AI + immagini generate automaticamente
          </p>
        </div>

        <div
          className="mt-6 p-4 rounded-xl"
          style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)' }}
        >
          <p className="text-[10px] text-center leading-relaxed" style={{ color: 'var(--ink3)' }}>
            © {new Date().getFullYear()} Cimmi LLC. Tutti i diritti riservati. |{' '}
            <a href="/privacy" className="underline" style={{ color: 'var(--viola)' }}>Privacy Policy</a> |{' '}
            <a href="/terms" className="underline" style={{ color: 'var(--viola)' }}>Termini di Servizio</a>
          </p>
        </div>

        {/* ── Forgot password dialog ── */}
        <Dialog open={showForgotPassword} onOpenChange={(o) => { setShowForgotPassword(o); if (!o) setForgotSentTo(null); }}>
          <DialogContent style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)' }}>
            <DialogHeader>
              <DialogTitle style={{ color: 'var(--ink)', fontWeight: 800 }}>Reimposta Password</DialogTitle>
              <DialogDescription style={{ color: 'var(--ink3)' }}>
                Inserisci la tua email e ti invieremo un link per reimpostare la password.
              </DialogDescription>
            </DialogHeader>
            {forgotSentTo ? (
              <div className="space-y-3 mt-2">
                <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--viola-dim)', border: '1px solid var(--line)' }}>
                  <p className="text-[12px] font-semibold" style={{ color: 'var(--ink)' }}>
                    Se <strong>{forgotSentTo}</strong> ha un account, il link arriva entro un paio di minuti.
                  </p>
                  <p className="text-[11px] mt-1.5" style={{ color: 'var(--ink3)' }}>
                    Controlla anche Spam e Promozioni. Il mittente è "Fisioaccordo Social Manager AI".
                  </p>
                </div>
                <p className="text-[12px] font-semibold" style={{ color: 'var(--ink)' }}>
                  Non arriva nulla? Probabilmente con questa email non ti sei ancora registrato.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setFormData({ ...formData, email: forgotSentTo });
                    setActiveTab('signup');
                    setShowForgotPassword(false);
                    setForgotSentTo(null);
                    setForgotEmail('');
                  }}
                  className="w-full text-white text-[12px] font-black uppercase py-3 rounded-xl"
                  style={{ backgroundColor: 'var(--rosa)' }}
                >
                  Registrati con questa email
                </button>
                <button
                  type="button"
                  onClick={() => setForgotSentTo(null)}
                  className="w-full text-[11px] font-semibold underline"
                  style={{ color: 'var(--ink3)', background: 'transparent', border: 'none' }}
                >
                  Ho sbagliato email, riprova
                </button>
              </div>
            ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setForgotLoading(true);
                try {
                  const { error } = await withAuthRetry(() => supabase.auth.resetPasswordForEmail(forgotEmail, {
                    redirectTo: `${window.location.origin}/reset-password`
                  }));
                  if (error) {
                    toast({ title: "Email non inviata", description: isServerError(error) ? SERVER_BUSY_MESSAGE : messaggioErrore(error), variant: "destructive" });
                  } else {
                    setForgotSentTo(forgotEmail.trim());
                  }
                } catch {
                  toast({ title: "Email non inviata", description: SERVER_BUSY_MESSAGE, variant: "destructive" });
                } finally {
                  setForgotLoading(false);
                }
              }}
              className="space-y-4 mt-2"
            >
              <div>
                <label className="block text-[10px] font-black uppercase mb-1.5" style={{ color: 'var(--ink2)', letterSpacing: '0.8px' }}>Email</label>
                <Input
                  type="email"
                  value={forgotEmail}
                  onChange={e => setForgotEmail(e.target.value)}
                  placeholder="tua-email@esempio.com"
                  required
                  style={{
                    backgroundColor: 'var(--bg)',
                    border: '1px solid var(--line)',
                    borderRadius: '9px',
                    color: 'var(--ink)',
                    fontSize: '12px',
                  }}
                />
              </div>
              <button
                type="submit"
                disabled={forgotLoading}
                className="w-full text-white text-[12px] font-black uppercase py-3 rounded-xl flex items-center justify-center gap-2 disabled:opacity-60"
                style={{ backgroundColor: 'var(--rosa)' }}
              >
                {forgotLoading ? <><Loader2 className="h-4 w-4 animate-spin" />Invio in corso...</> : 'Invia Link di Recupero'}
              </button>
            </form>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
};

export default Auth;
