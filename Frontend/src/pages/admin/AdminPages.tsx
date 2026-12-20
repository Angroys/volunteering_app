import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BrandHeader, TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { LanguageSwitcher } from '../../components/ui/LanguageSwitcher';
import { PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';

export const AdminRequestsPage: React.FC = () => {
  const navigate = useNavigate();
  const { adminRequests } = useApp();
  const { t, translateStatus, localizeAdminRequest } = useI18n();

  const nextPending = adminRequests.find((r) => r.status === 'Pending') ?? adminRequests[0];

  return (
    <PageTransition className="flex flex-col pb-10">
      <BrandHeader
        onLogoClick={() => navigate('/login')}
        right={<LanguageSwitcher variant="compact" layoutId="lang-admin-mobile" />}
      />

      <main className="flex flex-1 flex-col px-5 pt-2 md:mx-auto md:w-full md:max-w-[1080px] md:px-8 md:py-8">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="font-display text-[32px] leading-none text-[#102D24] md:text-[40px]">
              {t('admin.title')}
            </h1>
            <p className="mt-2.5 text-[14px] leading-snug font-normal text-[#52665D] md:text-[15px]">
              {t('admin.desc')}
            </p>
          </div>
          <Button
            variant="primary"
            size="md"
            fullWidth={false}
            className="hidden md:inline-flex"
            onClick={() => navigate(`/admin/request/${nextPending.id}`)}
          >
            {t('admin.reviewNextBtn')}
          </Button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 md:mt-7 md:grid-cols-2 lg:grid-cols-3 md:gap-4">
          {adminRequests.map((rawReq, idx) => {
            const req = localizeAdminRequest(rawReq);
            const isHighlighted = idx === 0 && rawReq.status === 'Pending';
            const badgeTone =
              rawReq.status === 'Approved'
                ? 'checked-in'
                : rawReq.status === 'Rejected'
                ? 'error'
                : 'outline';
            return (
              <motion.button
                key={req.id}
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => navigate(`/admin/request/${req.id}`)}
                className={`flex flex-col gap-2.5 rounded-[22px] border border-[#DDE8DF] p-5 text-left transition-shadow hover:shadow-[0_12px_28px_-14px_rgba(16,45,36,0.16)] cursor-pointer ${
                  isHighlighted ? 'bg-[#E3F5CE]' : 'bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[16px] font-bold text-[#102D24]">
                    {req.orgName}
                  </span>
                  <StatusBadge tone={badgeTone}>{translateStatus(rawReq.status)}</StatusBadge>
                </div>
                <p className="text-[13px] leading-relaxed text-[#52665D]">
                  {req.summary}
                </p>
                <div className="mt-auto hidden pt-2 text-[12px] font-bold text-[#00543B] md:block">
                  {t('admin.openReview')}
                </div>
              </motion.button>
            );
          })}
        </div>

        <div className="mt-auto flex flex-col gap-2.5 pt-8 md:hidden">
          <Button
            variant="primary"
            onClick={() => navigate(`/admin/request/${nextPending.id}`)}
          >
            {t('admin.reviewNextBtn')}
          </Button>
          <Button variant="outline" onClick={() => navigate('/login')}>
            {t('common.signOut')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const AdminRequestDetailsPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { adminRequests, updateAdminRequest, showToast } = useApp();
  const { t, translateStatus, localizeAdminRequest } = useI18n();
  const rawReq = adminRequests.find((r) => r.id === id) ?? adminRequests[0];
  const req = localizeAdminRequest(rawReq);

  const handleDecision = (status: 'Approved' | 'Rejected') => {
    updateAdminRequest(req.id, status);
    showToast(
      status === 'Approved'
        ? t('admin.approvedToast', { name: req.orgName })
        : t('admin.rejectedToast', { name: req.orgName })
    );
    navigate('/admin');
  };

  return (
    <PageTransition className="flex flex-col pb-10">
      <TopBar
        title={t('admin.requestsTitle')}
        onBack={() => navigate('/admin')}
        right={
          <span className="rounded-full bg-[#E3F5CE] px-2.5 py-1 text-[10px] font-bold text-[#00543B]">
            {t('admin.adminBadge')}
          </span>
        }
      />

      <main className="flex flex-1 flex-col px-5 pt-2 md:mx-auto md:w-full md:max-w-[1040px] md:px-8">
        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-7">
          <div className="lg:col-span-7 md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
            <h1 className="font-display text-[32px] leading-none text-[#102D24] md:text-[38px]">
              {req.orgName.toUpperCase()}
            </h1>
            <p className="mt-2 text-[14px] leading-snug text-[#52665D]">
              {t('admin.verifyDesc')}
            </p>

            <div className="mt-5 flex flex-col gap-3">
              <div className="rounded-[18px] border border-[#DDE8DF] bg-[#F3F8F0] p-4">
                <div className="flex items-center justify-between">
                  <p className="text-[14px] font-bold text-[#102D24]">{t('admin.orgDetails')}</p>
                  <StatusBadge tone="confirmed">{t('admin.verified')}</StatusBadge>
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-[#52665D]">
                  {t('admin.regMeta', { regId: req.regId, domain: req.domain, orgType: req.orgType })}
                </p>
              </div>

              <div className="rounded-[18px] border border-[#DDE8DF] bg-[#F3F8F0] p-4">
                <p className="text-[14px] font-bold text-[#102D24]">{t('admin.primaryContact')}</p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#52665D]">
                  {req.contactName} · {req.email} · {req.phone}
                </p>
              </div>

              <div className="rounded-[18px] border border-[#DDE8DF] bg-[#F3F8F0] p-4">
                <p className="text-[14px] font-bold text-[#102D24]">
                  {t('admin.plannedActivity')}
                </p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#52665D]">
                  {req.plannedActivity}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2.5 lg:col-span-5 lg:mt-0 lg:sticky lg:top-8 md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-6">
            <h2 className="hidden lg:block font-display text-[24px] leading-none text-[#102D24] mb-1">
              {t('admin.decisionTitle')}
            </h2>
            <p className="hidden lg:block text-[13px] font-medium text-[#52665D] mb-3">
              {t('admin.currentStatus')}{' '}
              <strong className="text-[#102D24]">{translateStatus(rawReq.status)}</strong>
            </p>
            <Button variant="primary" onClick={() => handleDecision('Approved')}>
              {t('admin.approveAccount')}
            </Button>
            <Button variant="danger" onClick={() => handleDecision('Rejected')}>
              {t('admin.rejectRequest')}
            </Button>
          </div>
        </div>
      </main>
    </PageTransition>
  );
};
