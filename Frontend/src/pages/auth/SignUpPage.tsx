import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { AuthLayout } from './AuthLayout';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';

type SignupRole = 'volunteer' | 'organizer' | 'coordinator';

const DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const ROLES = ['Logistics', 'Registration', 'Distribution', 'Info point', 'Site support', 'Any role'];

export const SignUpPage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { submitRoleSignup, showToast } = useApp();
  const { t, translateDay, translateShiftRole } = useI18n();
  const initialRole = (params.get('role') as SignupRole) || 'volunteer';
  const [role, setRole] = useState<SignupRole>(
    ['volunteer', 'organizer', 'coordinator'].includes(initialRole) ? initialRole : 'volunteer'
  );
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organization, setOrganization] = useState('');
  const [age, setAge] = useState('20');
  const [preferredRole, setPreferredRole] = useState('Logistics');
  const [selectedDays, setSelectedDays] = useState<string[]>(['Sat', 'Sun']);
  const [fromTime, setFromTime] = useState('08:00');
  const [untilTime, setUntilTime] = useState('16:00');

  const needsApproval = role !== 'volunteer';

  const roleDesc: Record<SignupRole, string> = {
    volunteer: t('auth.signupDescVol'),
    organizer: t('auth.signupDescOrg'),
    coordinator: t('auth.signupDescCoord'),
  };

  const toggleDay = (d: string) => {
    setSelectedDays((prev) =>
      prev.includes(d) ? prev.filter((item) => item !== d) : [...prev, d]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const availabilitySlots =
      role === 'volunteer'
        ? selectedDays.map((day) => ({
            id: `av-${day}-${Date.now()}`,
            day,
            from: fromTime,
            until: untilTime,
          }))
        : [];

    submitRoleSignup({
      role,
      name: fullName.trim(),
      email: email.trim(),
      password,
      age: Number(age) || 18,
      organization: organization.trim(),
      preferredRole,
      availabilitySlots,
    });

    if (needsApproval) {
      showToast(
        role === 'organizer'
          ? t('toast.signupOrgSent')
          : t('toast.signupCoordSent')
      );
      navigate(`/pending-approval?role=${role}`);
    } else {
      showToast(t('toast.signupVolWelcome'));
      navigate('/volunteer');
    }
  };

  return (
    <AuthLayout onLogoClick={() => navigate('/login')}>
      <form onSubmit={handleSubmit} className="flex flex-1 flex-col px-5 pb-8 pt-2 md:p-0">
        <h1 className="font-display mb-5 text-[36px] leading-[1.05] text-[#102D24]">
          {t('auth.signUpTitle')}
        </h1>

        <p className="mb-2 text-[14px] font-semibold text-[#102D24]">
          {t('auth.chooseRole')}
        </p>
        <SegmentedControl
          layoutId="signup-role-switch"
          value={role}
          onChange={setRole}
          options={[
            { value: 'volunteer', label: t('common.volunteer') },
            { value: 'organizer', label: t('common.organizer') },
            { value: 'coordinator', label: t('common.coordinator') },
          ]}
        />

        <p className="mt-2.5 mb-4 text-[13px] leading-snug font-medium text-[#52665D]">
          {roleDesc[role]}
        </p>

        <div className="flex flex-col gap-3">
          <Input
            label={t('common.fullName')}
            placeholder={t('auth.namePlaceholder')}
            authBorder
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
          <Input
            label={t('common.email')}
            type="email"
            placeholder={t('auth.emailPlaceholder')}
            authBorder
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            label={t('auth.password')}
            type="password"
            placeholder={t('auth.createPassword')}
            authBorder
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <AnimatePresence initial={false}>
            {needsApproval ? (
              <motion.div
                key="org"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <Input
                  label={t('common.organization')}
                  placeholder={t('auth.orgPlaceholder')}
                  authBorder
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  required={needsApproval}
                />
              </motion.div>
            ) : (
              <motion.div
                key="vol-extra"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                className="flex flex-col gap-3 overflow-hidden pt-1"
              >
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label={t('common.age')}
                    type="number"
                    min={14}
                    max={99}
                    authBorder
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    required
                  />
                  <div className="flex flex-col gap-[6px]">
                    <label className="text-[13px] font-semibold text-[#102D24]">
                      {t('common.preferredRole')}
                    </label>
                    <select
                      value={preferredRole}
                      onChange={(e) => setPreferredRole(e.target.value)}
                      className="h-[52px] rounded-[16px] border border-[#849BB5] bg-white px-3 text-[14px] font-medium text-[#102D24] outline-none focus:border-2 focus:border-[#00543B]"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {translateShiftRole(r)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="rounded-[18px] border border-[#DDE8DF] bg-[#F3F8F0] p-3.5">
                  <p className="text-[12px] font-bold uppercase tracking-wide text-[#00543B]">
                    {t('common.availability')} ({t('auth.availabilityHint')})
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {DAYS.map((day) => {
                      const active = selectedDays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => toggleDay(day)}
                          className={`h-[32px] rounded-full px-3 text-[12px] font-bold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#00543B] text-white'
                              : 'bg-white text-[#52665D] border border-[#DDE8DF]'
                          }`}
                        >
                          {translateDay(day)}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#52665D]">
                        {t('common.from')}
                      </label>
                      <input
                        type="time"
                        value={fromTime}
                        onChange={(e) => setFromTime(e.target.value)}
                        className="h-[40px] w-full rounded-[12px] border border-[#CDDCCF] bg-white px-3 text-[13px] font-medium text-[#102D24]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#52665D]">
                        {t('common.until')}
                      </label>
                      <input
                        type="time"
                        value={untilTime}
                        onChange={(e) => setUntilTime(e.target.value)}
                        className="h-[40px] w-full rounded-[12px] border border-[#CDDCCF] bg-white px-3 text-[13px] font-medium text-[#102D24]"
                      />
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="mt-auto flex flex-col gap-2 pt-6">
          <Button type="submit" variant="primary" size="lg">
            {needsApproval ? t('auth.sendRequestBtn') : t('auth.createAccountLink')}
          </Button>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="h-[44px] w-full text-[14px] font-bold tracking-[-0.02em] text-[#102D24] underline underline-offset-4 cursor-pointer"
          >
            {t('auth.alreadyHaveAccount')}
          </button>
        </div>
      </form>
    </AuthLayout>
  );
};
