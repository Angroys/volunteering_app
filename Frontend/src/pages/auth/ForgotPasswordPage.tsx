import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Icon } from '../../components/ui/Icon';
import { AuthLayout } from './AuthLayout';
import { useApp } from '../../store/AppContext';

export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const { resetPassword, showToast } = useApp();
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
    showToast(`Reset code sent (demo): ${demoCode}`);
  };

  const handleReset = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim() !== generatedCode) {
      setError('Invalid verification code. Check the code shown in the toast.');
      return;
    }
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setError('');
    resetPassword(email, newPassword);
    showToast('Password updated successfully!');
    setStep('done');
  };

  return (
    <AuthLayout onLogoClick={() => navigate('/login')}>
      <div className="flex flex-1 flex-col px-5 pb-8 pt-2 md:p-0">
        {step === 'email' && (
          <form onSubmit={handleSendCode} className="flex flex-1 flex-col">
            <h1 className="font-display mb-3 text-[36px] leading-[1.05] text-[#102D24]">
              RESET PASSWORD
            </h1>
            <p className="mb-6 text-[14px] leading-relaxed font-medium text-[#52665D]">
              Enter your account email and we’ll send a 6-digit verification code.
            </p>
            <Input
              label="Email address"
              icon="mail"
              type="email"
              authBorder
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <div className="mt-auto flex flex-col gap-2 pt-8">
              <Button type="submit" variant="primary" size="lg">
                Send reset code
              </Button>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="h-[46px] w-full text-[14px] font-bold text-[#102D24] underline underline-offset-4 cursor-pointer"
              >
                Back to sign in
              </button>
            </div>
          </form>
        )}

        {step === 'reset' && (
          <form onSubmit={handleReset} className="flex flex-1 flex-col">
            <h1 className="font-display mb-3 text-[36px] leading-[1.05] text-[#102D24]">
              NEW PASSWORD
            </h1>
            <p className="mb-4 text-[13px] font-medium text-[#52665D]">
              Code sent to <strong className="text-[#102D24]">{email}</strong>.
            </p>
            <div className="mb-4 rounded-[16px] bg-[#E3F5CE] px-4 py-2.5 text-[12px] font-bold text-[#00543B]">
              Demo code: {generatedCode}
            </div>
            <div className="flex flex-col gap-3.5">
              <Input
                label="Verification code"
                icon="pin"
                placeholder="6-digit code"
                authBorder
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
              />
              <Input
                label="New password"
                icon="lock"
                type="password"
                placeholder="At least 6 characters"
                authBorder
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
              <Input
                label="Confirm new password"
                icon="lock"
                type="password"
                placeholder="Repeat new password"
                authBorder
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                error={error || undefined}
                required
              />
            </div>
            <div className="mt-auto flex flex-col gap-2 pt-7">
              <Button type="submit" variant="primary" size="lg">
                Update password
              </Button>
              <button
                type="button"
                onClick={() => setStep('email')}
                className="h-[44px] w-full text-[14px] font-bold text-[#52665D] cursor-pointer"
              >
                Use a different email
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
              PASSWORD UPDATED
            </h1>
            <p className="text-[14px] leading-relaxed font-medium text-[#52665D]">
              Your password for <strong className="text-[#102D24]">{email}</strong> has been reset. You can now sign in.
            </p>
            <div className="mt-auto pt-8">
              <Button variant="primary" size="lg" onClick={() => navigate('/login')}>
                Back to sign in
              </Button>
            </div>
          </div>
        )}
      </div>
    </AuthLayout>
  );
};
