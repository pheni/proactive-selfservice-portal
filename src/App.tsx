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
import { ServiceNowBotToBotPremiumChat } from './components/ServiceNowBotToBotPremiumChat';
import { ServiceNowNativeChatLeft } from './components/ServiceNowNativeChatLeft';


export function App() {
  const [authenticated, setAuthenticated] = useState<boolean>(() => {
    return serviceNowAuthService.isAuthenticated();
  });

  const [nlqChatOpen, setNlqChatOpen] = useState<boolean>(false);
  const [proactiveTeaserDismissed, setProactiveTeaserDismissed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? sessionStorage.getItem('sn_proactive_teaser_dismissed') === 'true' : false
  );
  const [proactivePopoverOpen, setProactivePopoverOpen] = useState<boolean>(false);
  const [popoverPrioFilter, setPopoverPrioFilter] = useState<'all' | 'p1' | 'p2'>('all');
  const [teaserHovered, setTeaserHovered] = useState<boolean>(false);
  const [casesTabResetKey, setCasesTabResetKey] = useState<number>(0);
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

  const getCachedAccountForUser = (fallbackEmail?: string): { accountName?: string; accountSysId?: string } => {
    if (typeof window === 'undefined') return {};
    const email = (
      fallbackEmail ||
      sessionStorage.getItem('sn_email') ||
      localStorage.getItem('sn_email') ||
      ''
    ).trim().toLowerCase();
    if (email) {
      try {
        const raw = sessionStorage.getItem(`b2b_account_cache_${email}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.accountName) return parsed;
        }
      } catch {
        // ignore storage parse errors
      }
      if (email.endsWith('@tataglobal.com')) {
        return {
          accountName: 'Tata B2B Enterprise Services',
          accountSysId: '66c0d2e02bc4935016f8f0aef291bf09'
        };
      }
    }
    return {};
  };

  const [portalData, setPortalData] = useState<PortalData>(() => {
    const base = serviceNowRestService.getPortalData();
    const cached = getCachedAccountForUser(base.email);
    if (cached.accountName && !base.account) {
      base.account = cached.accountName;
    }
    return base;
  });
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

  const cleanCaseTitle = (raw?: string) =>
    String(raw || '')
      .replace(/^[a-f0-9]{32}:\s*/i, '')
      .replace(/[:\-\s]*\bundefined\b/gi, '')
      .trim();

  const activeCasesList = serviceNowRestService.getActiveCases();
  const p1P2Tickets = [...activeCasesList]
    .filter((c) => /^(p?1|p?2|critical|high)\b/i.test(String(c.priority || '').trim()))
    .sort((a, b) => {
      const aP1 = /1|critical/i.test(String(a.priority || '')) ? 0 : 1;
      const bP1 = /1|critical/i.test(String(b.priority || '')) ? 0 : 1;
      return aP1 - bP1;
    });
  const p1P2Count = p1P2Tickets.length;
  const p1OnlyCount = p1P2Tickets.filter((c) => /1|critical/i.test(String(c.priority || ''))).length;
  const p2OnlyCount = p1P2Count - p1OnlyCount;
  const visiblePopoverTickets = p1P2Tickets.filter((c) => {
    if (popoverPrioFilter === 'p1') return /1|critical/i.test(String(c.priority || ''));
    if (popoverPrioFilter === 'p2') return !/1|critical/i.test(String(c.priority || ''));
    return true;
  });

  useEffect(() => {
    if (!authenticated || !nowAssistEnabled || proactiveTeaserDismissed || proactivePopoverOpen || p1P2Count === 0 || teaserHovered) {
      return;
    }
    const timer = window.setTimeout(() => {
      setProactiveTeaserDismissed(true);
      if (typeof window !== 'undefined') sessionStorage.setItem('sn_proactive_teaser_dismissed', 'true');
    }, 60000);
    return () => window.clearTimeout(timer);
  }, [authenticated, nowAssistEnabled, proactiveTeaserDismissed, proactivePopoverOpen, p1P2Count, teaserHovered]);
  const loggedInUserName =
    portalData.customer ||
    (typeof window !== 'undefined' ? sessionStorage.getItem('sn_fullname') || sessionStorage.getItem('sn_username') : '') ||
    'User';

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
        try {
          const emailKey = (
            refreshedPortalData.email ||
            sessionStorage.getItem('sn_email') ||
            localStorage.getItem('sn_email') ||
            ''
          ).trim().toLowerCase();
          if (emailKey) {
            sessionStorage.setItem(
              `b2b_account_cache_${emailKey}`,
              JSON.stringify({
                accountName: accountData.accountName,
                accountSysId: accountData.accountId || ''
              })
            );
          }
        } catch {
          // ignore storage quota errors
        }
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
      const cached = getCachedAccountForUser(portalData.email);
      if (cached.accountName) {
        setPortalData((prev) =>
          prev.account === cached.accountName
            ? prev
            : { ...prev, account: cached.accountName! }
        );
      }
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
            // Session Lifecycle Hygiene: clear any ended chat sessions on fresh login
            for (let i = sessionStorage.length - 1; i >= 0; i--) {
              const k = sessionStorage.key(i);
              if (k && (k.startsWith('sn_now_assist_chat_session_') || k.startsWith('b2b_va_bot_session_'))) {
                try {
                  const parsed = JSON.parse(sessionStorage.getItem(k) || '{}');
                  if (parsed?.sessionEnded) sessionStorage.removeItem(k);
                } catch {
                  // ignore malformed entries
                }
              }
            }
          }
          setProactiveTeaserDismissed(false);
          setAuthenticated(true);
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
    // Clear stale explicit assistant context on page navigation unless set by a CTA
    setNlqContext(undefined);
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
      onOpenNlqChat={() => {
        setNlqContext(undefined);
        setNlqChatOpen(true);
      }}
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
        key={`cases-${casesTabResetKey}`}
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

      {/* Bottom-Left: Independent ServiceNow Premium Virtual Agent (Bot-to-Bot API) */}
      <ServiceNowBotToBotPremiumChat
        customerName={portalData.customer || ''}
        customerEmail={portalData.email || ''}
        userName={loggedInUserName}
        accountName={portalData.companyName || portalData.account || 'Enterprise Account'}
        activePage={page}
        selectedCase={(() => {
          if (page !== 'case-detail' || !selectedActiveCaseNum) return undefined;
          const match = activeCasesList.find((c) => c.caseNumber === selectedActiveCaseNum);
          return {
            number: selectedActiveCaseNum,
            short_description: cleanCaseTitle(match?.description || match?.service || ''),
            status: match?.status || 'Open',
            priority: match?.priority || ''
          };
        })()}
        degradedCount={outages.length}
        openCasesCount={openCasesCount}
        onNavigateToPage={(targetPage, param) => go(targetPage, param)}
        onOpenCaseInSupportCenter={(caseNumber) => {
          setSelectedActiveCaseNum(caseNumber);
          setPreviousPage('cases');
          setPage('case-detail');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onCaseMutated={() => {
          handleSyncBackend();
        }}
      />

      {/* Bottom-Right: Existing Personal Assistant (/nlq-chat — UNTOUCHED backend) */}
      <ServiceNowAutonomousNLQChat
        isOpen={nlqChatOpen}
        onClose={() => setNlqChatOpen(false)}
        customerName={portalData.customer || ''}
        customerEmail={portalData.email || ''}
        userName={loggedInUserName}
        accountName={portalData.companyName || portalData.account || 'Enterprise Account'}
        activePage={page}
        selectedCase={(() => {
          if (page !== 'case-detail' || !selectedActiveCaseNum) return undefined;
          const match = activeCasesList.find((c) => c.caseNumber === selectedActiveCaseNum);
          return {
            number: selectedActiveCaseNum,
            short_description: cleanCaseTitle(match?.description || match?.service || ''),
            status: match?.status || 'Open',
            priority: match?.priority || ''
          };
        })()}
        initialContext={nlqContext}
        contextTriggerId={nlqTriggerId}
        onNavigateToPage={(targetPage, param) => {
          setNlqChatOpen(false);
          go(targetPage, param);
        }}
        onOpenCaseInSupportCenter={(caseNumber) => {
          setSelectedActiveCaseNum(caseNumber);
          setPreviousPage('cases');
          setPage('case-detail');
          setNlqChatOpen(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onCaseMutated={() => {
          handleSyncBackend();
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

      {/* Bottom-Right Non-Blocking Floating Proactive Teaser + Popover + Personal Assistant Launcher */}
      {!nlqChatOpen && (
        <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-2.5 pointer-events-none">
          {nowAssistEnabled && proactivePopoverOpen && p1P2Count > 0 && (
            <div
              role="dialog"
              aria-label="Active P1 and P2 Tickets"
              onMouseEnter={() => setTeaserHovered(true)}
              onMouseLeave={() => setTeaserHovered(false)}
              className="pointer-events-auto w-[360px] max-w-[calc(100vw-2rem)] max-h-[min(460px,calc(100vh-6rem))] flex flex-col bg-white border border-slate-200 shadow-2xl rounded-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-2"
            >
              <div className="bg-[#032D42] text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0">
                <div>
                  <div className="text-xs font-bold">Active P1 & P2 Account Cases ({p1P2Count})</div>
                  <div className="text-[10.5px] text-slate-300">Account-wide priority incident summary ({portalData.companyName || 'Enterprise Account'})</div>
                </div>
                <button
                  type="button"
                  onClick={() => setProactivePopoverOpen(false)}
                  aria-label="Close P1/P2 popover"
                  className="text-slate-300 hover:text-white font-bold px-1.5 py-0.5 rounded hover:bg-white/10 cursor-pointer"
                >
                  ×
                </button>
              </div>
              {p1P2Count > 3 && (
                <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-100 flex items-center gap-1.5 shrink-0">
                  {([
                    { key: 'all', label: `All (${p1P2Count})` },
                    { key: 'p1', label: `P1 (${p1OnlyCount})` },
                    { key: 'p2', label: `P2 (${p2OnlyCount})` }
                  ] as const).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setPopoverPrioFilter(tab.key)}
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold transition cursor-pointer ${
                        popoverPrioFilter === tab.key
                          ? 'bg-[#032D42] text-white'
                          : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-2 space-y-1">
                {visiblePopoverTickets.map((t) => {
                  const cleanDesc = cleanCaseTitle(t.description);
                  return (
                    <button
                      key={t.caseNumber}
                      type="button"
                      onClick={() => {
                        setProactivePopoverOpen(false);
                        setProactiveTeaserDismissed(true);
                        if (typeof window !== 'undefined') sessionStorage.setItem('sn_proactive_teaser_dismissed', 'true');
                        setNlqContext({
                          caseNumber: t.caseNumber,
                          serviceName: cleanCaseTitle(t.service || cleanDesc),
                          status: `${t.priority} · ${t.status}`
                        });
                        setNlqTriggerId((n) => n + 1);
                        setNlqChatOpen(true);
                      }}
                      className="w-full text-left p-2 rounded-xl hover:bg-slate-50 space-y-1 transition cursor-pointer group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold text-[#032D42] group-hover:text-[#0F766E]">{t.caseNumber}</span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border leading-none ${
                              /1|critical/i.test(String(t.priority))
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {t.priority}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded-full">
                            {t.status}
                          </span>
                        </div>
                      </div>
                      <p className="text-[11.5px] text-slate-700 line-clamp-2">{cleanDesc}</p>
                    </button>
                  );
                })}
              </div>
              <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setProactivePopoverOpen(false);
                    setProactiveTeaserDismissed(true);
                    if (typeof window !== 'undefined') sessionStorage.setItem('sn_proactive_teaser_dismissed', 'true');
                    setNlqContext({
                      caseNumber: '',
                      caseNumbers: p1P2Tickets.map((t) => t.caseNumber),
                      serviceName: '',
                      status: `${p1P2Count} Active Account P1/P2 Cases`
                    });
                    setNlqTriggerId((n) => n + 1);
                    setNlqChatOpen(true);
                  }}
                  className="flex-1 py-2 px-3 rounded-xl bg-[#0F766E] hover:bg-[#0D9488] text-white text-xs font-semibold shadow-xs transition cursor-pointer"
                >
                  Get Help Now
                </button>
                <button
                  type="button"
                  title="Open full Support Center"
                  onClick={(e) => {
                    e.stopPropagation();
                    setProactivePopoverOpen(false);
                    setProactiveTeaserDismissed(true);
                    setSelectedActiveCaseNum('');
                    setSelectedClosedCaseNum('');
                    setPreviousPage(undefined);
                    setCasesTabResetKey((k) => k + 1);
                    go('cases');
                  }}
                  className="py-2 px-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-[#032D42] text-[11px] font-semibold transition cursor-pointer whitespace-nowrap"
                >
                  Support Center
                </button>
              </div>
            </div>
          )}

          {nowAssistEnabled && !proactiveTeaserDismissed && !proactivePopoverOpen && p1P2Count > 0 && (
            <div
              onMouseEnter={() => setTeaserHovered(true)}
              onMouseLeave={() => setTeaserHovered(false)}
              className="pointer-events-auto max-w-[320px] bg-white border border-amber-300 shadow-lg rounded-2xl px-3.5 py-2.5 text-xs text-slate-800 flex items-start gap-2 animate-in fade-in slide-in-from-bottom-2"
            >
              <button
                type="button"
                onClick={() => setProactivePopoverOpen(true)}
                className="text-left flex-1 cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5 font-bold text-amber-800 mb-0.5">
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                  <span>Priority Incident Alert</span>
                </span>
                <span className="block text-[11.5px] text-slate-700 leading-snug">
                  Hi {loggedInUserName}, your account has {p1P2Count} open P1/P2 {p1P2Count === 1 ? 'case' : 'cases'} — need help?
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProactiveTeaserDismissed(true);
                  if (typeof window !== 'undefined') sessionStorage.setItem('sn_proactive_teaser_dismissed', 'true');
                }}
                aria-label="Dismiss proactive alert teaser"
                className="text-slate-400 hover:text-slate-700 font-bold px-1 cursor-pointer"
              >
                ×
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setProactivePopoverOpen(false);
              setProactiveTeaserDismissed(true);
              setNlqContext(undefined);
              setNlqChatOpen(true);
            }}
            className={`pointer-events-auto flex items-center gap-2.5 rounded-full px-4 py-2.5 text-xs font-semibold shadow-xl border transition-all hover:scale-[1.03] cursor-pointer ${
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
        </div>
      )}

    </div>
  );
}

export default App;
