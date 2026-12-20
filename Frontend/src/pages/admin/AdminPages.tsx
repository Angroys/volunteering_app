import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BrandHeader, TopBar } from '../../components/ui/TopBar';
import { LanguageSwitcher } from '../../components/ui/LanguageSwitcher';
import { Button } from '../../components/ui/Button';
import { Select } from '../../components/ui/Input';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { PageTransition } from '../../components/ui/Overlays';
import { api } from '../../lib/api';
import { Empty } from '../../components/ui/Empty';
import { useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';

/** The same app the way each role sees it. */
const SwitchCard: React.FC = () => {
  const navigate = useNavigate();
  const { events, activeEvent, setActiveEvent, setCoordinatorEvent } = useApp();
  const [picked, setPicked] = useState('');
  const event = events.find((e) => e.id === picked) ?? activeEvent;
  return (
    <section className="mt-5 rounded-[22px] border border-[#DDE8DF] bg-[#F3F8F0] p-5 md:mt-7">
      <h2 className="font-display text-[22px] leading-none text-[#102D24]">{tr('SEE RELAY AS')}</h2>
      <div className="mt-4 flex flex-col gap-2.5 lg:flex-row lg:items-end lg:gap-3">
        {event && (
          <>
            <div className="min-w-0 lg:flex-1">
              <Select label={tr('Event')} value={event.id} onChange={(e) => setPicked(e.target.value)}>
                {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2.5 lg:flex-1">
              <Button size="md" variant="secondary" className="!px-2" onClick={() => { setActiveEvent(event.id); navigate(`/organizer/event/${event.id}`); }}>
                {tr('Organizer')}
              </Button>
              <Button size="md" variant="secondary" className="!px-2" onClick={() => { setCoordinatorEvent(event.id); navigate('/coordinator'); }}>
                {tr('Coordinator')}
              </Button>
            </div>
          </>
        )}
        {!event && <Button size="md" variant="secondary" onClick={() => navigate('/organizer')}>{tr('Organizer')}</Button>}
        <div className="lg:w-[180px]">
          <Button size="md" variant="secondary" onClick={() => navigate('/volunteer')}>{tr('Volunteer')}</Button>
        </div>
      </div>
    </section>
  );
};

export const AdminRequestsPage: React.FC = () => {
  const navigate = useNavigate();
  const { accessRequests, signOut } = useApp();
  const requests = accessRequests.filter((r) => r.role === 'organizer');
  const nextPending = requests.find((r) => r.status === 'Pending');

  return (
    <PageTransition className="flex flex-col pb-10">
      <BrandHeader
        right={
          <>
            <span className="rounded-full bg-[#E3F5CE] px-3 py-1.5 text-[11px] font-bold text-[#00543B]">
              {tr('PLATFORM ADMIN')}
            </span>
            <LanguageSwitcher variant="compact" layoutId="lang-admin-mobile" />
          </>
        }
      />

      <main className="flex flex-1 flex-col px-5 pt-2 md:mx-auto md:w-full md:max-w-[1080px] md:px-8 md:py-8">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="font-display text-[32px] leading-none text-[#102D24] md:text-[40px]">
              {tr('ORGANIZER REQUESTS')}
            </h1>
            <p className="mt-2.5 text-[14px] leading-snug font-normal text-[#52665D] md:text-[15px]">
              {tr('Review incoming organization registrations and grant or decline platform access.')}
            </p>
          </div>
          <Button
            variant="primary"
            size="md"
            fullWidth={false}
            className="max-md:hidden"
            disabled={!nextPending}
            onClick={() => nextPending && navigate(`/admin/request/${nextPending.id}`)}
          >
            {tr('Review next pending request')}
          </Button>
        </div>

        <SwitchCard />

        <div className="mt-5 grid grid-cols-1 gap-3 md:mt-7 md:grid-cols-2 lg:grid-cols-3 md:gap-4">
          {requests.length === 0 && <Empty icon="inbox" title={tr('No requests yet')} />}
          {requests.map((req, idx) => {
            const isHighlighted = idx === 0 && req.status === 'Pending';
            const badgeTone =
              req.status === 'Approved'
                ? 'checked-in'
                : req.status === 'Declined'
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
                    {req.organization}
                  </span>
                  <StatusBadge tone={badgeTone}>{req.status}</StatusBadge>
                </div>
                <p className="text-[13px] leading-relaxed text-[#52665D]">
                  {req.name} · {req.submitted}
                </p>
                <div className="mt-auto hidden pt-2 text-[12px] font-bold text-[#00543B] md:block">
                  {tr('Open review →')}
                </div>
              </motion.button>
            );
          })}
        </div>

        <div className="mt-auto flex flex-col gap-2.5 pt-8 md:hidden">
          <Button
            variant="primary"
            disabled={!nextPending}
            onClick={() => nextPending && navigate(`/admin/request/${nextPending.id}`)}
          >
            {tr('Review next pending request')}
          </Button>
          <Button variant="outline" onClick={signOut}>
            {tr('Sign out')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const AdminRequestDetailsPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { accessRequests, act } = useApp();
  const req = accessRequests.find((r) => r.id === id)!;

  const handleDecision = async (approve: boolean) => {
    const ok = await act(
      () => api(`/staff/access_requests/${req.id}`, { body: { approve } }),
      approve ? tr('{0} approved', req.name) : tr('{0} declined', req.name)
    );
    if (ok) navigate('/admin');
  };

  return (
    <PageTransition className="flex flex-col pb-10">
      <TopBar
        title={tr('Requests')}
        onBack={() => navigate('/admin')}
        right={
          <span className="rounded-full bg-[#E3F5CE] px-2.5 py-1 text-[10px] font-bold text-[#00543B]">
            {tr('ADMIN')}
          </span>
        }
      />

      <main className="flex flex-1 flex-col px-5 pt-2 md:mx-auto md:w-full md:max-w-[1040px] md:px-8">
        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-7">
          <div className="lg:col-span-7 md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
            <h1 className="font-display text-[32px] leading-none text-[#102D24] md:text-[38px]">
              {req.organization.toUpperCase()}
            </h1>
            <p className="mt-2 text-[14px] leading-snug text-[#52665D]">
              {tr('Verify organization details before approving organizer privileges.')}
            </p>

            <div className="mt-5 flex flex-col gap-3">
              <div className="rounded-[18px] border border-[#DDE8DF] bg-[#F3F8F0] p-4">
                <div className="flex items-center justify-between">
                  <p className="text-[14px] font-bold text-[#102D24]">{tr('Organization Details')}</p>
                  <StatusBadge tone="pending">{tr('Not verified')}</StatusBadge>
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-[#52665D]">
                  {tr('{0}, as typed at sign-up. Nobody has checked it yet.', req.organization)}
                </p>
              </div>

              <div className="rounded-[18px] border border-[#DDE8DF] bg-[#F3F8F0] p-4">
                <p className="text-[14px] font-bold text-[#102D24]">{tr('Primary Contact')}</p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#52665D]">
                  {req.name} · {req.email}
                </p>
              </div>

              <div className="rounded-[18px] border border-[#DDE8DF] bg-[#F3F8F0] p-4">
                <p className="text-[14px] font-bold text-[#102D24]">
                  {tr('Submitted')}
                </p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#52665D]">
                  {req.submitted}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2.5 lg:col-span-5 lg:mt-0 lg:sticky lg:top-8 md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-6">
            <h2 className="hidden lg:block font-display text-[24px] leading-none text-[#102D24] mb-1">
              {tr('DECISION')}
            </h2>
            <p className="hidden lg:block text-[13px] font-medium text-[#52665D] mb-3">
              {tr('Current status:')} <strong className="text-[#102D24]">{tr(req.status)}</strong>
            </p>
            <Button variant="primary" disabled={req.status !== 'Pending'} onClick={() => handleDecision(true)}>
              {tr('Approve organizer account')}
            </Button>
            <Button variant="danger" disabled={req.status !== 'Pending'} onClick={() => handleDecision(false)}>
              {tr('Reject request')}
            </Button>
          </div>
        </div>
      </main>
    </PageTransition>
  );
};
