import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/600.css';
import '@fontsource/poppins/700.css';
import '@fontsource/cairo/400.css';
import '@fontsource/cairo/500.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/cairo/800.css';
import '../src/index.css';
import { DashboardView } from '../src/components/DashboardView';
import { SessionsView } from '../src/components/SessionsView';
import { StudentsView } from '../src/components/StudentsView';
import { ReportsView } from '../src/components/ReportsView';
import { SettingsView } from '../src/components/SettingsView';
import { BottomNavBar } from '../src/components/BottomNavBar';
import { QuickAddSheet } from '../src/components/QuickAddSheet';
import { SplashScreen } from '../src/components/SplashScreen';
import { StudentProfileModal } from '../src/components/StudentProfileModal';
import { applyThemeToDocument } from '../src/utils/theme';
import { applyMotionVariablesToDocument } from '../src/utils/motion';
import { ModalProvider } from '../src/contexts/ModalContext';
import { students, groups, enrollments, sessions, attendance, payments, teacherProfile, currentUser, noop } from './mock';

const params = new URLSearchParams(location.search);
const screen = params.get('screen') || 'dashboard';
const theme = (params.get('theme') as 'dark' | 'light') || 'dark';
applyThemeToDocument(theme);
applyMotionVariablesToDocument('fast');

const Screen: React.FC = () => {
  if (screen === 'student') {
    return (
      <StudentProfileModal
        isOpen
        onClose={noop}
        student={students[0]}
        allGroups={groups}
        onEditStudent={noop}
        onOpenEnrollModal={noop}
        onOpenAddPayment={noop}
        onDataChanged={noop}
      />
    );
  }
  if (screen === 'splash') {
    return <SplashScreen onComplete={noop} autoDismissMs={600000} />;
  }
  if (screen === 'sessions') {
    return (
      <SessionsView
        sessions={sessions} groups={groups} students={students} enrollments={enrollments}
        allAttendance={attendance} payments={payments}
        onOpenAddSession={noop} onEditSession={noop} onOpenAttendanceModal={noop}
        onOpenStudentProfile={noop} onOpenGroupProfile={noop} onSessionDeleted={noop}
        onDataChanged={noop} onNavigateToTab={noop} onOpenTimetableModal={noop}
        onOpenNotificationsModal={noop} unreadNotificationsCount={2}
      />
    );
  }
  if (screen === 'students' || screen === 'groups') {
    return (
      <StudentsView
        students={students} groups={groups} enrollments={enrollments} allAttendance={attendance}
        sessions={sessions} payments={payments} activeSegment={screen === 'groups' ? 'groups' : 'students'}
        onSegmentChange={noop} onOpenAddStudent={noop} onOpenStudentProfile={noop}
        onOpenEditStudent={noop} onOpenAddPayment={noop} onOpenAddSession={noop}
        onOpenAttendanceModal={noop} onOpenBulkAddSession={noop} onOpenAddGroup={noop}
        onEditGroup={noop} onOpenGroupProfile={noop} onDataChanged={noop}
        onNavigateToTab={noop} onOpenTimetableModal={noop} onOpenNotificationsModal={noop}
        unreadNotificationsCount={2}
      />
    );
  }
  if (screen === 'reports') {
    return (
      <ReportsView
        students={students} groups={groups} sessions={sessions} payments={payments}
        enrollments={enrollments} allAttendance={attendance}
        onOpenAddPayment={noop} onOpenStudentProfile={noop} onNavigateToTab={noop}
        onOpenTimetableModal={noop} onOpenNotificationsModal={noop} unreadNotificationsCount={2}
      />
    );
  }
  if (screen === 'settings') {
    return (
      <SettingsView
        teacherProfile={teacherProfile} currentUser={currentUser} isActive
        onProfileUpdated={noop} onDataReset={noop} onLogout={noop}
        onNavigateToTab={noop} onBack={noop}
      />
    );
  }
  if (screen === 'quickadd') {
    return (
      <div className="relative h-full">
        <DashboardView
          students={students} groups={groups} enrollments={enrollments} sessions={sessions}
          allAttendance={attendance} payments={payments} teacherProfile={teacherProfile}
          onOpenAddStudent={noop} onOpenAddGroup={noop} onOpenAddSession={noop}
          onOpenAddPayment={noop} onOpenStudentProfile={noop} onOpenGroupProfile={noop}
          onOpenAttendanceModal={noop} onNavigateToTab={noop} onOpenTimetableModal={noop}
          onOpenNotificationsModal={noop} onOpenSettings={noop} unreadNotificationsCount={2}
          onOpenBulkAddSession={noop} onOpenEditSession={noop} onOpenAssistant={noop}
          onOpenTimetable={noop}
        />
        <QuickAddSheet isOpen onClose={noop} onRecordAttendance={noop} onAddStudent={noop}
          onAddGroup={noop} onAddPayment={noop} onAddSession={noop} onAddPrivateSession={noop} />
      </div>
    );
  }
  return (
    <DashboardView
      students={students} groups={groups} enrollments={enrollments} sessions={sessions}
      allAttendance={attendance} payments={payments} teacherProfile={teacherProfile}
      onOpenAddStudent={noop} onOpenAddGroup={noop} onOpenAddSession={noop}
      onOpenAddPayment={noop} onOpenStudentProfile={noop} onOpenGroupProfile={noop}
      onOpenAttendanceModal={noop} onNavigateToTab={noop} onOpenTimetableModal={noop}
      onOpenNotificationsModal={noop} onOpenSettings={noop} unreadNotificationsCount={2}
      onOpenBulkAddSession={noop} onOpenEditSession={noop} onOpenAssistant={noop}
      onOpenTimetable={noop}
    />
  );
};

const activeTab: any = screen === 'groups' ? 'students' : screen;

const App: React.FC = () => (
  <div className="mx-auto relative" style={{ width: '100%', maxWidth: 430, minHeight: 844 }} dir="rtl">
    <Screen />
    {screen !== 'quickadd' && (
      <div className="fixed bottom-0 inset-x-0 mx-auto" style={{ width: '100%', maxWidth: 430 }}>
        <BottomNavBar activeTab={activeTab} onTabChange={noop} onOpenQuickAdd={noop} />
      </div>
    )}
  </div>
);

createRoot(document.getElementById('root')!).render(<ModalProvider><App /></ModalProvider>);
