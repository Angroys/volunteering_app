import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BrandHeader } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { Empty } from '../../components/ui/Empty';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';
import { tr } from '../../i18n/tr';

export const OrganizerHomePage: React.FC = () => {
  const navigate = useNavigate();
  const { managed, joinRequests, notifications } = useApp();
  const { t } = useI18n();
  const [primary, ...secondary] = managed;

  return (
    <PageTransition className="pb-32 md:pb-12">
      <BrandHeader
        right={
          <button type="button" aria-label={tr('Inbox')} onClick={() => navigate('/organizer/notifications')}
            className="relative flex h-[42px] w-[42px] items-center justify-center rounded-full border border-[#102D24] bg-white text-[#102D24] cursor-pointer">
            <Icon name="notifications" size={21} />
            {notifications.some((n) => n.unread) && <span className="absolute right-[1px] top-0 h-[10px] w-[10px] rounded-full border-[1.5px] border-white bg-[#00543B]" />}
          </button>
        }
      />

      <main className="px-5 md:mx-auto md:max-w-[1120px] md:px-8 md:py-8">
        <div className="mb-4 flex items-center justify-between gap-4 md:mb-6">
          <div className="flex items-baseline gap-3">
            <h1 className="font-display text-[34px] leading-none text-[#102D24] md:text-[40px]">
              {t('org.myEvents')}
            </h1>
            <span className="text-[14px] font-bold tracking-[-0.02em] text-[#52665D]">
              {tr('{0} upcoming', managed.filter((e) => !e.ended).length)}
            </span>
          </div>
          <Button
            variant="primary"
            size="md"
            fullWidth={false}
            className="max-md:hidden"
            onClick={() => navigate('/organizer/create-event')}
          >
            {tr('+ Create event')}
          </Button>
        </div>

        {joinRequests.length > 0 && (
          <button type="button" onClick={() => navigate('/organizer/access-requests')}
            className="mb-5 flex w-full items-center gap-3 rounded-[20px] bg-[#E3F5CE] p-4 text-left cursor-pointer">
            <Icon name="how_to_reg" size={22} className="shrink-0 text-[#00543B]" />
            <span className="flex-1 text-[15px] font-bold text-[#102D24]">{tr('Waiting for your approval: {0}', joinRequests.length)}</span>
            <Icon name="chevron_right" size={21} className="text-[#102D24]" />
          </button>
        )}

        {!primary && <Empty title={tr('No events yet')}>{tr('Create one, then add shifts or import your sheets.')}</Empty>}
        {primary && <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-7">
          {/* Hero event card */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.985 }}
            onClick={() => navigate(`/organizer/event/${primary.id}`)}
            className="block w-full text-left cursor-pointer lg:col-span-7 md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-5"
          >
            <div className="h-[174px] w-full overflow-hidden rounded-[22px] md:h-[260px]">
              <img
                src={primary.image}
                alt={primary.title}
                className="h-full w-full object-cover object-top"
              />
            </div>
            <div className="mt-4 flex items-center justify-between gap-2">
              <h2 className="text-[22px] font-bold tracking-[-0.02em] text-[#102D24] md:text-[26px]">
                {primary.title}
              </h2>
              <Icon name="arrow_forward" size={23} className="text-[#102D24]" />
            </div>
            <p className="mt-1 text-[15px] font-medium text-[#52665D]">
              {primary.dateShort}  ·  {primary.city}
            </p>
            <div className="mt-3 flex items-center justify-between">
              <span className="text-[15px] font-bold tracking-[-0.02em] text-[#102D24]">
                {tr('{0} of {1} [shift|shifts] covered', primary.shiftsCovered, primary.totalShifts)}
              </span>
              <span className="text-[14px] font-bold tracking-[-0.02em] text-[#00543B]">
                {primary.missing > 0 && tr('{0} more needed', primary.missing)}
              </span>
            </div>
          </motion.button>

          <div className="my-5 h-px w-full bg-[#DDE8DF] lg:hidden" />

          {/* Secondary Events */}
          <div className={`${secondary.length ? 'flex' : 'hidden'} flex-col gap-4 lg:col-span-5 md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-6`}>
            <h3 className="hidden lg:block font-display text-[22px] leading-none text-[#102D24] mb-1">
              {tr('OTHER EVENTS')}
            </h3>
            {secondary.map((ev) => (
              <motion.button
                key={ev.id}
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => navigate(`/organizer/event/${ev.id}`)}
                className="flex w-full items-center gap-4 text-left hover:bg-[#F3F8F0]/70 rounded-[18px] md:p-2 md:-mx-2 transition-colors cursor-pointer"
              >
                <img
                  src={ev.image}
                  alt={ev.title}
                  className="h-[84px] w-[84px] shrink-0 rounded-[18px] object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[17px] font-bold tracking-[-0.02em] text-[#102D24]">
                    {ev.title}
                  </p>
                  <p className="mt-0.5 text-[13px] font-medium text-[#52665D]">
                    {ev.dateShort}  ·  {ev.ended ? tr('Finished') : ev.published ? tr('Published') : tr('Not published')}
                  </p>
                  <p className="mt-1.5 text-[13px] font-bold tracking-[-0.02em] text-[#00543B]">
                    {tr('{0} of {1} [shift|shifts] covered', ev.shiftsCovered, ev.totalShifts)}
                  </p>
                </div>
              </motion.button>
            ))}
          </div>
        </div>}

        <div className="mt-10 md:hidden">
          <Button variant="primary" onClick={() => navigate('/organizer/create-event')}>
            {tr('+ Create event')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
