import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import { BottomNav } from './components/ui/BottomNav';
import { AppShell } from './components/ui/AppShell';
import { Toast } from './components/ui/Overlays';
import { AppProvider, useApp } from './store/AppContext';
import { I18nProvider } from './i18n/I18nContext';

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
import { CertificatesPage } from './pages/volunteer/CertificatesPage';
import { NotificationsPage } from './pages/volunteer/NotificationsPage';
import { ChatPage } from './pages/volunteer/ChatPage';
import { SplitShiftPage } from './pages/volunteer/SplitShiftPage';
import { RequestHelpPage } from './pages/volunteer/RequestHelpPage';
import { SwapShiftPage } from './pages/volunteer/SwapShiftPage';

// Organizer
import { OrganizerHomePage } from './pages/organizer/OrganizerHomePage';
import { CreateEventPage, EventFormPage, MeetingPointPage } from './pages/organizer/EventFormPages';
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

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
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
  const { toastMessage } = useApp();
  const bottomNavRole = getBottomNavRole(location.pathname);

  return (
    <>
      <ScrollToTop />
      <Toast message={toastMessage} />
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
          <Route path="/volunteer/chat/:thread" element={<ChatPage />} />
          <Route path="/volunteer/split-shift" element={<SplitShiftPage />} />
          <Route path="/volunteer/swap-shift" element={<SwapShiftPage />} />
          <Route path="/volunteer/help" element={<RequestHelpPage />} />

          {/* Organizer */}
          <Route path="/organizer" element={<OrganizerHomePage />} />
          <Route path="/organizer/create-event" element={<CreateEventPage />} />
          <Route path="/organizer/meeting-point" element={<MeetingPointPage />} />
          <Route path="/organizer/event/:id" element={<EventDashboardPage />} />
          <Route path="/organizer/event/:id/edit" element={<EventFormPage />} />
          <Route path="/organizer/coordinators" element={<CoordinatorsPage />} />
          <Route path="/organizer/shifts" element={<ShiftsPage />} />
          <Route path="/organizer/shift/:id" element={<ShiftOverviewPage />} />
          <Route path="/organizer/shift/:id/settings" element={<ShiftSettingsPage />} />
          <Route path="/organizer/shift/:id/team" element={<ShiftTeamPage />} />
          <Route path="/organizer/shift/:id/assign" element={<AssignVolunteerPage />} />
          <Route path="/organizer/shift/:id/assign/:name" element={<AssignmentReviewPage />} />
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
          <Route path="/organizer/settings" element={<OrgSettingsPage />} />

          {/* Public Guest Schedule */}
          <Route path="/s/valea-morilor" element={<PublicGuestSchedulePage />} />

          {/* Coordinator */}
          <Route path="/coordinator" element={<CoordinatorHomePage />} />
          <Route path="/coordinator/team" element={<TeamAttendancePage />} />
          <Route path="/coordinator/scan" element={<ScanQrFlowPage role="coordinator" context="shift" />} />
          <Route path="/coordinator/scan/incoming" element={<ScanQrFlowPage role="coordinator" context="incoming" />} />
          <Route path="/coordinator/scan/replacement" element={<ScanQrFlowPage role="coordinator" context="replacement" />} />
          <Route path="/coordinator/replacement" element={<CoordReplacementPage />} />
          <Route path="/coordinator/handover" element={<ShiftHandoverPage />} />
          <Route path="/coordinator/chat/:thread" element={<CoordinatorChatPage />} />
          <Route path="/coordinator/profile" element={<CoordinatorProfilePage />} />
          <Route path="/coordinator/profile/edit" element={<EditProfilePage role="coordinator" />} />
          <Route path="/coordinator/assigned-shift" element={<AssignedShiftPage />} />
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

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <I18nProvider>
        <AppProvider>
          <BrowserRouter>
            <AppShell>
              <AnimatedRoutes />
            </AppShell>
          </BrowserRouter>
        </AppProvider>
      </I18nProvider>
    </MotionConfig>
  );
}
