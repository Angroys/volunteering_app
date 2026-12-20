import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BrandHeader } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { LanguageSwitcher } from '../../components/ui/LanguageSwitcher';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';
import { getInitials } from '../../utils/notifications';

export const VolunteerProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { profiles, friends, exportMyData, deleteMyAccount } = useApp();
  const { t, formatAvailability, translateShiftRole, translateUserRole } = useI18n();
  const [deleteOpen, setDeleteOpen] = useState(false);

  const profile = profiles.volunteer;
  const friendCount = friends.filter((f) => f.status === 'friend').length;
  const displayCity = profile.city === 'Chișinău' ? t('common.chisinau') : profile.city;

  return (
    <PageTransition className="pb-28 md:pb-12">
      <BrandHeader
        right={
          <button
            type="button"
            onClick={() => navigate('/volunteer/notifications')}
            aria-label={t('common.notifications')}
            className="flex h-[40px] w-[40px] items-center justify-center rounded-full border border-[#102D24] text-[#102D24] cursor-pointer"
          >
            <Icon name="notifications" size={20} />
          </button>
        }
      />

      <main className="px-5 md:mx-auto md:max-w-[960px] md:px-8 md:py-8">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-display text-[36px] leading-none text-[#102D24]">
              {t('profile.title')}
            </h1>
            <Button
              size="sm"
              variant="lime"
              fullWidth={false}
              onClick={() => navigate('/volunteer/profile/edit')}
            >
              <Icon name="edit" size={16} />
              <span>{t('common.editProfile')}</span>
            </Button>
          </div>

          <div className="mt-4 flex items-center gap-4">
            <div className="flex h-[62px] w-[62px] shrink-0 items-center justify-center rounded-full bg-[#102D24] text-[20px] font-bold text-white">
              {getInitials(profile.name)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[21px] font-bold tracking-[-0.02em] text-[#102D24]">
                {profile.name}
              </p>
              <p className="text-[14px] font-medium text-[#52665D]">
                {translateUserRole('volunteer')}  ·  {displayCity}  ·  {t('common.ageShort', { age: profile.age })}
              </p>
              <p className="mt-0.5 text-[12px] font-semibold text-[#00543B]">
                {t('profile.availPrefix', { text: formatAvailability(profile.availabilitySlots) })}
              </p>
            </div>
          </div>

          {/* Stats Row */}
          <div className="mt-6 grid grid-cols-3 gap-3 rounded-[22px] bg-[#F3F8F0] p-4">
            <div>
              <p className="font-display text-[26px] leading-none text-[#102D24]">
                {t('profile.hoursVal')}
              </p>
              <p className="mt-1 text-[12px] font-semibold text-[#52665D]">{t('common.hours')}</p>
            </div>
            <div>
              <p className="font-display text-[26px] leading-none text-[#102D24]">3</p>
              <p className="mt-1 text-[12px] font-semibold text-[#52665D]">{t('common.events')}</p>
            </div>
            <div>
              <p className="font-display text-[26px] leading-none text-[#102D24]">
                {friendCount}
              </p>
              <p className="mt-1 text-[12px] font-semibold text-[#52665D]">{t('common.friends')}</p>
            </div>
          </div>

          {/* Menu Rows */}
          <div className="mt-5 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            {[
              {
                icon: 'edit_calendar',
                title: t('common.editProfileAvail'),
                desc: `${translateShiftRole(profile.preferredRole)}  ·  ${t('common.slotsCount', { n: profile.availabilitySlots.length })}`,
                to: '/volunteer/profile/edit',
              },
              {
                icon: 'workspace_premium',
                title: t('nav.certificates'),
                desc: t('profile.certDesc'),
                badge: t('profile.certEarned'),
                to: '/volunteer/certificates',
              },
              {
                icon: 'group',
                title: t('nav.friends'),
                desc: t('profile.friendsDesc'),
                badge: `${friendCount}`,
                to: '/volunteer/friends',
              },
            ].map((item) => (
              <motion.button
                key={item.to}
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => navigate(item.to)}
                className="flex items-center gap-3.5 py-4 text-left cursor-pointer"
              >
                <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
                  <Icon name={item.icon} size={20} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-bold tracking-[-0.02em] text-[#102D24]">
                    {item.title}
                  </p>
                  <p className="truncate text-[13px] font-medium text-[#52665D]">{item.desc}</p>
                </div>
                {item.badge && (
                  <span className="shrink-0 text-[13px] font-bold text-[#00543B]">{item.badge}</span>
                )}
                <Icon name="chevron_right" size={21} className="shrink-0 text-[#102D24]" />
              </motion.button>
            ))}
          </div>

          {/* Event History */}
          <div className="mb-3 mt-6 flex items-baseline justify-between">
            <h2 className="font-display text-[22px] leading-none text-[#102D24]">
              {t('profile.historyTitle')}
            </h2>
            <button
              type="button"
              onClick={() => navigate('/volunteer/my-events')}
              className="text-[13px] font-bold text-[#00543B] cursor-pointer"
            >
              {t('common.seeAll')}
            </button>
          </div>

          <div className="flex flex-col divide-y divide-[#DDE8DF]">
            {[
              {
                title: t('profile.historyFoodTitle'),
                meta: t('profile.historyFoodMeta'),
                image: '/images/food-drive.png',
              },
              {
                title: t('profile.historyLakeTitle'),
                meta: t('profile.historyLakeMeta'),
                image: '/images/valea-morilor.png',
              },
            ].map((h) => (
              <div key={h.image} className="flex items-center gap-3.5 py-3">
                <img
                  src={h.image}
                  alt={h.title}
                  className="h-[68px] w-[68px] rounded-[16px] object-cover"
                />
                <div>
                  <p className="text-[15px] font-bold tracking-[-0.02em] text-[#102D24]">
                    {h.title}
                  </p>
                  <p className="mt-0.5 text-[13px] font-medium text-[#52665D]">{h.meta}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Language Switcher Card */}
          <LanguageSwitcher variant="card" layoutId="lang-vol-profile" className="mt-7" />

          {/* Privacy & Data (GDPR) */}
          <div className="mt-4 rounded-[22px] border border-[#DDE8DF] bg-[#F3F8F0] p-4">
            <h3 className="font-display text-[18px] leading-none text-[#102D24]">
              {t('common.privacyTitle')}
            </h3>
            <p className="mt-1 text-[13px] font-medium text-[#52665D]">
              {t('common.privacyDescVol')}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <Button size="sm" variant="outline" onClick={() => exportMyData('volunteer')}>
                <Icon name="download" size={16} />
                <span>{t('common.exportMyData')}</span>
              </Button>
              <Button size="sm" variant="danger" onClick={() => setDeleteOpen(true)}>
                <Icon name="delete_forever" size={16} />
                <span>{t('common.deleteAccount')}</span>
              </Button>
            </div>
          </div>

          <div className="mt-6 md:hidden">
            <Button variant="outline" onClick={() => navigate('/login')}>
              {t('common.signOut')}
            </Button>
          </div>
        </div>
      </main>

      <BottomSheet open={deleteOpen} onClose={() => setDeleteOpen(false)} title={t('common.deleteAccTitle')}>
        <p className="text-[14px] font-medium text-[#52665D]">
          {t('common.deleteAccBodyVol')}
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Button size="md" variant="outline" onClick={() => setDeleteOpen(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            size="md"
            variant="danger"
            onClick={() => {
              deleteMyAccount('volunteer');
              setDeleteOpen(false);
              navigate('/login');
            }}
          >
            {t('common.confirmDelete')}
          </Button>
        </div>
      </BottomSheet>
    </PageTransition>
  );
};
