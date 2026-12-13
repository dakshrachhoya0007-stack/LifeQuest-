import React, { useMemo, useState } from 'react';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { useAetheria } from '../context/AetheriaContext';
import { AETHERIA_ART } from '../data/initialAetheriaData';
import {
  Card,
  GhostButton,
  Input,
  Modal,
  PrimaryButton,
  SecondaryButton,
  SegmentedControl,
} from '../components/ui';

type AuthTabMode = 'login' | 'signup';

function getPasswordStrength(pw: string): { score: number; label: string; color: string } {
  if (!pw) return { score: 0, label: 'Enter password', color: '#7C6B9E' };
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10) score += 1;
  if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  score = Math.max(1, score);
  if (score === 1) return { score: 1, label: 'Weak', color: '#F43F5E' };
  if (score === 2) return { score: 2, label: 'Fair', color: '#FBBF24' };
  if (score === 3) return { score: 3, label: 'Strong', color: '#38BDF8' };
  return { score: 4, label: 'Mythic Strong', color: '#34D399' };
}

export const AuthScreen: React.FC = () => {
  const { completeAuthLogin, startSignUpOnboarding, startLoginAsDemo, pushToast } = useAetheria();
  const [mode, setMode] = useState<AuthTabMode>('login');
  const [email, setEmail] = useState('kael@aetheria.quest');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('Aetheria99!');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [legalModal, setLegalModal] = useState<'terms' | 'privacy' | 'forgot' | null>(null);
  const [forgotEmail, setForgotEmail] = useState('');

  const strength = useMemo(() => getPasswordStrength(password), [password]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters.';
    }
    if (mode === 'signup') {
      if (username.trim().length < 2) {
        nextErrors.username = 'Choose a hero name (2+ characters).';
      }
      if (confirmPassword !== password) {
        nextErrors.confirmPassword = 'Passwords do not match.';
      }
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      pushToast({
        title: 'Check Your Scroll',
        subtitle: Object.values(nextErrors)[0],
        tone: 'danger',
      });
      return;
    }

    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      if (mode === 'login') {
        completeAuthLogin(cleanEmail);
      } else {
        startSignUpOnboarding(cleanEmail, username.trim());
      }
    }, 650);
  };

  const handleGoogleSignIn = () => {
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      if (mode === 'signup') {
        startSignUpOnboarding('hero.google@aetheria.quest', username.trim() || 'Vanguard');
      } else {
        startLoginAsDemo();
      }
    }, 550);
  };

  return (
    <div className="min-h-screen bg-[#0B0615] text-[#F5F3FF] flex flex-col">
      {/* Top 35% Hero Art Area */}
      <div className="relative h-[34vh] min-h-[240px] w-full overflow-hidden">
        {!heroImgFailed ? (
          <img
            src={AETHERIA_ART.cliffMoon}
            alt="Hero standing on obsidian cliff under purple moon in Aetheria"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="w-full h-full object-cover object-center"
          />
        ) : (
          <div
            className="w-full h-full"
            style={{ background: 'linear-gradient(160deg, #3B1A78 0%, #1A0F2E 60%, #0B0615 100%)' }}
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0B0615] via-[#0B0615]/35 to-transparent"
        />

        <div className="absolute bottom-4 left-5 right-5 max-w-md mx-auto">
          <p className="font-rajdhani font-bold uppercase tracking-[0.2em] text-[12px] text-[#FBBF24]">
            World of Aetheria
          </p>
          <h1 className="font-cinzel font-bold text-[26px] leading-tight text-[#F5F3FF]">
            {mode === 'login' ? 'Return to Your Quest' : 'Forge Your Legend'}
          </h1>
        </div>
      </div>

      {/* Auth Form Card */}
      <div className="flex-1 px-5 pb-8 -mt-2 max-w-md w-full mx-auto flex flex-col justify-between gap-4">
        <Card variant="highlighted" className="space-y-4">
          <SegmentedControl
            options={[
              { id: 'login', label: 'Login' },
              { id: 'signup', label: 'Sign Up' },
            ]}
            value={mode}
            onChange={next => {
              setMode(next);
              setErrors({});
              if (next === 'signup' && email === 'kael@aetheria.quest') {
                setEmail('');
                setPassword('');
              }
            }}
          />

          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
            {mode === 'signup' && (
              <Input
                label="Hero Username"
                placeholder="e.g. KaelVanguard"
                value={username}
                onChange={e => setUsername(e.target.value)}
                error={errors.username}
              />
            )}

            <Input
              label="Email"
              type="email"
              placeholder="hero@aetheria.quest"
              value={email}
              onChange={e => setEmail(e.target.value)}
              error={errors.email}
            />

            <div>
              <Input
                label="Password"
                isPassword
                placeholder="Enter your password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                error={errors.password}
              />

              {mode === 'signup' && (
                <div className="mt-2">
                  <div className="grid grid-cols-4 gap-1.5">
                    {[1, 2, 3, 4].map(seg => (
                      <div
                        key={seg}
                        className="h-1.5 rounded-full transition-colors duration-200"
                        style={{
                          backgroundColor:
                            strength.score >= seg ? strength.color : 'rgba(124,107,158,0.25)',
                        }}
                      />
                    ))}
                  </div>
                  <p className="text-[11px] mt-1 font-medium" style={{ color: strength.color }}>
                    {strength.label}
                  </p>
                </div>
              )}
            </div>

            {mode === 'signup' && (
              <Input
                label="Confirm Password"
                isPassword
                placeholder="Re-enter password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                error={errors.confirmPassword}
              />
            )}

            {mode === 'login' && (
              <div className="flex items-center justify-between pt-0.5">
                <button
                  type="button"
                  onClick={() => setLegalModal('forgot')}
                  className="text-[12px] font-medium text-[#A78BFA] hover:text-[#F5F3FF] cursor-pointer min-h-[36px]"
                >
                  Forgot password?
                </button>
                <button
                  type="button"
                  onClick={startLoginAsDemo}
                  className="text-[12px] font-semibold text-[#FBBF24] hover:underline cursor-pointer min-h-[36px]"
                >
                  Instant Demo (Kael)
                </button>
              </div>
            )}

            <PrimaryButton type="submit" loading={loading} loadingText="Summoning...">
              {mode === 'login' ? 'Enter Aetheria' : 'Begin Your Journey'}
            </PrimaryButton>
          </form>

          <div className="flex items-center gap-3 text-[11px] text-[#7C6B9E] uppercase font-rajdhani tracking-widest">
            <span className="h-px flex-1 bg-white/10" />
            <span>or</span>
            <span className="h-px flex-1 bg-white/10" />
          </div>

          <SecondaryButton
            fullWidth
            onClick={handleGoogleSignIn}
            leftIcon={<Sparkles className="w-4 h-4 text-[#FBBF24]" />}
          >
            Continue with Google
          </SecondaryButton>
        </Card>

        <footer className="text-center text-[12px] text-[#7C6B9E] flex items-center justify-center gap-3 pb-safe">
          <GhostButton onClick={() => setLegalModal('terms')} className="text-[12px]">
            Terms
          </GhostButton>
          <span aria-hidden="true">·</span>
          <GhostButton onClick={() => setLegalModal('privacy')} className="text-[12px]">
            Privacy
          </GhostButton>
        </footer>
      </div>

      {/* Terms / Privacy / Forgot Modals */}
      <Modal
        isOpen={legalModal !== null}
        onClose={() => setLegalModal(null)}
        title={
          legalModal === 'forgot'
            ? 'Reset Portal Key'
            : legalModal === 'terms'
            ? 'Terms of Service'
            : 'Privacy Scroll'
        }
      >
        {legalModal === 'forgot' ? (
          <div className="space-y-4">
            <p className="text-[13px] text-[#B8A9D9]">
              Enter your email address and we will send a recovery sigil link.
            </p>
            <Input
              label="Email"
              type="email"
              placeholder="kael@aetheria.quest"
              value={forgotEmail}
              onChange={e => setForgotEmail(e.target.value)}
            />
            <PrimaryButton
              onClick={() => {
                setLegalModal(null);
                pushToast({
                  title: 'Recovery Link Sent',
                  subtitle: forgotEmail ? `Check ${forgotEmail}` : 'Check your inbox.',
                  tone: 'success',
                });
              }}
            >
              Send Reset Link
            </PrimaryButton>
          </div>
        ) : (
          <div className="space-y-4 text-[13px] text-[#B8A9D9]">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 text-[#34D399] shrink-0 mt-0.5" />
              <p>
                {legalModal === 'terms'
                  ? 'LifeQuest: World of Aetheria transforms workouts, nutrition logs, and daily habits into personal RPG progression. Consult a physician before starting intense physical training.'
                  : 'Your fitness profile, workouts, meals, and guild messages stay private to your account settings. You may export or delete your account anytime in Settings.'}
              </p>
            </div>
            <SecondaryButton fullWidth onClick={() => setLegalModal(null)}>
              Close
            </SecondaryButton>
          </div>
        )}
      </Modal>
    </div>
  );
};
