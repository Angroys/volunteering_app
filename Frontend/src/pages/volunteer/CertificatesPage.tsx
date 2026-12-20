import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Icon } from '../../components/ui/Icon';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { INITIAL_CERTIFICATES } from '../../data/mockData';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';
import { getInitials } from '../../utils/notifications';

export const CertificatesPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast, profiles } = useApp();
  const { t, localizeCertificate } = useI18n();
  const [certModal, setCertModal] = useState(false);
  const volName = profiles.volunteer.name;
  const volInitials = getInitials(volName);

  return (
    <PageTransition className="flex flex-col pb-10">
      <TopBar title={t('nav.certificates')} onBack={() => navigate('/volunteer/profile')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[920px] md:w-full md:px-8 md:py-2">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {t('certs.title')}
          </h1>
          <p className="mt-2 text-[14px] font-medium text-[#52665D]">
            {t('certs.subtitle')}
          </p>

          <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {INITIAL_CERTIFICATES.map((rawCert) => {
              const cert = localizeCertificate(rawCert);
              return (
                <motion.div
                  key={cert.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`rounded-[22px] border p-4 ${
                    cert.earned
                      ? 'border-[#DDE8DF] bg-[#E3F5CE]/65'
                      : 'border-[#DDE8DF] bg-[#F3F8F0]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full ${
                          cert.earned
                            ? 'bg-[#00543B] text-white'
                            : 'bg-white text-[#52665D]'
                        }`}
                      >
                        <Icon
                          name={cert.earned ? 'verified' : 'lock'}
                          size={20}
                          filled={cert.earned}
                        />
                      </div>
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wide text-[#00543B]">
                          {cert.earned ? t('certs.verified') : t('certs.inProgress')}
                        </p>
                        <p className="text-[16px] font-bold tracking-[-0.02em] text-[#102D24]">
                          {cert.title}
                        </p>
                        <p className="text-[13px] font-medium text-[#52665D]">
                          {cert.subtitle}
                        </p>
                      </div>
                    </div>
                    <StatusBadge tone={cert.earned ? 'checked-in' : 'pending'}>
                      {cert.earned ? t('certs.earned') : t('certs.locked')}
                    </StatusBadge>
                  </div>
                  <div className="mt-3 h-[5px] w-full overflow-hidden rounded-full bg-white/80">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${cert.progressPct}%` }}
                      transition={{ duration: 0.6, ease: 'easeOut' }}
                      className="h-full rounded-full bg-[#00543B]"
                    />
                  </div>
                </motion.div>
              );
            })}
          </div>

          <div className="mt-auto pt-8">
            <Button variant="primary" onClick={() => setCertModal(true)}>
              {t('certs.generate')}
            </Button>
          </div>
        </div>
      </main>

      <BottomSheet
        open={certModal}
        onClose={() => setCertModal(false)}
        title={t('certs.sheetTitle')}
      >
        <div className="rounded-[24px] border-2 border-[#00543B] bg-[#F3F8F0] p-6 text-center">
          <span className="font-display text-[22px] text-[#00543B]">RELAY</span>
          <p className="mt-3 text-[12px] font-bold uppercase tracking-widest text-[#52665D]">
            {t('certs.certHeading')}
          </p>
          <p className="font-display mt-2 text-[30px] leading-tight text-[#102D24]">
            {volName.toUpperCase()}
          </p>
          <p className="mt-2 text-[14px] font-medium text-[#52665D]">
            {t('certs.certBody', { city: profiles.volunteer.city })}
          </p>
          <p className="mt-4 text-[11px] font-semibold text-[#00543B]">
            {t('certs.certId', { initials: volInitials })}
          </p>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <Button
            size="md"
            variant="primary"
            onClick={() => {
              setCertModal(false);
              showToast(t('toast.certPrepared'));
            }}
          >
            {t('certs.downloadPdf')}
          </Button>
          <Button size="md" variant="outline" onClick={() => setCertModal(false)}>
            {t('common.close')}
          </Button>
        </div>
      </BottomSheet>
    </PageTransition>
  );
};
