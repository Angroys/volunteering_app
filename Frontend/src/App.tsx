import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import { BottomNav } from './components/ui/BottomNav';
import { AppShell } from './components/ui/AppShell';
import { Toast } from './components/ui/Overlays';
import { Button } from './components/ui/Button';
import { I18nProvider, useI18n } from './i18n/I18nContext';
import { AppProvider, RANK, useApp } from './store/AppContext';
import { HOME, type UserRole } from './data/types';

// Auth
import { SignInPage } from './pages/auth/SignInPage';
import { SignUpPage } from './pages/auth/SignUpPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { PendingApprovalPage } from './pages/auth/PendingApprovalPage';
import { EditProfilePage } from './pages/shared/EditProfilePage';

// Volunteer
import { VolunteerHomePage } from './pages/volunteer/VolunteerHomePage';
import { EventDetailsPage } from './pages/volunteer/EventDetailsPage';
import { EventRegistrationPage } from './pages/volunteer/EventRegistrationPage';
import { MyEventsPage } from './pages/volunteer/MyEventsPage';
import { QrPassPage } from './pages/volunteer/QrPassPage';
import { VolunteerProfilePage } from './pages/volunteer/VolunteerProfilePage';
import { FriendsPage } from './pages/volunteer/FriendsPage';
import { FriendLinkPage } from './pages/volunteer/FriendLinkPage';
import { CertificatesPage } from './pages/volunteer/CertificatesPage';
import { NotificationsPage } from './pages/volunteer/NotificationsPage';
import { ChatPage } from './pages/volunteer/ChatPage';
import { SplitShiftPage } from './pages/volunteer/SplitShiftPage';
import { RequestHelpPage } from './pages/volunteer/RequestHelpPage';
import { SwapShiftPage } from './pages/volunteer/SwapShiftPage';

// Organizer
import { OrganizerHomePage } from './pages/organizer/OrganizerHomePage';
import { EventFormPage, MeetingPointPage } from './pages/organizer/EventFormPages';
import { CoordinatorsPage, EventDashboardPage } from './pages/organizer/EventDashboardPages';
import {
  AssignmentReviewPage,
  AssignVolunteerPage,
  ShiftOverviewPage,
  ShiftSettingsPage,
  ShiftsPage,
} from './pages/organizer/ShiftPages';
import {
  AssignmentPreviewPage,
  AutoAssignPage,
  ImportCsvPage,
  ImportPreviewPage,
  ReviewAvailabilityPage,
  VolunteerDetailsPage,
  VolunteersListPage,
} from './pages/organizer/ImportAndAutoAssignPages';
import {
  AccessRequestsPage,
  AttendanceHoursPage,
  OrgConfirmationPage,
  OrgFindReplacementPage,
  OrgSettingsPage,
  OrganizerProfilePage,
  PublicGuestSchedulePage,
  PublicSchedulePage,
  PublishedSchedulePage,
  ShiftTeamPage,
} from './pages/organizer/OperationsPages';

// Coordinator & Shared Scanner
import { ScanQrFlowPage } from './pages/shared/ScanQrFlowPage';
import { CoordinatorChatPage } from './pages/coordinator/CoordinatorChatPage';
import {
  AssignedShiftPage,
  CoordinatorHomePage,
  CoordinatorProfilePage,
  CoordinatorSettingsPage,
  CoordReplacementPage,
  ShiftHandoverPage,
  TeamAttendancePage,
} from './pages/coordinator/CoordinatorPages';

// Admin
import { AdminRequestDetailsPage, AdminRequestsPage } from './pages/admin/AdminPages';
import { tr } from './i18n/tr';

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

const PUBLIC = /^\/(login|signup|forgot-password|[sf]\/)/;

/** Where this path should go instead, or null when it can be shown. */
const useRedirect = (pathname: string): string | null => {
  const app = useApp();
  if (PUBLIC.test(pathname)) return null;
  if (app.status !== 'ready') return '/login';

  const home = HOME[app.me.role];
  const area = pathname.split('/')[1];
  if (area in RANK && RANK[app.me.role] < RANK[area as UserRole]) return home;

  // Pages about one thing need that thing to exist.
  const id = pathname.split('/')[3];
  if (/^\/volunteer\/event\//.test(pathname) && !app.events.some((e) => e.id === id)) return '/volunteer';
  if (/^\/volunteer\/qr\//.test(pathname) && !app.myShifts.some((m) => m.shift.id === id)) return '/volunteer/my-events';
  if (/^\/volunteer\/help$/.test(pathname) && !app.upcoming.length) return '/volunteer/my-events';
  if (/^\/organizer\/event\//.test(pathname) && !app.events.some((e) => e.id === id)) return '/organizer';
  if (/^\/organizer\/(shifts?|import|auto-assign|attendance|schedule|coordinators|scan|event)(\/|$)/.test(pathname) && !app.activeEvent) return '/organizer';
  if (/^\/organizer\/shift\//.test(pathname) && id !== 'new' && !app.shifts.some((s) => s.id === id)) return '/organizer/shifts';
  if (/^\/organizer\/volunteer\//.test(pathname) && !app.volunteers.some((v) => v.id === id)) return '/organizer/volunteers';
  if (/^\/coordinator\/(team|scan|replacement|handover|assigned-shift)/.test(pathname) && !app.currentShift) return '/coordinator';
  if (/^\/admin\/request\//.test(pathname) && !app.accessRequests.some((r) => r.id === id)) return '/admin';
  return null;
};

const getBottomNavRole = (
  pathname: string
): 'volunteer' | 'organizer' | 'coordinator' | null => {
  if (
    pathname === '/volunteer' ||
    pathname === '/volunteer/my-events' ||
    pathname === '/volunteer/profile' ||
    /^\/volunteer\/event\/[^/]+$/.test(pathname)
  ) {
    return 'volunteer';
  }
  if (
    pathname === '/organizer' ||
    pathname === '/organizer/volunteers' ||
    pathname === '/organizer/profile' ||
    /^\/organizer\/event\/[^/]+$/.test(pathname)
  ) {
    return 'organizer';
  }
  if (
    pathname === '/coordinator' ||
    pathname === '/coordinator/scan' ||
    pathname === '/coordinator/profile' ||
    pathname === '/coordinator/assigned-shift'
  ) {
    return 'coordinator';
  }
  return null;
};

const AnimatedRoutes: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { toastMessage, toastFailed, status, errorMessage, refresh, signOut, leftOnPurpose } = useApp();
  const redirect = useRedirect(location.pathname);
  const bottomNavRole = getBottomNavRole(location.pathname);

  // Signing out, also from the admin code step, forgets the page that was asked for.
  const forget = leftOnPurpose && location.pathname === '/login' && !!location.state?.from;
  useEffect(() => {
    if (forget) navigate('/login', { replace: true, state: null });
  }, [forget, navigate]);

  if (!PUBLIC.test(location.pathname) || location.pathname === '/login') {
    if (status === 'loading') {
      return <div className="flex h-[100dvh] items-center justify-center font-display font-logo text-[30px] text-[#00543B] animate-pulse">RELAY</div>;
    }
    if (status === 'error') {
      return (
        <div className="mx-auto flex h-[100dvh] max-w-[360px] flex-col items-center justify-center gap-4 px-5 text-center">
          <h1 className="font-display text-[30px] leading-none text-[#102D24]">{tr('COULDN’T LOAD')}</h1>
          <p className="text-[14px] font-medium text-[#52665D]">{tr(errorMessage)}</p>
          <Button onClick={refresh}>{tr('Try again')}</Button>
          <Button variant="outline" onClick={signOut}>{tr('Sign out')}</Button>
        </div>
      );
    }
  }
  if (redirect) {
    // Opened from a notification or a link while signed out: SignInPage goes back there.
    const from = redirect === '/login' && !leftOnPurpose ? location.pathname + location.search + location.hash : undefined;
    return <Navigate to={redirect} replace state={from && { from }} />;
  }

  return (
    <>
      <ScrollToTop />
      <Toast message={toastMessage} failed={toastFailed} />
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          {/* Auth */}
          <Route path="/login" element={<SignInPage />} />
          <Route path="/signup" element={<SignUpPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/pending-approval" element={<PendingApprovalPage />} />

          {/* Volunteer */}
          <Route path="/volunteer" element={<VolunteerHomePage />} />
          <Route path="/volunteer/event/:id" element={<EventDetailsPage />} />
          <Route path="/volunteer/event/:id/register" element={<EventRegistrationPage />} />
          <Route path="/volunteer/my-events" element={<MyEventsPage />} />
          <Route path="/volunteer/qr/:id" element={<QrPassPage />} />
          <Route path="/volunteer/profile" element={<VolunteerProfilePage />} />
          <Route path="/volunteer/profile/edit" element={<EditProfilePage role="volunteer" />} />
          <Route path="/volunteer/friends" element={<FriendsPage />} />
          <Route path="/volunteer/certificates" element={<CertificatesPage />} />
          <Route path="/volunteer/notifications" element={<NotificationsPage />} />
          <Route path="/volunteer/chat" element={<ChatPage />} />
          <Route path="/volunteer/chat/:thread" element={<ChatPage />} />
          <Route path="/volunteer/split-shift" element={<SplitShiftPage />} />
          <Route path="/volunteer/swap-shift" element={<SwapShiftPage />} />
          <Route path="/volunteer/help" element={<RequestHelpPage />} />

          {/* Organizer */}
          <Route path="/organizer" element={<OrganizerHomePage />} />
          <Route path="/organizer/create-event" element={<EventFormPage />} />
          <Route path="/organizer/meeting-point" element={<MeetingPointPage />} />
          <Route path="/organizer/event/:id" element={<EventDashboardPage />} />
          <Route path="/organizer/event/:id/edit" element={<EventFormPage />} />
          <Route path="/organizer/coordinators" element={<CoordinatorsPage />} />
          <Route path="/organizer/shifts" element={<ShiftsPage />} />
          <Route path="/organizer/shift/:id" element={<ShiftOverviewPage />} />
          <Route path="/organizer/shift/:id/settings" element={<ShiftSettingsPage />} />
          <Route path="/organizer/shift/:id/team" element={<ShiftTeamPage />} />
          <Route path="/organizer/shift/:id/assign" element={<AssignVolunteerPage />} />
          <Route path="/organizer/shift/:id/assign/:volunteerId" element={<AssignmentReviewPage />} />
          <Route path="/organizer/shift/:id/replacement" element={<OrgFindReplacementPage />} />
          <Route path="/organizer/volunteers" element={<VolunteersListPage />} />
          <Route path="/organizer/volunteer/:id" element={<VolunteerDetailsPage />} />
          <Route path="/organizer/import" element={<ImportCsvPage />} />
          <Route path="/organizer/import/preview" element={<ImportPreviewPage />} />
          <Route path="/organizer/import/review" element={<ReviewAvailabilityPage />} />
          <Route path="/organizer/auto-assign" element={<AutoAssignPage />} />
          <Route path="/organizer/auto-assign/preview" element={<AssignmentPreviewPage />} />
          <Route path="/organizer/attendance" element={<AttendanceHoursPage />} />
          <Route path="/organizer/schedule" element={<PublicSchedulePage />} />
          <Route path="/organizer/schedule/published" element={<PublishedSchedulePage />} />
          <Route path="/organizer/profile" element={<OrganizerProfilePage />} />
          <Route path="/organizer/profile/edit" element={<EditProfilePage role="organizer" />} />
          <Route path="/organizer/access-requests" element={<AccessRequestsPage />} />
          <Route path="/organizer/confirm/:type" element={<OrgConfirmationPage />} />
          <Route path="/organizer/scan" element={<ScanQrFlowPage role="organizer" />} />
          <Route path="/organizer/notifications" element={<NotificationsPage />} />
          <Route path="/organizer/settings" element={<OrgSettingsPage />} />

          {/* Public Guest Schedule */}
          <Route path="/s/:slug" element={<PublicGuestSchedulePage />} />

          {/* A friend's invite link */}
          <Route path="/f/:token" element={<FriendLinkPage />} />

          {/* Coordinator */}
          <Route path="/coordinator" element={<CoordinatorHomePage />} />
          <Route path="/coordinator/team" element={<TeamAttendancePage />} />
          <Route path="/coordinator/scan" element={<ScanQrFlowPage role="coordinator" context="shift" />} />
          <Route path="/coordinator/scan/incoming" element={<ScanQrFlowPage role="coordinator" context="incoming" />} />
          <Route path="/coordinator/scan/replacement" element={<ScanQrFlowPage role="coordinator" context="replacement" />} />
          <Route path="/coordinator/replacement" element={<CoordReplacementPage />} />
          <Route path="/coordinator/handover" element={<ShiftHandoverPage />} />
          <Route path="/coordinator/chat" element={<CoordinatorChatPage />} />
          <Route path="/coordinator/chat/:thread" element={<CoordinatorChatPage />} />
          <Route path="/coordinator/profile" element={<CoordinatorProfilePage />} />
          <Route path="/coordinator/profile/edit" element={<EditProfilePage role="coordinator" />} />
          <Route path="/coordinator/assigned-shift" element={<AssignedShiftPage />} />
          <Route path="/coordinator/notifications" element={<NotificationsPage />} />
          <Route path="/coordinator/settings" element={<CoordinatorSettingsPage />} />

          {/* Platform Administrator */}
          <Route path="/admin" element={<AdminRequestsPage />} />
          <Route path="/admin/request/:id" element={<AdminRequestDetailsPage />} />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </AnimatePresence>
      {bottomNavRole && <BottomNav key={bottomNavRole} role={bottomNavRole} />}
    </>
  );
};

// A new key on language change redraws every screen, including text from tr().
const Screens: React.FC = () => {
  const { lang } = useI18n();
  return (
    <AppShell key={lang}>
      <AnimatedRoutes />
    </AppShell>
  );
};

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <I18nProvider>
        <AppProvider>
          <BrowserRouter>
            <Screens />
          </BrowserRouter>
        </AppProvider>
      </I18nProvider>
    </MotionConfig>
  );
}
