import React, { useState, useEffect } from 'react';
import { Sparkles } from 'lucide-react';
import { PageType, PortalData, VirtualAssistantContext, NotificationItem, initialNotifications } from './types/portalTypes';
import { serviceNowRestService } from './services/servicenowApi';
import { serviceNowAuthService } from './services/servicenowAuth';
import { SERVICENOW_CONFIG } from './config/servicenow.config';

// Layout & Global Components
import { NavigationSidebar } from './components/NavigationSidebar';
import { TopHeaderBar } from './components/TopHeaderBar';
import { ServiceNowRestInspector } from './components/ServiceNowRestInspector';
import { AuthenticationModal } from './components/Modals/AuthenticationModal';
import { BusinessImpactModal } from './components/Modals/BusinessImpactModal';
import { RestorationConfirmModal } from './components/Modals/RestorationConfirmModal';
import { WebRTCCallModal } from './components/Modals/WebRTCCallModal';

// Pages
import { OverviewDashboard } from './components/Pages/OverviewDashboard';
import { AccountsPage } from './components/Pages/AccountsPage';
import { BillingPage } from './components/Pages/BillingPage';
import { OrdersPage } from './components/Pages/OrdersPage';
import { MyServicesPage } from './components/Pages/MyServicesPage';
import { ServiceDetailPage } from './components/Pages/ServiceDetailPage';
import { ActiveCasesPage } from './components/Pages/ActiveCasesPage';
import { ActiveCaseDetailPage } from './components/Pages/ActiveCaseDetailPage';
import { CreateCasePage } from './components/Pages/CreateCasePage';
import { NotificationsPage } from './components/Pages/NotificationsPage';
import { SupportPage } from './components/Pages/SupportPage';
import { CaseHistoryPage } from './components/Pages/CaseHistoryPage';
import { ClosedCaseDetailPage } from './components/Pages/ClosedCaseDetailPage';
import { ProfilePreferencesPage } from './components/Pages/ProfilePreferencesPage';
import { SecurityPage } from './components/Pages/SecurityPage';
import { ServiceNowAutonomousNLQChat } from './components/ServiceNowAutonomousNLQChat';
import { ServiceNowNativeChatLeft } from './components/ServiceNowNativeChatLeft';


export function App() {
  const [authenticated, setAuthenticated] = useState<boolean>(() => {
    return serviceNowAuthService.isAuthenticated();
  });

  const [nlqChatOpen, setNlqChatOpen] = useState<boolean>(() =>
    serviceNowAuthService.isAuthenticated() &&
    (typeof window !== 'undefined' ? localStorage.getItem('sn_feature_now_assist_enabled') !== 'false' : true)
  );
  const [nlqContext, setNlqContext] = useState<VirtualAssistantContext | undefined>(undefined);
  const [nlqTriggerId, setNlqTriggerId] = useState(0);
  const [nowAssistEnabled, setNowAssistEnabled] = useState<boolean>(() =>
    typeof window !== 'undefined' ? localStorage.getItem('sn_feature_now_assist_enabled') !== 'false' : true
  );
  const [topicVaEnabled, setTopicVaEnabled] = useState<boolean>(() =>
    typeof window !== 'undefined' ? localStorage.getItem('sn_feature_topic_va_enabled') === 'true' : false
  );
  const [topicVaOpen, setTopicVaOpen] = useState(false);

  useEffect(() => {
    const syncFeatureState = () => {
      setNowAssistEnabled(localStorage.getItem('sn_feature_now_assist_enabled') !== 'false');
      setTopicVaEnabled(localStorage.getItem('sn_feature_topic_va_enabled') === 'true');
    };
    window.addEventListener('storage', syncFeatureState);
    return () => window.removeEventListener('storage', syncFeatureState);
  }, []);

  useEffect(() => {
    if (authenticated && nowAssistEnabled) {
      setNlqChatOpen(true);
    }
  }, [authenticated, nowAssistEnabled]);
  const [page, setPage] = useState<PageType>('dashboard');
  const [previousPage, setPreviousPage] = useState<PageType | undefined>(undefined);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [impactOpen, setImpactOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [callOpen, setCallOpen] = useState(false);
  const [restInspectorOpen, setRestInspectorOpen] = useState(false);
  const [preselectedServiceId, setPreselectedServiceId] = useState<string | undefined>(undefined);
  
  // Selection state for detail pages
  const [selectedActiveCaseNum, setSelectedActiveCaseNum] = useState<string>(() => serviceNowRestService.getActiveCases()[0]?.caseNumber || '');
  const [selectedClosedCaseNum, setSelectedClosedCaseNum] = useState<string>(() => serviceNowRestService.getClosedCases()[0]?.caseNumber || '');

  const [portalData, setPortalData] = useState<PortalData>(() => serviceNowRestService.getPortalData());
  const [timeline, setTimeline] = useState(() => serviceNowRestService.getTimeline());
  const [updates, setUpdates] = useState(() => serviceNowRestService.getApprovedUpdates());
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>(initialNotifications);
  const [openCasesCount, setOpenCasesCount] = useState<number>(() => serviceNowRestService.getActiveCases().length);
  const [ordersCount, setOrdersCount] = useState<number>(0);
  const [accountTier, setAccountTier] = useState<string>('Tier-1 Platinum SLA');
  const [ordersStage, setOrdersStage] = useState<string>('In Provisioning');
  const [outages, setOutages] = useState<any[]>([]);
  const [slaData, setSlaData] = useState<any | null>(null);

  const handleSyncBackend = async () => {
    setIsSyncing(true);
    try {
      const [freshActive, freshClosed, freshServices, accountData, freshOrders, freshOutages, freshSla, freshNotifications]: any = await Promise.all([
        serviceNowRestService.fetchActiveCases(10, true),
        serviceNowRestService.fetchClosedCases(10, true),
        serviceNowRestService.fetchServices(),
        serviceNowRestService.fetchAccountDetails(),
        serviceNowRestService.fetchOrders(),
        serviceNowRestService.fetchOutages(),
        serviceNowRestService.fetchSla(),
        serviceNowRestService.fetchNotifications()
      ]);
      setOutages(freshOutages || []);
      setSlaData(freshSla || null);
      if (Array.isArray(freshNotifications)) {
        setNotifications(freshNotifications);
      }
      const refreshedPortalData = serviceNowRestService.getPortalData();
      if (accountData?.accountName) {
        refreshedPortalData.account = accountData.accountName;
      }
      refreshedPortalData.servicesList = freshServices || [];
      if (accountData?.accountName === 'No Account Associated' || !accountData?.accountId) {
        refreshedPortalData.invoices = [];
        refreshedPortalData.contracts = [];
        refreshedPortalData.mobileSubscriptions = [];
        refreshedPortalData.fiberBroadband = [];
        refreshedPortalData.voiceTrunks = [];
        refreshedPortalData.service = '';
        refreshedPortalData.serviceId = '';
        refreshedPortalData.caseNumber = '';
        refreshedPortalData.incidentReference = '';
        setUpdates([]);
        setOutages([]);
      }
      setPortalData(refreshedPortalData);
      setOpenCasesCount(freshActive.length);
      setOrdersCount(freshOrders?.length || 0);
      if (accountData?.contractTier) {
        setAccountTier(accountData.contractTier.includes('SLA') ? accountData.contractTier : `${accountData.contractTier} SLA`);
      }
      if (freshOrders && freshOrders.length > 0) {
        const topStage = freshOrders[0].currentMilestone || freshOrders[0].status || 'In Provisioning';
        setOrdersStage(topStage.startsWith('In ') ? topStage : `In ${topStage}`);
      } else {
        setOrdersStage('None');
      }
      setUpdates(serviceNowRestService.getApprovedUpdates());
      if (freshActive.length > 0 && (!selectedActiveCaseNum || !freshActive.some(c => c.caseNumber === selectedActiveCaseNum))) {
        setSelectedActiveCaseNum(freshActive[0].caseNumber);
      }
    } catch (err) {
      console.warn('Backend sync error:', err);
    } finally {
      setIsSyncing(false);
    }
  };

  React.useEffect(() => {
    if (authenticated) {
      handleSyncBackend();
    }
  }, [authenticated]);

  React.useEffect(() => {
    const handleCasesUpdatedGlobal = () => {
      const active = serviceNowRestService.getActiveCases();
      setOpenCasesCount(active.length);
      setPortalData(serviceNowRestService.getPortalData());
      if (authenticated) {
        handleSyncBackend();
      }
    };

    window.addEventListener('b2c_cases_updated', handleCasesUpdatedGlobal);
    return () => {
      window.removeEventListener('b2c_cases_updated', handleCasesUpdatedGlobal);
    };
  }, [authenticated]);

  const unreadNotificationCount = notifications.filter(n => !n.isRead).length;

  const handleMarkAllNotificationsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
  };

  const handleToggleNotificationRead = (id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: !n.isRead } : n));
  };

  if (!authenticated) {
    return (
      <AuthenticationModal 
        onComplete={() => {
          if (typeof window !== 'undefined') {
            sessionStorage.setItem('sn_portal_authenticated', 'true');
            localStorage.setItem('sn_portal_authenticated', 'true');
          }
          setAuthenticated(true);
          if (localStorage.getItem('sn_feature_now_assist_enabled') !== 'false') {
            setNlqChatOpen(true);
          }
          const freshData = serviceNowRestService.getPortalData();
          setPortalData(freshData);
          handleSyncBackend();
        }} 
      />
    );
  }

  const handleLogout = () => {
    serviceNowAuthService.logout();
    setAuthenticated(false);
    setPage('dashboard');
    const resetData = serviceNowRestService.getPortalData();
    setPortalData(resetData);
  };

  const go = (target: PageType, param?: string) => {
    if (target === 'create-case') {
      setPreselectedServiceId(param);
    }
    // Track originating page for dynamic back buttons
    if (page !== target && page !== 'case-detail' && page !== 'closed-case') {
      setPreviousPage(page);
    }
    setPage(target);
    setMobileMenu(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openVirtualAssistant = (ctx?: VirtualAssistantContext) => {
    setNlqContext(ctx);
    setNlqTriggerId((prev) => prev + 1);
    setNlqChatOpen(true);
  };

  const restConfig = serviceNowRestService.getRestConfig();

  let content = (
    <OverviewDashboard
      portalData={portalData}
      updates={updates}
      onNavigate={go}
      onOpenVirtualAssistant={openVirtualAssistant}
      onOpenNlqChat={() => setNlqChatOpen(true)}
      onSelectActiveCase={(caseNum) => setSelectedActiveCaseNum(caseNum)}
      onSyncCases={handleSyncBackend}
      isSyncing={isSyncing}
      notificationsCount={notifications.length}
      unreadNotificationsCount={unreadNotificationCount}
      openCasesCount={openCasesCount}
      ordersCount={ordersCount}
      accountTier={accountTier}
      ordersStage={ordersStage}
      outages={outages}
      slaData={slaData}
    />
  );

  if (page === 'account') {
    content = <AccountsPage onNavigate={go} onOpenCall={() => setCallOpen(true)} />;
  }
  if (page === 'orders') {
    content = <OrdersPage onNavigate={go} />;
  }
  if (page === 'services') {
    content = (
      <MyServicesPage
        portalData={portalData}
        onNavigate={go}
        onOpenVirtualAssistant={openVirtualAssistant}
        onSelectActiveCase={(caseNum) => setSelectedActiveCaseNum(caseNum)}
        onSyncCases={handleSyncBackend}
        isSyncing={isSyncing}
      />
    );
  }
  if (page === 'service-detail') content = <ServiceDetailPage portalData={portalData} onNavigate={go} />;
  if (page === 'cases') {
    content = (
      <ActiveCasesPage
        portalData={portalData}
        onNavigate={go}
        onOpenVirtualAssistant={openVirtualAssistant}
        onSelectActiveCase={(caseNum) => setSelectedActiveCaseNum(caseNum)}
        onSelectClosedCase={(caseNum) => setSelectedClosedCaseNum(caseNum)}
        initialTab="active"
        onOpenCall={() => setCallOpen(true)}
        onCasesUpdated={(activeCount) => {
          setOpenCasesCount(activeCount);
          setPortalData(serviceNowRestService.getPortalData());
        }}
      />
    );
  }
  if (page === 'create-case') {
    content = (
      <CreateCasePage
        portalData={portalData}
        preselectedServiceId={preselectedServiceId}
        onNavigate={go}
        onCaseCreated={() => {
          const freshCases = serviceNowRestService.getActiveCases();
          setOpenCasesCount(freshCases.length);
          setPortalData(serviceNowRestService.getPortalData());
          if (freshCases.length > 0) {
            setSelectedActiveCaseNum(freshCases[0].caseNumber);
          }
        }}
      />
    );
  }
  if (page === 'case-detail') {
    content = (
      <ActiveCaseDetailPage
        portalData={portalData}
        timeline={timeline}
        selectedCaseNum={selectedActiveCaseNum}
        previousPage={previousPage}
        onNavigate={go}
        onOpenImpact={() => setImpactOpen(true)}
        onOpenConfirm={() => setConfirmOpen(true)}
        onOpenCall={() => setCallOpen(true)}
        onOpenVirtualAssistant={openVirtualAssistant}
        onCaseClosed={() => {
          setOpenCasesCount(serviceNowRestService.getActiveCases().length);
          setTimeline(serviceNowRestService.getTimeline());
          setUpdates(serviceNowRestService.getApprovedUpdates());
          setPortalData(serviceNowRestService.getPortalData());
        }}
      />
    );
  }
  if (page === 'billing') {
    content = (
      <BillingPage
        portalData={portalData}
        onNavigate={go}
        onSync={handleSyncBackend}
        isSyncing={isSyncing}
      />
    );
  }
  if (page === 'notifications') {
    content = (
      <NotificationsPage
        portalData={portalData}
        updates={updates}
        onNavigate={go}
        notifications={notifications}
        onMarkAllRead={handleMarkAllNotificationsRead}
        onToggleRead={handleToggleNotificationRead}
      />
    );
  }
  if (page === 'support') {
    content = (
      <ActiveCasesPage
        portalData={portalData}
        onNavigate={go}
        onOpenVirtualAssistant={openVirtualAssistant}
        onSelectActiveCase={(caseNum) => setSelectedActiveCaseNum(caseNum)}
        onSelectClosedCase={(caseNum) => setSelectedClosedCaseNum(caseNum)}
        initialTab="escalation"
        onOpenCall={() => setCallOpen(true)}
        onCasesUpdated={(activeCount) => {
          setOpenCasesCount(activeCount);
          setPortalData(serviceNowRestService.getPortalData());
        }}
      />
    );
  }
  if (page === 'history') {
    content = (
      <ActiveCasesPage
        portalData={portalData}
        onNavigate={go}
        onOpenVirtualAssistant={openVirtualAssistant}
        onSelectActiveCase={(caseNum) => setSelectedActiveCaseNum(caseNum)}
        onSelectClosedCase={(caseNum) => setSelectedClosedCaseNum(caseNum)}
        initialTab="closed"
        onOpenCall={() => setCallOpen(true)}
        onCasesUpdated={(activeCount) => setOpenCasesCount(activeCount)}
      />
    );
  }
  if (page === 'closed-case') {
    content = (
      <ClosedCaseDetailPage
        portalData={portalData}
        selectedCaseNumber={selectedClosedCaseNum}
        previousPage={previousPage}
        onNavigate={go}
        onOpenVirtualAssistant={openVirtualAssistant}
      />
    );
  }
  if (page === 'profile') content = <ProfilePreferencesPage portalData={portalData} onNavigate={go} onLogout={handleLogout} />;
  if (page === 'security') content = <SecurityPage portalData={portalData} onLogout={handleLogout} />;

  return (
    <div className="min-h-screen bg-[#F4F8FA] text-slate-900 font-sans flex overflow-x-hidden max-w-full">
      
      {/* 1. Left Navigation Sidebar */}
      <NavigationSidebar
        activePage={page}
        onNavigate={go}
        onLogout={handleLogout}
        portalData={portalData}
        onOpenClickToCall={() => setCallOpen(true)}
        onOpenRestInspector={() => setRestInspectorOpen(true)}
        isRestMockMode={!restConfig.isLiveMode}
        mobileMenuOpen={mobileMenu}
        setMobileMenuOpen={setMobileMenu}
        showRestInspector={SERVICENOW_CONFIG.showRestInspector}
        unreadNotificationCount={unreadNotificationCount}
        openCasesCount={openCasesCount}
        ordersCount={ordersCount}
      />

      {/* 2. Main Content Layout */}
      <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden lg:pl-64">
        
        {/* Top Header Bar */}
        <TopHeaderBar
          portalData={portalData}
          onNavigate={go}
          onSelectActiveCase={(caseNum) => setSelectedActiveCaseNum(caseNum)}
          onLogout={handleLogout}
          mobileMenuOpen={mobileMenu}
          setMobileMenuOpen={setMobileMenu}
          unreadNotificationCount={unreadNotificationCount}
          onOpenTopicVa={topicVaEnabled ? () => setTopicVaOpen(true) : undefined}
        />

        {/* Dynamic Page Container */}
        <main className="min-h-[calc(100vh-4rem)] w-full min-w-0 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-24">
          <div className="mx-auto max-w-6xl min-w-0">{content}</div>
        </main>
      </div>

      {/* Modals & Drawers */}
      <BusinessImpactModal
        open={impactOpen}
        onClose={() => setImpactOpen(false)}
        portalData={portalData}
        onSubmitSuccess={() => {
          setUpdates(serviceNowRestService.getApprovedUpdates());
        }}
      />

      <RestorationConfirmModal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        portalData={portalData}
        onConfirmSuccess={() => {
          setTimeline(serviceNowRestService.getTimeline());
          setUpdates(serviceNowRestService.getApprovedUpdates());
        }}
      />

      <WebRTCCallModal
        open={callOpen}
        onClose={() => setCallOpen(false)}
        portalData={portalData}
      />

      {SERVICENOW_CONFIG.showRestInspector && (
        <ServiceNowRestInspector
          isOpen={restInspectorOpen}
          onClose={() => setRestInspectorOpen(false)}
        />
      )}

      {/* Unified Now Assist Virtual Agent Chat */}
      <ServiceNowAutonomousNLQChat
        isOpen={nlqChatOpen}
        onClose={() => setNlqChatOpen(false)}
        customerName={portalData.customer || ''}
        customerEmail={portalData.email || ''}
        initialContext={nlqContext}
        contextTriggerId={nlqTriggerId}
        onNavigateToPage={(targetPage, param) => {
          setNlqChatOpen(false);
          go(targetPage, param);
        }}
      />

      {/* Topic-Based Virtual Agent (native_va_chat guided diagnostic flow, OFF by default in Preferences) */}
      {topicVaEnabled && (
        <ServiceNowNativeChatLeft
          externalOpen={topicVaOpen}
          onExternalClose={() => setTopicVaOpen(false)}
          hideFloatingButton
        />
      )}

      {/* Unified Floating Personal Assistant Launcher */}
      {!nlqChatOpen && (
        <button
          type="button"
          onClick={() => {
            setNlqContext(undefined);
            setNlqChatOpen(true);
          }}
          className={`fixed bottom-5 right-5 z-40 flex items-center gap-2.5 rounded-full px-4 py-2.5 text-xs font-semibold shadow-xl border transition-all hover:scale-[1.03] cursor-pointer ${
            nowAssistEnabled
              ? 'bg-[#032D42] hover:bg-[#0B4664] text-white border-[#1E5370]'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-300'
          }`}
          title={nowAssistEnabled ? 'Open Personal Assistant' : 'Personal Assistant is currently disabled in Profile Preferences'}
        >
          <span className={`w-6 h-6 rounded-full flex items-center justify-center ${
            nowAssistEnabled
              ? 'bg-gradient-to-br from-[#4F52BD] to-[#7C3AED]'
              : 'bg-slate-300'
          }`}>
            <Sparkles className="w-3.5 h-3.5 text-white" />
          </span>
          <span>{nowAssistEnabled ? 'Personal Assistant' : 'Personal Assistant · Off'}</span>
          <span className={`w-2 h-2 rounded-full ${nowAssistEnabled ? 'bg-[#62D84E]' : 'bg-slate-400'}`} />
        </button>
      )}

    </div>
  );
}

export default App;
