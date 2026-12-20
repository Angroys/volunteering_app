import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Icon } from '../../components/ui/Icon';
import { AuthLayout } from './AuthLayout';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';

export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const { resetPassword, showToast } = useApp();
  const { t } = useI18n();
  const [step, setStep] = useState<'email' | 'reset' | 'done'>('email');
  const [email, setEmail] = useState('volunteer@example.com');
  const [generatedCode, setGeneratedCode] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');

  const handleSendCode = (e: React.FormEvent) => {
    e.preventDefault();
    const demoCode = String(Math.floor(100000 + Math.random() * 900000));
    setGeneratedCode(demoCode);
    setCode('');
    setError('');
    setStep('reset');
    showToast(t('toast.resetCodeSent', { code: demoCode }));
  };

  const handleReset = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim() !== generatedCode) {
      setError(t('auth.invalidCode'));
      return;
    }
    if (newPassword.length < 6) {
      setError(t('auth.passTooShort'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t('auth.passMismatch'));
      return;
    }
    setError('');
    resetPassword(email, newPassword);
    showToast(t('toast.passwordUpdated'));
    setStep('done');
  };

  return (
    <AuthLayout onLogoClick={() => navigate('/login')}>
      <div className="flex flex-1 flex-col px-5 pb-8 pt-2 md:p-0">
        {step === 'email' && (
          <form onSubmit={handleSendCode} className="flex flex-1 flex-col">
            <h1 className="font-display mb-3 text-[36px] leading-[1.05] text-[#102D24]">
              {t('auth.resetTitle')}
            </h1>
            <p className="mb-6 text-[14px] leading-relaxed font-medium text-[#52665D]">
              {t('auth.resetDesc')}
            </p>
            <Input
              label={t('common.email')}
              icon="mail"
              type="email"
              authBorder
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <div className="mt-auto flex flex-col gap-2 pt-8">
              <Button type="submit" variant="primary" size="lg">
                {t('auth.sendResetCode')}
              </Button>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="h-[46px] w-full text-[14px] font-bold text-[#102D24] underline underline-offset-4 cursor-pointer"
              >
                {t('auth.backToSignIn')}
              </button>
            </div>
          </form>
        )}

        {step === 'reset' && (
          <form onSubmit={handleReset} className="flex flex-1 flex-col">
            <h1 className="font-display mb-3 text-[36px] leading-[1.05] text-[#102D24]">
              {t('auth.newPassTitle')}
            </h1>
            <p className="mb-4 text-[13px] font-medium text-[#52665D]">
              {t('auth.codeSentTo')} <strong className="text-[#102D24]">{email}</strong>.
            </p>
            <div className="mb-4 rounded-[16px] bg-[#E3F5CE] px-4 py-2.5 text-[12px] font-bold text-[#00543B]">
              {t('auth.demoCode', { code: generatedCode })}
            </div>
            <div className="flex flex-col gap-3.5">
              <Input
                label={t('auth.verifCode')}
                icon="pin"
                placeholder={t('auth.verifCodePlaceholder')}
                authBorder
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
              />
              <Input
                label={t('auth.newPassword')}
                icon="lock"
                type="password"
                placeholder={t('auth.minChars')}
                authBorder
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
              <Input
                label={t('auth.confirmNewPass')}
                icon="lock"
                type="password"
                placeholder={t('auth.repeatNewPass')}
                authBorder
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                error={error || undefined}
                required
              />
            </div>
            <div className="mt-auto flex flex-col gap-2 pt-7">
              <Button type="submit" variant="primary" size="lg">
                {t('auth.updatePassword')}
              </Button>
              <button
                type="button"
                onClick={() => setStep('email')}
                className="h-[44px] w-full text-[14px] font-bold text-[#52665D] cursor-pointer"
              >
                {t('auth.useDifferentEmail')}
              </button>
            </div>
          </form>
        )}

        {step === 'done' && (
          <div className="flex flex-1 flex-col pt-4">
            <div className="mb-5 flex h-[60px] w-[60px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
              <Icon name="check_circle" size={30} filled />
            </div>
            <h1 className="font-display mb-3 text-[36px] leading-[1.05] text-[#102D24]">
              {t('auth.passUpdatedTitle')}
            </h1>
            <p className="text-[14px] leading-relaxed font-medium text-[#52665D]">
              {t('auth.passUpdatedDesc', { email })}
            </p>
            <div className="mt-auto pt-8">
              <Button variant="primary" size="lg" onClick={() => navigate('/login')}>
                {t('auth.backToSignIn')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </AuthLayout>
  );
};
