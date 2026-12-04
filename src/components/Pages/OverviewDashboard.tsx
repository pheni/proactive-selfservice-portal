import React, { useState, useMemo } from 'react';
import { PageHeader, Card, Badge, Button } from '../UIPrimitives';
import { 
  PortalData, 
  ApprovedUpdate, 
  VirtualAssistantContext, 
  ManagedServiceItem,
  MobileSubscriptionItem,
  FiberBroadbandItem
} from '../../types/portalTypes';
import { serviceNowRestService, baseCustomerServices } from '../../services/servicenowApi';
import { SLA_TARGET_CATALOG } from '../../config/telecomCatalog.config';
import { 
  ChevronRight, 
  ChevronLeft,
  ArrowRight, 
  ShieldCheck, 
  Activity, 
  PlusCircle, 
  Bot, 
  RefreshCw, 
  CheckCircle2, 
  AlertTriangle, 
  AlertOctagon,
  ArrowUpRight, 
  Building2, 
  Package, 
  Wifi, 
  Smartphone, 
  Radio, 
  Network,
  SlidersHorizontal,
  Layers,
  ExternalLink,
  Sparkles,
  Clock,
  Server,
  Cpu
} from 'lucide-react';

interface OverviewDashboardProps {
  portalData: PortalData;
  updates: ApprovedUpdate[];
  onNavigate: (page: any, param?: string) => void;
  onOpenVirtualAssistant?: (context?: VirtualAssistantContext) => void;
  onOpenNlqChat?: () => void;
  onSelectActiveCase?: (caseNum: string) => void;
  onSyncCases?: () => Promise<void>;
  isSyncing?: boolean;
  notificationsCount?: number;
  unreadNotificationsCount?: number;
  openCasesCount?: number;
  ordersCount?: number;
  accountTier?: string;
  ordersStage?: string;
  outages?: any[];
  slaData?: any;
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  portalData,
  updates,
  onNavigate,
  onOpenVirtualAssistant,
  onOpenNlqChat,
  onSelectActiveCase,
  onSyncCases,
  isSyncing = false,
  notificationsCount = 4,
  unreadNotificationsCount = 0,
  openCasesCount,
  ordersCount,
  accountTier,
  ordersStage,
  outages = [],
  slaData
}) => {
  const firstName = portalData.customer ? portalData.customer.split(" ")[0] : "Customer";
  const currentHour = new Date().getHours();
  const timeGreeting = currentHour < 12 ? "Good morning" : currentHour < 18 ? "Good afternoon" : "Good evening";
  const showKpiSkeleton = isSyncing && (portalData.servicesList || []).length === 0 && serviceNowRestService.getActiveCases().length === 0;
  const [estateTab, setEstateTab] = useState<'wan' | 'fiber' | 'voice' | 'mobile'>('wan');
  const [activeAlertIdx, setActiveAlertIdx] = useState(0);
  const [spotlightServiceId, setSpotlightServiceId] = useState<string | null>(null);
  
  // Real-time dynamic service derivation aligned 1:1 with Services Hub 4 domains
  const services = portalData.servicesList || [];
  const totalServices = services.length;
  const activeCases = serviceNowRestService.getActiveCases();
  const displayedOpenCasesCount = openCasesCount ?? activeCases.length;
  const displayedOrdersCount = ordersCount !== undefined ? ordersCount : 0;
  const wanServicesPool = useMemo(() => services.filter(s => s.category === 'Core WAN & Circuits'), [services]);
  const fiberServicesPool = useMemo(() => services.filter(s => s.category === 'Fiber Broadband'), [services]);
  const voiceServicesPool = useMemo(() => services.filter(s => s.category === 'Voice & SIP Trunks'), [services]);
  const mobileServicesPool = useMemo(() => services.filter(s => s.category === 'Mobile Fleet & SIMs'), [services]);
  const wanCount = portalData.serviceMetrics?.core_wan ?? wanServicesPool.length;
  const fiberCount = portalData.serviceMetrics?.fiber_broadband ?? fiberServicesPool.length;
  const voiceCount = portalData.serviceMetrics?.voice_sip ?? voiceServicesPool.length;
  const mobileCount = portalData.serviceMetrics?.mobile_fleet ?? mobileServicesPool.length;
  const impairedWanCount = wanServicesPool.filter(s => s.status !== 'Operational' && s.status !== 'Restored').length;
  const impairedFiberCount = fiberServicesPool.filter(s => s.status !== 'Operational' && s.status !== 'Restored').length;
  const impairedVoiceCount = voiceServicesPool.filter(s => s.status !== 'Operational' && s.status !== 'Restored').length;
  const impairedMobileCount = mobileServicesPool.filter(s => s.status !== 'Operational' && s.status !== 'Restored').length;
  const topOutage = outages && outages.length > 0 ? outages[0] : null;

  const fiberList = portalData.fiberBroadband || serviceNowRestService.getFiberBroadband();
  const mobileList = portalData.mobileSubscriptions || serviceNowRestService.getMobileSubscriptions();

  // Major/Critical Incidents (P1 & P2 active cases linked to real TSM services — P3/P4 remain in Support Center)
  const activeAlerts = useMemo(() => {
    const alertMap = new Map<string, {
      id: string;
      circuitId: string;
      siteTag: string;
      serviceName: string;
      location: string;
      status: string;
      statusTone: 'red' | 'amber' | 'blue';
      caseNumber: string;
      description: string;
      priority: 'P1' | 'P2' | 'P3';
      slaSummary: string;
      openedTime: string;
      assignedTo: string;
      queue: string;
      latency: string;
      packetLoss: string;
      availability: string;
    }>();

    services.filter(s => s.status !== 'Operational' && s.status !== 'Restored').forEach((svc) => {
      const cktId = svc.circuitId || svc.id;
      const matchingCase =
        (svc.activeCaseNumber ? activeCases.find(c => c.caseNumber === svc.activeCaseNumber) : undefined) ||
        activeCases.find(c => c.serviceId === cktId);
      const casePriority = matchingCase?.priority || (svc.status === 'Critical' ? 'P1' : 'P2');

      // Only elevate P1 (Critical) and P2 (High) incidents to Incident Diagnostics (P3/P4 remain in Support Center)
      if (casePriority !== 'P1' && casePriority !== 'P2') {
        return;
      }

      const isP1 = casePriority === 'P1';
      const siteTag = svc.location.includes('Pune') ? 'Pune MPLS' :
                      svc.location.includes('Mumbai') ? 'Mumbai 10G' :
                      svc.location.includes('Singapore') ? 'Singapore Cloud' :
                      svc.name.split(' ')[0];

      const latencyVal = svc.latency ? svc.latency.replace(/Normal|Degraded|Elevated|\(|\)/g, '').trim() : (isP1 ? '48ms' : '32ms');
      const packetLossVal = svc.packetLoss ? svc.packetLoss : (isP1 ? '14.8%' : '1.4%');
      const realDesc = matchingCase?.description || svc.activeCaseDetails?.description || `${svc.name} active ${casePriority} support incident.`;

      alertMap.set(cktId, {
        id: svc.id,
        circuitId: cktId,
        siteTag,
        serviceName: svc.name,
        location: svc.location,
        status: isP1 ? 'Critical Incident' : 'High-Priority Incident',
        statusTone: isP1 ? 'red' : 'amber',
        caseNumber: svc.activeCaseNumber || matchingCase?.caseNumber || topOutage?.case_number || '',
        description: realDesc,
        priority: casePriority as 'P1' | 'P2',
        slaSummary: matchingCase?.slaDetails?.businessTimeLeft || matchingCase?.slaDetails?.name || `${casePriority} Assurance Queue`,
        openedTime: matchingCase?.openedTime || 'Active',
        assignedTo: matchingCase?.assignedTo || 'NOC Duty Lead',
        queue: matchingCase?.queue || 'Service Assurance Support Queue',
        latency: latencyVal,
        packetLoss: packetLossVal,
        availability: svc.availability || (isP1 ? '92.1%' : '97.4%')
      });
    });

    return Array.from(alertMap.values())
      .sort((a, b) => (a.priority === 'P1' && b.priority !== 'P1' ? -1 : a.priority !== 'P1' && b.priority === 'P1' ? 1 : 0))
      .slice(0, 5);
  }, [services, activeCases, topOutage]);

  // Top Alert Banner shows P1 Critical Outages ONLY; Diagnostics shows P1 + P2 (up to 5 circuits)
  const p1Alerts = useMemo(() => activeAlerts.filter(a => a.priority === 'P1'), [activeAlerts]);
  const bannerAlert = p1Alerts[0];
  const currentAlert = activeAlerts[activeAlertIdx] || activeAlerts[0];

  // Dynamic spotlighted service (strictly synchronized with selected alert & telemetry)
  const currentSpotlightService: ManagedServiceItem = useMemo(() => {
    if (currentAlert) {
      const matchInServices = services.find(s => s.id === currentAlert.circuitId || s.circuitId === currentAlert.circuitId);
      return {
        id: currentAlert.circuitId,
        circuitId: currentAlert.circuitId,
        name: currentAlert.serviceName,
        category: matchInServices?.category || 'Core WAN & Circuits',
        bandwidth: matchInServices?.bandwidth || '1 Gbps',
        location: currentAlert.location,
        status: currentAlert.priority === 'P1' ? 'Critical' : 'Degraded',
        availability: currentAlert.availability,
        latency: `Elevated (${currentAlert.latency})`,
        packetLoss: currentAlert.packetLoss,
        lastAssessed: 'Just now',
        activeCaseNumber: currentAlert.caseNumber,
        ...(matchInServices || {})
      };
    }
    if (spotlightServiceId) {
      const found = services.find(s => s.id === spotlightServiceId || s.circuitId === spotlightServiceId);
      if (found) return found;
    }
    return services[0] || null;
  }, [currentAlert, spotlightServiceId, services]);

  const isSpotlightDegraded = Boolean(currentAlert) || (currentSpotlightService?.status !== 'Operational' && currentSpotlightService?.status !== 'Restored');

  // Real case activity & dispatch stream grounded in ServiceNow case records
  const dynamicUpdates = useMemo(() => {
    const cktId = currentSpotlightService?.circuitId || currentSpotlightService?.id || '';
    const caseNum = currentSpotlightService?.activeCaseNumber || currentAlert?.caseNumber;
    const matchingCase = caseNum ? activeCases.find(c => c.caseNumber === caseNum) : undefined;

    if (isSpotlightDegraded && caseNum) {
      const realActs = serviceNowRestService.getCaseActivities(caseNum);
      if (realActs && realActs.length > 0) {
        const seen = new Set<string>();
        const dedupedActs = realActs.filter(act => {
          const norm = `${act.role}:${(act.text || '').trim().toLowerCase().slice(0, 40)}`;
          if (seen.has(norm)) return false;
          seen.add(norm);
          return true;
        });
        return dedupedActs.slice(0, 3).map(act => ({
          title: act.role === 'Customer' ? 'Customer Symptom Logged' : act.role === 'System Automation' ? 'NOC Case Dispatch' : 'NOC Specialist Update',
          category: act.role === 'Customer' ? 'Reported' : act.role === 'System Automation' ? 'Dispatch' : 'Engineering',
          categoryTone: (act.isUrgent ? 'red' : act.role === 'Customer' ? 'amber' : 'blue') as 'red' | 'amber' | 'blue' | 'green',
          text: (act.text || '').replace(/\bin ServiceNow\b/gi, 'in Assurance Portal'),
          time: act.timestamp || matchingCase?.openedTime || 'Active'
        }));
      }

      return [
        {
          title: `${matchingCase?.priority || currentAlert?.priority || 'P2'} Incident Active`,
          category: matchingCase?.status || 'Investigating',
          categoryTone: (matchingCase?.priority === 'P1' ? 'red' : 'amber') as 'red' | 'amber',
          text: matchingCase?.description || currentAlert?.description || `Active assurance case ${caseNum} on ${cktId}.`,
          time: matchingCase?.openedTime || currentAlert?.openedTime || 'Active'
        },
        {
          title: 'Assigned Engineering Queue',
          category: 'Dispatch',
          categoryTone: 'blue' as const,
          text: `Routed to ${matchingCase?.queue || currentAlert?.queue || 'Service Assurance Support Queue'} (${matchingCase?.assignedTo || currentAlert?.assignedTo || 'NOC Duty Lead'}).`,
          time: matchingCase?.openedTime || 'Active'
        }
      ];
    }

    // Nominal / Healthy Circuit Updates
    return [
      {
        title: 'Service Operational',
        category: 'Nominal',
        categoryTone: 'green' as const,
        text: `${currentSpotlightService?.name || cktId} is operating normally with ${currentSpotlightService?.availability || '99.98%'} 30-day availability.`,
        time: 'Live'
      },
      {
        title: 'Demarcation & Path Verified',
        category: 'Assurance',
        categoryTone: 'blue' as const,
        text: `Managed demarcation (${currentSpotlightService?.demarcation || 'Enterprise CPE'}) at ${currentSpotlightService?.location || 'Primary Site'} has zero active P1/P2 incidents.`,
        time: 'Live'
      }
    ];
  }, [currentSpotlightService, currentAlert, activeCases, isSpotlightDegraded]);

  // Dynamic domain slices aligned with Services Hub (sort impaired items first)
  const sortDegradedFirst = (list: ManagedServiceItem[]) =>
    [...list].sort((a, b) => {
      const aDeg = a.status !== 'Operational' && a.status !== 'Restored' ? 1 : 0;
      const bDeg = b.status !== 'Operational' && b.status !== 'Restored' ? 1 : 0;
      return bDeg - aDeg;
    }).slice(0, 4);

  const displayWanServices: ManagedServiceItem[] = useMemo(() => sortDegradedFirst(wanServicesPool), [wanServicesPool]);
  const displayFiberServices: ManagedServiceItem[] = useMemo(() => sortDegradedFirst(fiberServicesPool), [fiberServicesPool]);
  const displayVoiceServices: ManagedServiceItem[] = useMemo(() => sortDegradedFirst(voiceServicesPool), [voiceServicesPool]);
  const displayMobileServices: ManagedServiceItem[] = useMemo(() => sortDegradedFirst(mobileServicesPool), [mobileServicesPool]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <PageHeader
          eyebrow="B2B Telecom Command Center"
          title={`${timeGreeting}, ${firstName}`}
          description={portalData.account ? `${portalData.account} · Live service health, project orders, and technical assurance` : "Live service health, project orders, and technical assurance"}
        />

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {onSyncCases && (
            <Button
              variant="outline"
              onClick={() => onSyncCases()}
              disabled={isSyncing}
              className="flex items-center gap-1.5 text-xs py-2 px-3 border-slate-300 text-slate-700 hover:bg-slate-50 transition shadow-xs"
              title="Synchronize live service records"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin text-teal-600' : 'text-slate-500'}`} />
              <span>{isSyncing ? 'Syncing...' : 'Sync'}</span>
            </Button>
          )}
        </div>
      </div>

      {/* KPI Stats Cards (All Cards Fully Interactive & Clickable!) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        
        {/* KPI 1: Customer Account -> Navigates to Account */}
        <div 
          onClick={() => onNavigate('account')} 
          className="group cursor-pointer transition transform hover:-translate-y-1 h-full"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNavigate('account'); } }}
          aria-label="View Customer Account"
        >
          <Card className="p-5 h-full min-h-[110px] flex flex-col justify-between border-slate-200 group-hover:border-teal-400 group-hover:shadow-md transition">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
              <span>Customer Account</span>
              <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-teal-600 transition" />
            </div>
            {portalData.account ? (
              <div className="mt-2 text-base font-extrabold text-[#092E4C] leading-snug line-clamp-2 min-h-[2.5rem] flex items-center">
                {portalData.account}
              </div>
            ) : (
              <div className="mt-2 h-6 w-40 rounded-lg bg-slate-200 animate-pulse" />
            )}
          </Card>
        </div>

        {/* KPI 2: Active Orders -> Navigates to Orders Hub */}
        <div 
          onClick={() => onNavigate('orders')} 
          className="group cursor-pointer transition transform hover:-translate-y-1 h-full"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNavigate('orders'); } }}
          aria-label="View Orders"
        >
          <Card className="p-5 h-full min-h-[110px] flex flex-col justify-between border-slate-200 group-hover:border-blue-400 group-hover:shadow-md transition">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
              <span>Active Orders</span>
              <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-blue-600 transition" />
            </div>
            {showKpiSkeleton ? (
              <div className="mt-2 h-7 w-28 rounded-lg bg-slate-200 animate-pulse" />
            ) : (
              <div className="mt-2 text-2xl font-black text-[#092E4C]">{displayedOrdersCount} In Delivery</div>
            )}
          </Card>
        </div>

        {/* KPI 3: Support Center -> Navigates to Support Center (Cases) */}
        <div 
          onClick={() => onNavigate('cases')} 
          className="group cursor-pointer transition transform hover:-translate-y-1 h-full"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNavigate('cases'); } }}
          aria-label="View Support Center"
        >
          <Card className="p-5 h-full min-h-[110px] flex flex-col justify-between border-slate-200 group-hover:border-amber-400 group-hover:shadow-md transition">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
              <span>Support Center</span>
              <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-amber-600 transition" />
            </div>
            {showKpiSkeleton ? (
              <div className="mt-2 h-7 w-24 rounded-lg bg-slate-200 animate-pulse" />
            ) : (
              <div className="mt-2 text-2xl font-black text-[#092E4C]">{displayedOpenCasesCount} Open</div>
            )}
          </Card>
        </div>

        {/* KPI 4: Services Hub -> Navigates to Services Hub */}
        <div 
          onClick={() => onNavigate('services')} 
          className="group cursor-pointer transition transform hover:-translate-y-1 h-full"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNavigate('services'); } }}
          aria-label="View Services Hub"
        >
          <Card className="p-5 h-full min-h-[110px] flex flex-col justify-between border-slate-200 group-hover:border-teal-400 group-hover:shadow-md transition">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
              <span>Services Hub</span>
              <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-teal-600 transition" />
            </div>
            {showKpiSkeleton ? (
              <div className="mt-2 h-7 w-24 rounded-lg bg-slate-200 animate-pulse" />
            ) : (
              <div className="mt-2 text-2xl font-black text-[#092E4C]">
                {totalServices} {totalServices === 1 ? 'Subscription' : 'Subscriptions'}
              </div>
            )}
          </Card>
        </div>

      </div>

      {/* Context Intelligence Banner (P1 Critical Outages Only) */}
      {bannerAlert ? (
        <div className="rounded-2xl border border-rose-300 bg-gradient-to-r from-rose-50 via-amber-50/60 to-orange-50/40 p-4 sm:p-5 shadow-xs transition">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-rose-100 rounded-xl text-rose-700 shrink-0 mt-0.5 shadow-2xs">
                <AlertOctagon className="h-5 w-5 text-rose-600 animate-pulse" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-extrabold text-slate-900 text-sm">
                    {bannerAlert.serviceName}
                  </span>
                  <span className="font-mono text-xs font-bold text-rose-900 bg-rose-100/70 px-2 py-0.5 rounded-md border border-rose-200">
                    {bannerAlert.circuitId || bannerAlert.id}
                  </span>
                  <Badge tone="red">
                    {bannerAlert.priority} · {bannerAlert.status}
                  </Badge>
                  {p1Alerts.length > 1 && (
                    <span className="text-[11px] font-bold text-rose-700 bg-white px-2 py-0.5 rounded-md border border-rose-200">
                      +{p1Alerts.length - 1} more P1
                    </span>
                  )}
                  {bannerAlert.location && (
                    <span className="text-xs font-medium text-slate-700 bg-white/80 px-2 py-0.5 rounded-md border border-slate-200">
                      {bannerAlert.location}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-700 leading-relaxed max-w-4xl">
                  {bannerAlert.description}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-4 text-[11px] text-slate-600 font-mono">
                  <span>Assurance Case: <b className="text-slate-900">{bannerAlert.caseNumber}</b></span>
                  <span>Opened: <b className="text-slate-900">{bannerAlert.openedTime}</b></span>
                  <span>Queue: <b className="text-slate-900">{bannerAlert.queue}</b></span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 self-end lg:self-auto">
              <Button
                variant="outline"
                onClick={() => onNavigate('cases')}
                className="text-xs py-2 px-3 border-rose-200 hover:bg-rose-100/50 text-slate-900 font-semibold"
              >
                View All Cases ({displayedOpenCasesCount})
              </Button>

              <Button
                variant="teal"
                onClick={() => {
                  if (onSelectActiveCase) onSelectActiveCase(bannerAlert.caseNumber);
                  onNavigate('case-detail');
                }}
                className="text-xs py-2 px-3.5 shadow-sm font-semibold flex items-center gap-1.5"
              >
                <span>Track Progress ({bannerAlert.caseNumber})</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4 rounded-2xl border border-emerald-300 bg-emerald-50/70 p-5 sm:flex-row sm:items-center sm:justify-between shadow-xs">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-emerald-100 p-2 text-emerald-700 shrink-0 mt-0.5">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <b className="text-emerald-950 font-bold text-sm block">Zero P1 Critical Outages</b>
              <p className="mt-1 text-xs text-slate-600">
                No critical P1 outages are currently active.{displayedOpenCasesCount > 0 ? ` ${displayedOpenCasesCount} open support case${displayedOpenCasesCount === 1 ? '' : 's'} active in Support Center.` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={() => onNavigate('services')} variant="outline" className="shrink-0 text-xs bg-white text-emerald-800 border-emerald-300 hover:bg-emerald-50">
              View All Services
            </Button>
            <Button onClick={() => onNavigate('create-case')} variant="teal" className="shrink-0 text-xs shadow-md">
              + Raise Support Case
            </Button>
          </div>
        </div>
      )}

      {/* Section Header: Active Incident & Circuit Diagnostics */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            {isSpotlightDegraded ? 'Active Incident & Circuit Diagnostics' : 'Circuit Health & Live Diagnostics'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isSpotlightDegraded
              ? `Real-time telemetry, optical path topology, and NOC dispatch for ${currentSpotlightService.name} (${currentSpotlightService.circuitId || currentSpotlightService.id})`
              : `Live performance telemetry, availability tracking, and carrier assurance metrics for selected service`}
          </p>
        </div>

        {activeAlerts.length > 1 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-semibold text-slate-500 mr-1">Impacted Circuits:</span>
            {activeAlerts.slice(0, 5).map((al, idx) => (
              <button
                key={al.circuitId}
                type="button"
                onClick={() => {
                  setActiveAlertIdx(idx);
                  setSpotlightServiceId(al.circuitId);
                }}
                className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold transition cursor-pointer border ${
                  idx === activeAlertIdx
                    ? 'bg-[#092E4C] text-white border-[#092E4C] shadow-xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                }`}
              >
                {al.circuitId}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Unified NOC Command Center: Active Incident & Circuit Diagnostics */}
      <Card
        className={`overflow-hidden border border-slate-200/90 border-t-4 shadow-sm rounded-2xl bg-white ${
          isSpotlightDegraded ? 'border-t-rose-500' : 'border-t-[#0D9488]'
        }`}
      >
        {/* Top Context & Primary Action Bar (kept clear of bottom-right FAB) */}
        <div className="p-4 sm:px-6 bg-slate-50/90 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-black tracking-wide uppercase ${
              isSpotlightDegraded
                ? (currentSpotlightService.status === 'Critical' ? 'bg-rose-100 text-rose-800 border border-rose-200' : 'bg-amber-100 text-amber-800 border border-amber-200')
                : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
            }`}>
              <span className={`h-2 w-2 rounded-full ${
                isSpotlightDegraded ? 'bg-rose-600 animate-pulse' : 'bg-emerald-600'
              }`} />
              <span>{isSpotlightDegraded ? `${currentAlert?.priority || 'P1'} ${currentSpotlightService.status.toUpperCase()} INCIDENT` : 'NORMAL OPERATIONS'}</span>
            </div>

            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-800 shadow-2xs">
              {currentSpotlightService.circuitId || currentSpotlightService.id}
            </span>

            <span className="text-xs text-slate-500 font-medium hidden md:inline">
              {currentSpotlightService.category || 'Core WAN & Circuits'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (onOpenVirtualAssistant) {
                  onOpenVirtualAssistant({
                    caseNumber: currentSpotlightService.activeCaseNumber || currentAlert?.caseNumber || '',
                    serviceName: currentSpotlightService.name,
                    status: currentSpotlightService.status
                  });
                } else if (onOpenNlqChat) {
                  onOpenNlqChat();
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-[#4F52BD]/30 bg-[#4F52BD]/10 text-[#4F52BD] hover:bg-[#4F52BD]/15 transition cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Ask Personal Assistant</span>
            </button>

            <Button
              variant="outline"
              className="text-xs py-1.5 px-3 font-semibold border-slate-200 hover:border-slate-300 text-slate-700 bg-white shadow-2xs cursor-pointer"
              onClick={() => onNavigate('service-detail')}
            >
              Full Circuit Diagnostics
            </Button>

            {currentSpotlightService.activeCaseNumber ? (
              <Button
                variant="teal"
                className="text-xs py-1.5 px-3.5 shadow-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                onClick={() => {
                  if (onSelectActiveCase) onSelectActiveCase(currentSpotlightService.activeCaseNumber!);
                  onNavigate('case-detail');
                }}
              >
                <span>View Case {currentSpotlightService.activeCaseNumber}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button
                variant="teal"
                className="text-xs py-1.5 px-3.5 shadow-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                onClick={() => onNavigate('create-case', currentSpotlightService.id)}
              >
                <span>Raise Support Case</span>
              </Button>
            )}
          </div>
        </div>

        {/* 3-Column Core Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">

          {/* Column 1: Demarcation & Path Topology */}
          <div className="lg:col-span-4 p-5 space-y-4">
            <div>
              <div className="text-[10px] font-bold tracking-wider uppercase text-slate-400">Demarcation &amp; Asset Context</div>
              <h3 className="text-base font-bold text-slate-900 mt-1 leading-snug">{currentSpotlightService.name}</h3>
              <div className="mt-0.5 text-xs text-slate-500">
                Managed Service · {currentSpotlightService.bandwidth} · {currentSpotlightService.location}
              </div>
            </div>

            {/* Mini 3-Hop Carrier Path Topology */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <span>Service Path</span>
                <span className={isSpotlightDegraded ? 'text-rose-600' : 'text-emerald-700'}>
                  {isSpotlightDegraded ? (currentAlert?.status || 'Incident Active') : 'End-to-End Healthy'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1.5 pt-1">
                <div className="flex flex-col items-center text-center min-w-[64px]">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 ring-4 ring-emerald-100" />
                  <span className="text-[10px] font-bold text-slate-800 mt-1.5">Site Edge</span>
                  <span className="text-[9px] text-slate-500 font-mono truncate max-w-[70px]">{currentSpotlightService.siteCode || 'Site'}</span>
                </div>
                <div className="flex-1 h-0.5 bg-emerald-400 rounded-full" />
                <div className="flex flex-col items-center text-center min-w-[74px]">
                  <span className={`h-2.5 w-2.5 rounded-full ring-4 ${
                    isSpotlightDegraded ? 'bg-rose-500 ring-rose-100 animate-pulse' : 'bg-emerald-500 ring-emerald-100'
                  }`} />
                  <span className="text-[10px] font-bold text-slate-800 mt-1.5">Access Link</span>
                  <span className={`text-[9px] font-mono font-semibold ${isSpotlightDegraded ? 'text-rose-600' : 'text-emerald-700'}`}>
                    {currentSpotlightService.bandwidth || 'Managed'}
                  </span>
                </div>
                <div className={`flex-1 h-0.5 rounded-full ${isSpotlightDegraded ? 'bg-rose-400' : 'bg-emerald-400'}`} />
                <div className="flex flex-col items-center text-center min-w-[64px]">
                  <span className={`h-2.5 w-2.5 rounded-full ring-4 ${
                    isSpotlightDegraded ? 'bg-amber-500 ring-amber-100' : 'bg-emerald-500 ring-emerald-100'
                  }`} />
                  <span className="text-[10px] font-bold text-slate-800 mt-1.5">Demarc</span>
                  <span className="text-[9px] text-slate-500 font-mono truncate max-w-[72px]">
                    {(currentSpotlightService.demarcation || 'PE CPE').split(' ').slice(0, 2).join(' ')}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2 bg-slate-50/80 p-3 rounded-xl border border-slate-100 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 text-[11px] flex items-center gap-1.5 shrink-0">
                  <Server className="h-3 w-3 text-slate-400" /> Demarcation CPE
                </span>
                <span className="font-mono font-semibold text-slate-800 text-[11px] truncate">
                  {currentSpotlightService.demarcation || 'Managed Enterprise CPE'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 text-[11px] flex items-center gap-1.5 shrink-0">
                  <Cpu className="h-3 w-3 text-slate-400" /> Service Category
                </span>
                <span className="font-mono font-semibold text-slate-800 text-[11px] truncate">
                  {currentSpotlightService.category || 'Core WAN & Circuits'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 text-[11px] flex items-center gap-1.5 shrink-0">
                  <Radio className="h-3 w-3 text-slate-400" /> Site Location
                </span>
                <span className="font-mono font-semibold text-slate-800 text-[11px] truncate">
                  {currentSpotlightService.location}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 text-[11px] flex items-center gap-1.5 shrink-0">
                  <Activity className="h-3 w-3 text-slate-400" /> 30d Availability
                </span>
                <span className={`font-mono font-bold text-[11px] ${isSpotlightDegraded ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {currentSpotlightService.availability || (isSpotlightDegraded ? '92.1%' : '99.98%')}
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 text-xs flex items-center justify-between">
              <span className="text-slate-500 text-[11px]">Active Ticket:</span>
              {currentSpotlightService.activeCaseNumber ? (
                <button
                  type="button"
                  onClick={() => {
                    if (onSelectActiveCase) onSelectActiveCase(currentSpotlightService.activeCaseNumber!);
                    onNavigate('case-detail');
                  }}
                  className="font-mono font-bold text-teal-700 hover:text-teal-800 hover:underline inline-flex items-center gap-1 py-1 px-1.5 min-h-[24px] rounded cursor-pointer"
                >
                  <span>{currentSpotlightService.activeCaseNumber}</span>
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              ) : (
                <span className="font-semibold text-emerald-700 text-[11px]">Zero Incidents (Nominal)</span>
              )}
            </div>
          </div>

          {/* Column 2: Live Telemetry & Failover */}
          <div className="lg:col-span-4 p-5 space-y-4 bg-slate-50/30">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold tracking-wider uppercase text-slate-400">Live Telemetry &amp; Redundancy</div>
                <div className="text-xs font-bold text-slate-800 mt-0.5">Carrier Interface Telemetry</div>
              </div>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                isSpotlightDegraded ? 'bg-amber-100 text-amber-800 border border-amber-200' : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
              }`}>
                {isSpotlightDegraded ? 'Anomaly Detected' : 'All Metrics Nominal'}
              </span>
            </div>

            {/* 6h Packet Loss Sparkline + SLA Threshold */}
            <div className="p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 font-semibold">Packet Loss (6h Trend)</span>
                <span className={`font-mono font-bold ${isSpotlightDegraded ? 'text-rose-600' : 'text-emerald-700'}`}>
                  {currentSpotlightService.packetLoss || (isSpotlightDegraded ? '12.4%' : '0.0%')}
                  <span className="text-[10px] font-normal text-slate-400 ml-1">(Max 5.0%)</span>
                </span>
              </div>
              <svg viewBox="0 0 240 48" className="w-full h-12 overflow-visible" aria-hidden="true">
                <defs>
                  <linearGradient id="nocLossGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={isSpotlightDegraded ? '#f43f5e' : '#10b981'} stopOpacity="0.28" />
                    <stop offset="100%" stopColor={isSpotlightDegraded ? '#f43f5e' : '#10b981'} stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                {/* 5% SLA dashed limit */}
                <line x1="0" y1="30" x2="240" y2="30" stroke="#94a3b8" strokeWidth="1" strokeDasharray="3 3" />
                {isSpotlightDegraded ? (
                  <>
                    <path
                      d="M0,44 L35,43 L70,42 L105,40 L135,24 L165,16 L200,12 L240,14 L240,48 L0,48 Z"
                      fill="url(#nocLossGrad)"
                    />
                    <polyline
                      fill="none"
                      stroke="#e11d48"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points="0,44 35,43 70,42 105,40 135,24 165,16 200,12 240,14"
                    />
                    <circle cx="240" cy="14" r="3" fill="#e11d48" />
                  </>
                ) : (
                  <>
                    <path
                      d="M0,45 L40,44 L80,45 L120,44 L160,45 L200,44 L240,45 L240,48 L0,48 Z"
                      fill="url(#nocLossGrad)"
                    />
                    <polyline
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points="0,45 40,44 80,45 120,44 160,45 200,44 240,45"
                    />
                    <circle cx="240" cy="45" r="3" fill="#10b981" />
                  </>
                )}
              </svg>
              <div className="flex justify-between text-[9px] text-slate-400 font-mono">
                <span>-6h</span>
                <span className="text-slate-500 font-semibold">5% SLA Limit</span>
                <span>Now</span>
              </div>
            </div>

            {/* Latency & Redundancy stats */}
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-2.5 rounded-xl bg-white border border-slate-200/80 shadow-2xs">
                <div className="text-[10px] font-medium text-slate-500">Round-Trip Latency</div>
                <div className="mt-0.5 font-mono font-bold text-slate-900 text-sm">
                  {currentSpotlightService.latency ? currentSpotlightService.latency.replace(/Normal|Degraded|Elevated|\(|\)/g, '').trim() : (isSpotlightDegraded ? '48ms' : '14ms')}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {isSpotlightDegraded ? 'Elevated above baseline' : 'Within nominal range'}
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-white border border-slate-200/80 shadow-2xs">
                <div className="text-[10px] font-medium text-slate-500">Service State</div>
                <div className={`mt-0.5 font-mono font-bold text-sm ${isSpotlightDegraded ? 'text-amber-700' : 'text-emerald-700'}`}>
                  {currentSpotlightService.status}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {isSpotlightDegraded ? `Case ${currentSpotlightService.activeCaseNumber || 'Active'}` : 'Zero active faults'}
                </div>
              </div>
            </div>

            {/* Redundancy / Assurance state */}
            <div className="p-3 rounded-xl bg-white border border-slate-200/80 text-xs shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-500 uppercase">Assurance &amp; Triage Status</span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  isSpotlightDegraded ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                }`}>
                  {isSpotlightDegraded ? `${currentAlert?.priority || 'P2'} Active` : 'Nominal'}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-600 leading-snug">
                {isSpotlightDegraded
                  ? (currentAlert?.description || `Active assurance case ${currentSpotlightService.activeCaseNumber} under NOC investigation.`)
                  : 'Primary service is operating normally with no active P1/P2 incidents.'}
              </p>
            </div>
          </div>

          {/* Column 3: Engineering Dispatch Stream */}
          <div className="lg:col-span-4 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold tracking-wider uppercase text-slate-400">Engineering Dispatch Stream</div>
                <p className="text-[11px] text-slate-500 mt-0.5">Telemetry log for {currentSpotlightService.circuitId || currentSpotlightService.id}</p>
              </div>
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                isSpotlightDegraded
                  ? 'text-amber-800 bg-amber-50 border-amber-200'
                  : 'text-teal-700 bg-teal-50 border-teal-200/60'
              }`}>
                {isSpotlightDegraded ? 'Active Diagnostic' : 'Live Assurance'}
              </span>
            </div>

            <div className="relative pl-4 space-y-2.5 before:absolute before:left-1.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
              {dynamicUpdates.map((upd, idx) => (
                <div
                  key={idx}
                  onClick={() => {
                    if (currentSpotlightService.activeCaseNumber && onSelectActiveCase) {
                      onSelectActiveCase(currentSpotlightService.activeCaseNumber);
                      onNavigate('case-detail');
                    }
                  }}
                  className="relative cursor-pointer group"
                >
                  <span className={`absolute -left-4 top-1.5 h-2 w-2 rounded-full ring-2 ring-white ${
                    upd.categoryTone === 'green' ? 'bg-emerald-500' :
                    upd.categoryTone === 'blue' ? 'bg-blue-500' :
                    upd.categoryTone === 'red' ? 'bg-red-500 animate-pulse' :
                    'bg-amber-500'
                  }`} />
                  <div className="p-2.5 rounded-xl bg-slate-50 group-hover:bg-slate-100/90 transition border border-slate-100 group-hover:border-teal-200">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <b className="font-bold text-slate-900 group-hover:text-teal-700 transition text-[11px]">{upd.title}</b>
                      <Badge tone={upd.categoryTone as any}>{upd.category}</Badge>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600 leading-snug line-clamp-2">{upd.text}</p>
                    <span className="mt-1 block text-[10px] text-slate-500 font-mono">{upd.time}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* Clean Telemetry Status Footer (no buttons under FAB) */}
        <div className="bg-slate-50/90 border-t border-slate-100 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Activity className="h-3.5 w-3.5 text-teal-600" />
            <span>Assurance Feed: <b>Managed NOC &amp; Optical Telemetry</b> ({currentSpotlightService.circuitId || currentSpotlightService.id})</span>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600 pr-2">
            {isSpotlightDegraded ? (
              <>
                <Clock className="h-3.5 w-3.5 text-rose-600" />
                <span>Assigned Queue: <b className="text-slate-900">{currentAlert?.queue || 'Duty Lead NOC Desk'}</b> · Severity <b className="text-rose-700 font-mono">{currentAlert?.priority || 'P2'}</b></span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>Status: <b className="font-mono text-emerald-700">Operational</b> ({currentSpotlightService.availability || '99.98%'})</span>
              </>
            )}
          </div>
        </div>
      </Card>

      {/* Unified Telecom Estate & Infrastructure Portfolio */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left 2 Cols: Unified Infrastructure Portfolio with 4 Domain Tabs matching Services Hub */}
        <div className="lg:col-span-2">
          <Card className="p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <div>
                <h3 className="text-base font-bold text-slate-900">Infrastructure &amp; Services Portfolio</h3>
                <p className="text-xs text-slate-500 mt-0.5">Unified inventory across Core WAN, Fiber Broadband, Voice &amp; SIP Trunks, and Mobile Fleet · {totalServices} Live Assets</p>
              </div>
              <Button 
                variant="outline" 
                onClick={() => onNavigate('services')}
                className="text-xs py-1.5 px-3 border-slate-300 hover:border-teal-500 hover:text-teal-700 flex items-center gap-1.5 self-start sm:self-auto font-medium"
              >
                <span>View All Services ({totalServices})</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </div>

            {/* Domain Tabs (1:1 aligned with Services Hub) */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 pb-3 mb-4">
              <button
                onClick={() => setEstateTab('wan')}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  estateTab === 'wan'
                    ? 'bg-teal-50 text-teal-800 border border-teal-200'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Network className="h-3.5 w-3.5 text-teal-600" />
                <span>Core WAN ({wanCount}{impairedWanCount > 0 ? ` · ${impairedWanCount} Impaired` : ''})</span>
              </button>

              <button
                onClick={() => setEstateTab('fiber')}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  estateTab === 'fiber'
                    ? 'bg-blue-50 text-blue-800 border border-blue-200'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Wifi className="h-3.5 w-3.5 text-blue-600" />
                <span>Fiber Broadband ({fiberCount}{impairedFiberCount > 0 ? ` · ${impairedFiberCount} Impaired` : ''})</span>
              </button>

              <button
                onClick={() => setEstateTab('voice')}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  estateTab === 'voice'
                    ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Radio className="h-3.5 w-3.5 text-indigo-600" />
                <span>Voice &amp; SIP ({voiceCount}{impairedVoiceCount > 0 ? ` · ${impairedVoiceCount} Impaired` : ''})</span>
              </button>

              <button
                onClick={() => setEstateTab('mobile')}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  estateTab === 'mobile'
                    ? 'bg-purple-50 text-purple-800 border border-purple-200'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5 text-purple-600" />
                <span>Mobile Fleet ({mobileCount}{impairedMobileCount > 0 ? ` · ${impairedMobileCount} Impaired` : ''})</span>
              </button>
            </div>

            {/* Estate Tab 1: Core WAN Circuits */}
            {estateTab === 'wan' && (
              <div className="grid gap-3 sm:grid-cols-2">
                {displayWanServices.map((svc, idx) => {
                  const isDegraded = svc.status !== 'Operational' && svc.status !== 'Restored';
                  const isSpotlighted = currentSpotlightService?.id === svc.id || currentSpotlightService?.circuitId === svc.id;
                  return (
                    <div 
                      key={`${svc.id}-${idx}`}
                      onClick={() => setSpotlightServiceId(svc.id)}
                      className={`p-3.5 rounded-xl border transition cursor-pointer hover:shadow-xs ${
                        isSpotlighted
                          ? 'border-teal-500 ring-2 ring-teal-400/40 bg-teal-50/30 shadow-xs'
                          : isDegraded 
                          ? 'border-amber-200 bg-amber-50/40 hover:border-amber-300' 
                          : 'border-slate-200 bg-white hover:border-teal-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">{svc.category}</span>
                          {isSpotlighted && (
                            <span className="text-[9px] font-black uppercase text-teal-800 bg-teal-100 px-1.5 py-0.2 rounded-md">
                              Spotlight
                            </span>
                          )}
                        </div>
                        <Badge tone={isDegraded ? (svc.status === 'Critical' ? 'red' : 'amber') : 'green'}>{svc.status}</Badge>
                      </div>
                      <div className="mt-1.5 font-bold text-xs text-slate-900 line-clamp-1">{svc.name}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">{svc.bandwidth} · {svc.location?.split(',')[0]}</div>
                      <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">Availability</span>
                        <span className="font-bold text-slate-700 font-mono">{svc.availability}</span>
                      </div>
                      {svc.activeCaseNumber && (
                        <div className="mt-1.5 flex items-center justify-between text-[11px]">
                          <span className="text-amber-800 font-medium">Active Case</span>
                          <span className="font-mono font-bold text-amber-900">{svc.activeCaseNumber}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Estate Tab 2: Fiber Broadband */}
            {estateTab === 'fiber' && (
              <div className="grid gap-3 sm:grid-cols-2">
                {displayFiberServices.map((svc, idx) => {
                  const isDegraded = svc.status !== 'Operational' && svc.status !== 'Restored';
                  return (
                    <div 
                      key={`${svc.id}-${idx}`}
                      onClick={() => onNavigate('services')}
                      className={`p-3.5 rounded-xl border transition cursor-pointer shadow-xs ${
                        isDegraded ? 'border-amber-200 bg-amber-50/40 hover:border-amber-300' : 'border-slate-200 bg-white hover:border-blue-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-blue-700 uppercase">{svc.category}</span>
                        <Badge tone={isDegraded ? (svc.status === 'Critical' ? 'red' : 'amber') : 'green'}>{svc.status}</Badge>
                      </div>
                      <div className="mt-1.5 font-bold text-xs text-slate-900 line-clamp-1">{svc.name}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500 truncate">{svc.bandwidth} · {svc.location?.split(',')[0]}</div>
                      <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">Availability</span>
                        <span className="font-mono font-bold text-slate-700">{svc.availability}</span>
                      </div>
                      {svc.activeCaseNumber && (
                        <div className="mt-1.5 flex items-center justify-between text-[11px]">
                          <span className="text-amber-800 font-medium">Active Case</span>
                          <span className="font-mono font-bold text-amber-900">{svc.activeCaseNumber}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Estate Tab 3: Voice & SIP Trunks */}
            {estateTab === 'voice' && (
              <div className="grid gap-3 sm:grid-cols-2">
                {displayVoiceServices.map((svc, idx) => {
                  const isDegraded = svc.status !== 'Operational' && svc.status !== 'Restored';
                  return (
                    <div 
                      key={`${svc.id}-${idx}`}
                      onClick={() => onNavigate('services')}
                      className={`p-3.5 rounded-xl border transition cursor-pointer shadow-xs ${
                        isDegraded ? 'border-amber-200 bg-amber-50/40 hover:border-amber-300' : 'border-slate-200 bg-white hover:border-indigo-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-indigo-700 uppercase">{svc.category}</span>
                        <Badge tone={isDegraded ? (svc.status === 'Critical' ? 'red' : 'amber') : 'green'}>{svc.status}</Badge>
                      </div>
                      <div className="mt-1.5 font-bold text-xs text-slate-900 line-clamp-1">{svc.name}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500 truncate">{svc.bandwidth} · {svc.location?.split(',')[0]}</div>
                      <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">Availability</span>
                        <span className="font-mono font-bold text-slate-700">{svc.availability}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Estate Tab 4: Mobile Fleet & SIMs */}
            {estateTab === 'mobile' && (
              <div className="grid gap-3 sm:grid-cols-2">
                {displayMobileServices.map((svc, idx) => {
                  const isDegraded = svc.status !== 'Operational' && svc.status !== 'Restored';
                  return (
                    <div 
                      key={`${svc.id}-${idx}`}
                      onClick={() => onNavigate('services')}
                      className={`p-3.5 rounded-xl border transition cursor-pointer shadow-xs ${
                        isDegraded ? 'border-amber-200 bg-amber-50/40 hover:border-amber-300' : 'border-slate-200 bg-white hover:border-purple-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-purple-700 uppercase">{svc.category}</span>
                        <Badge tone={isDegraded ? (svc.status === 'Critical' ? 'red' : 'amber') : 'green'}>{svc.status}</Badge>
                      </div>
                      <div className="mt-1.5 font-bold text-xs text-slate-900 line-clamp-1">{svc.name}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500 truncate">{svc.bandwidth} · {svc.location?.split(',')[0]}</div>
                      <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">Latency</span>
                        <span className="font-mono font-bold text-slate-700">{svc.latency}</span>
                      </div>
                      {svc.activeCaseNumber && (
                        <div className="mt-1.5 flex items-center justify-between text-[11px]">
                          <span className="text-amber-800 font-medium">Active Case</span>
                          <span className="font-mono font-bold text-amber-900">{svc.activeCaseNumber}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Right 1 Col: Context Intelligence & Priority Alerts Rail */}
        <div>
          <Card className="p-5 h-full flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-teal-600" />
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Context Intelligence</h4>
                </div>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  Live Stream
                </span>
              </div>

              <div className="space-y-2.5 text-xs">
                {/* Alert 1: Live Outage / Telemetry Consistency matched to spotlight or top outage */}
                {(() => {
                  const matchedOutage = outages.find(o =>
                    o.service_id === currentSpotlightService?.circuitId ||
                    o.service_id === currentSpotlightService?.id ||
                    o.case_number === currentSpotlightService?.activeCaseNumber
                  ) || topOutage;
                  const alertCase = matchedOutage?.case_number || currentAlert?.caseNumber || currentSpotlightService?.circuitId;
                  const alertPrio = matchedOutage?.priority || currentAlert?.priority;
                  const svcId = matchedOutage?.service_id || currentAlert?.circuitId || '';
                  const rawSvcName = matchedOutage?.service_name || currentAlert?.serviceName || '';
                  const showParenName = rawSvcName && rawSvcName !== svcId;
                  const siteText = matchedOutage?.site_name || currentAlert?.location || '';
                  const summaryText = matchedOutage
                    ? `${matchedOutage.root_cause}${matchedOutage.technician_status ? `. ${matchedOutage.technician_status}` : ''}.`
                    : `${currentAlert?.description || 'Active fault under NOC investigation.'}`;

                  return (
                    <div className={`p-3 rounded-xl border ${matchedOutage || currentAlert ? 'bg-amber-50/80 border-amber-200' : 'bg-emerald-50/60 border-emerald-200'}`}>
                      <div className="flex items-center justify-between">
                        <b className={`font-bold text-xs ${matchedOutage || currentAlert ? 'text-amber-950' : 'text-emerald-950'}`}>
                          {matchedOutage
                            ? `Incident Alert · ${alertCase}`
                            : currentAlert
                            ? `Active Fault · ${alertCase}`
                            : 'Telecom Outage Assurance'}
                        </b>
                        <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                          matchedOutage || currentAlert
                            ? 'text-amber-800 bg-amber-100/80'
                            : 'text-emerald-800 bg-emerald-100/80'
                        }`}>
                          {alertPrio ? `${alertPrio} Alert` : 'Nominal'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-700 mt-1.5 leading-relaxed">
                        {matchedOutage || currentAlert ? (
                          <>
                            Circuit <span className="font-mono font-semibold text-slate-800">{svcId}</span>
                            {showParenName ? ` (${rawSvcName})` : ''}
                            {siteText ? ` at ${siteText}` : ''}: {summaryText}
                          </>
                        ) : (
                          'All circuits telemetry within nominal thresholds. Continuous monitoring engaged.'
                        )}
                      </p>
                    </div>
                  );
                })()}

                {/* Alert 2: Live SLA & Network Compliance */}
                {(() => {
                  const rawCompliance = Number(slaData?.sla_compliance_pct);
                  const availabilityVal = Number(slaData?.overall_availability_pct) || (activeAlerts.length > 0 ? SLA_TARGET_CATALOG.experienceScoreBaseline : SLA_TARGET_CATALOG.fleetHealthBaselinePct);
                  const compliancePct = rawCompliance > 0 ? rawCompliance : availabilityVal;
                  const isHealthyCompliance = compliancePct >= 99;
                  return (
                    <div className="p-3 rounded-xl bg-blue-50/80 border border-blue-200">
                      <div className="flex items-center justify-between">
                        <b className="font-bold text-blue-950 text-xs">Carrier SLA Compliance &amp; Margins</b>
                        <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                          isHealthyCompliance ? 'text-emerald-800 bg-emerald-100/80' : 'text-amber-800 bg-amber-100/80'
                        }`}>
                          {compliancePct.toFixed(1)}% Within Target
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-700 mt-1.5 leading-relaxed">
                        Overall enterprise availability at <span className="font-mono font-semibold text-slate-800">{availabilityVal}%</span> ({slaData?.period || 'Current Cycle'}). P1 Average MTTR target: <span className="font-mono font-semibold text-slate-800">{slaData?.avg_resolution_hours_p1 || SLA_TARGET_CATALOG.mttrTargetsHours.P1}h</span>.
                      </p>
                    </div>
                  );
                })()}

                {/* Alert 3: Autonomous Failover & Routing */}
                {(() => {
                  const rawFailover = (topOutage?.failover_status || 'Dynamic multipath BGP & SD-WAN routing active across all enterprise edge points').trim();
                  const cleanFailover = rawFailover.endsWith('.') ? rawFailover : `${rawFailover}.`;
                  return (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="flex items-center justify-between">
                        <b className="font-bold text-slate-900 text-xs">Autonomous Service Protection</b>
                        <span className="text-[10px] text-teal-800 font-bold bg-teal-100/80 px-1.5 py-0.5 rounded">
                          Active
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1.5 leading-relaxed">
                        {cleanFailover} Assigned NOC: <span className="font-semibold text-slate-800">{topOutage?.assigned_to || 'Duty Lead NOC'}</span>.
                      </p>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px]">
              <span className="text-slate-400">Carrier Node Health:</span>
              <span className="font-bold text-emerald-600 flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span>Operational ({slaData?.overall_availability_pct ? `${slaData.overall_availability_pct}%` : `${SLA_TARGET_CATALOG.fleetHealthBaselinePct}%`})</span>
              </span>
            </div>
          </Card>
        </div>

      </div>
    </div>
  );
};
