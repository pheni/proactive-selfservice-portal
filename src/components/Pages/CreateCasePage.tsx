import React, { useMemo, useState } from 'react';
import { PageHeader, Card, Button } from '../UIPrimitives';
import { PortalData, PageType, CreateCasePayload } from '../../types/portalTypes';
import { serviceNowRestService } from '../../services/servicenowApi';
import {
  CheckCircle2,
  Network,
  Clock,
  ShieldCheck,
  Upload,
  ArrowLeft,
  Send,
  User,
  Mail,
  Phone,
  Search,
  Check,
  Activity,
  X,
  AlertCircle
} from 'lucide-react';

interface CreateCasePageProps {
  portalData: PortalData;
  preselectedServiceId?: string;
  onNavigate: (page: PageType) => void;
  onCaseCreated?: () => void;
}

export const CreateCasePage: React.FC<CreateCasePageProps> = ({
  portalData,
  preselectedServiceId,
  onNavigate,
  onCaseCreated
}) => {
  const initialService =
    portalData.servicesList.find(s => s.id === preselectedServiceId) || portalData.servicesList[0];

  const [selectedServiceId, setSelectedServiceId] = useState<string>(
    initialService?.id || 'GENERAL-ACCT'
  );
  const [subject, setSubject] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [priority, setPriority] = useState<CreateCasePayload['priority']>('P3 - Moderate');

  // Resolve authenticated contact dynamically from session storage / portalData
  const storedName =
    typeof window !== 'undefined'
      ? sessionStorage.getItem('sn_user_full_name') ||
        localStorage.getItem('sn_user_full_name') ||
        sessionStorage.getItem('sn_user_fullname') ||
        (sessionStorage.getItem('sn_first_name')
          ? `${sessionStorage.getItem('sn_first_name')} ${sessionStorage.getItem('sn_last_name') || ''}`.trim()
          : null)
      : null;
  const storedEmail =
    typeof window !== 'undefined'
      ? sessionStorage.getItem('sn_email') || localStorage.getItem('sn_email')
      : null;

  const [contactName, setContactName] = useState<string>(
    storedName || portalData.customer || ''
  );
  const [contactEmail, setContactEmail] = useState<string>(
    storedEmail || portalData.email || ''
  );
  const [contactPhone, setContactPhone] = useState<string>(
    portalData.phone || ''
  );
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);

  // Filtering & search states for Select Telecom Asset
  const [serviceFilterTab, setServiceFilterTab] = useState<
    'all' | 'degraded' | 'wan' | 'fiber' | 'voice' | 'mobile'
  >('all');
  const [serviceSearch, setServiceSearch] = useState<string>('');

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<{
    caseNumber: string;
    incidentReference: string;
    slaTarget: string;
  } | null>(null);

  const currentService =
    selectedServiceId === 'GENERAL-ACCT'
      ? null
      : portalData.servicesList.find(s => s.id === selectedServiceId) || null;

  // Domain counts
  const degradedServices = useMemo(
    () =>
      portalData.servicesList.filter(
        s =>
          s.status?.toLowerCase().includes('degraded') ||
          s.status?.toLowerCase().includes('critical') ||
          Boolean(s.activeCaseNumber)
      ),
    [portalData.servicesList]
  );
  const wanServices = useMemo(
    () => portalData.servicesList.filter(s => s.category === 'Core WAN & Circuits'),
    [portalData.servicesList]
  );
  const fiberServices = useMemo(
    () => portalData.servicesList.filter(s => s.category === 'Fiber Broadband'),
    [portalData.servicesList]
  );
  const voiceServices = useMemo(
    () => portalData.servicesList.filter(s => s.category === 'Voice & SIP Trunks'),
    [portalData.servicesList]
  );
  const mobileServices = useMemo(
    () => portalData.servicesList.filter(s => s.category === 'Mobile Fleet & SIMs'),
    [portalData.servicesList]
  );

  // Filtered list based on active tab & search
  const filteredServices = useMemo(() => {
    return portalData.servicesList.filter(svc => {
      if (
        serviceFilterTab === 'degraded' &&
        !(
          svc.status?.toLowerCase().includes('degraded') ||
          svc.status?.toLowerCase().includes('critical') ||
          svc.activeCaseNumber
        )
      ) {
        return false;
      }
      if (serviceFilterTab === 'wan' && svc.category !== 'Core WAN & Circuits') return false;
      if (serviceFilterTab === 'fiber' && svc.category !== 'Fiber Broadband') return false;
      if (serviceFilterTab === 'voice' && svc.category !== 'Voice & SIP Trunks') return false;
      if (serviceFilterTab === 'mobile' && svc.category !== 'Mobile Fleet & SIMs') return false;

      if (serviceSearch.trim()) {
        const q = serviceSearch.toLowerCase();
        const match =
          (svc.id || '').toLowerCase().includes(q) ||
          (svc.name || '').toLowerCase().includes(q) ||
          (svc.location || '').toLowerCase().includes(q) ||
          (svc.bandwidth || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [portalData.servicesList, serviceFilterTab, serviceSearch]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const newFiles = Array.from(e.target.files);
      setUploadedFiles(prev => [...prev, ...newFiles]);
    }
  };

  const handleRemoveFile = (index: number) => {
    setUploadedFiles(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return;

    setSubmitting(true);
    setSubmitError(null);

    try {
      const payload: CreateCasePayload = {
        serviceId: selectedServiceId,
        serviceName:
          selectedServiceId === 'GENERAL-ACCT'
            ? 'General Enterprise Account / Billing Support'
            : currentService?.name || 'Managed Service',
        soldProductSysId: currentService?.sysId,
        category: currentService?.category || 'General Account & Billing Support',
        priority,
        subject: subject.trim(),
        description: description.trim() || subject.trim(),
        contactName: contactName.trim(),
        contactEmail: contactEmail.trim(),
        contactPhone: contactPhone.trim()
      };

      const result = await serviceNowRestService.createSupportCase(payload);

      if (result.sysId && uploadedFiles.length > 0) {
        await Promise.all(
          uploadedFiles.map(file =>
            serviceNowRestService.uploadCaseAttachment(result.sysId!, file)
          )
        );
      }

      setSubmitting(false);
      window.dispatchEvent(new CustomEvent('b2c_cases_updated'));
      if (onCaseCreated) {
        onCaseCreated();
      }
      setCreatedResult({
        caseNumber: result.caseNumber,
        incidentReference: result.incidentReference,
        slaTarget: result.slaTarget
      });
    } catch (err) {
      console.error('Failed to create case:', err);
      setSubmitting(false);
      setSubmitError('Unable to submit your support case right now. Please try again.');
    }
  };

  if (createdResult) {
    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => onNavigate('cases')}
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-teal-600 transition cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Cases
        </button>

        <Card className="p-8 text-center max-w-2xl mx-auto border-2 border-emerald-500/30 shadow-xl bg-white rounded-3xl">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 mb-4">
            <CheckCircle2 className="h-10 w-10" />
          </div>

          <h2 className="text-2xl font-black text-slate-900">Support Case Created Successfully</h2>
          <p className="mt-2 text-sm text-slate-600">
            Your case has been logged and routed for automated triage in the Service Assurance Queue.
          </p>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-200 text-left">
            <div>
              <span className="block text-[10px] font-bold text-slate-500 uppercase">Case Number</span>
              <span className="font-mono text-base font-extrabold text-[#092E4C]">
                {createdResult.caseNumber}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-bold text-slate-500 uppercase">
                Incident Reference
              </span>
              <span className="font-mono text-base font-extrabold text-teal-600">
                {createdResult.incidentReference}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-bold text-slate-500 uppercase">
                Triage &amp; SLA
              </span>
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1 mt-1">
                <Clock className="h-3.5 w-3.5 text-teal-600" /> {createdResult.slaTarget}
              </span>
            </div>
          </div>

          <div className="mt-6 p-4 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800 text-left flex items-start gap-3">
            <ShieldCheck className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <b className="block text-blue-900">Real-time Notification Dispatched</b>
              <span>
                Confirmation details have been sent to <strong>{contactEmail}</strong>.
              </span>
            </div>
          </div>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button variant="teal" onClick={() => onNavigate('cases')} className="w-full sm:w-auto">
              View Active Cases
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setCreatedResult(null);
                setSubject('');
                setDescription('');
                setUploadedFiles([]);
              }}
              className="w-full sm:w-auto"
            >
              Create Another Case
            </Button>
            <Button
              variant="outline"
              onClick={() => onNavigate('dashboard')}
              className="w-full sm:w-auto"
            >
              Go to Dashboard
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => onNavigate('cases')}
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-teal-600 transition min-h-[28px] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Cases
        </button>
        <span className="text-xs font-semibold text-slate-500">
          Enterprise Service Assurance • Case Submission
        </span>
      </div>

      <PageHeader
        eyebrow="Telecom Service Assurance Portal"
        title="Create a Support Case"
        description="Submit a trouble ticket directly to our Service Assurance team. Category, severity, and SLA priority are automatically assigned based on your selected asset and issue details."
      />

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Asset Picker + Issue Details */}
        <div className="lg:col-span-8 space-y-6">
          {/* Card 1: Select Telecom Asset */}
          <Card className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <Network className="h-5 w-5 text-teal-600" />
                <h2 className="font-bold text-slate-900 text-base">Select Telecom Asset *</h2>
              </div>
              <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full">
                {portalData.servicesList.length} Active Services
              </span>
            </div>

            {/* Domain Filter Pills + Search */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setServiceFilterTab('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    serviceFilterTab === 'all'
                      ? 'bg-[#092E4C] text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  All ({portalData.servicesList.length})
                </button>

                {degradedServices.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setServiceFilterTab('degraded')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      serviceFilterTab === 'degraded'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                    }`}
                  >
                    Affected ({degradedServices.length})
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setServiceFilterTab('wan')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    serviceFilterTab === 'wan'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                  }`}
                >
                  Core WAN ({wanServices.length})
                </button>

                <button
                  type="button"
                  onClick={() => setServiceFilterTab('fiber')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    serviceFilterTab === 'fiber'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  }`}
                >
                  Fiber DIA ({fiberServices.length})
                </button>

                <button
                  type="button"
                  onClick={() => setServiceFilterTab('voice')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    serviceFilterTab === 'voice'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'bg-purple-50 text-purple-700 hover:bg-purple-100'
                  }`}
                >
                  Voice &amp; SIP ({voiceServices.length})
                </button>

                <button
                  type="button"
                  onClick={() => setServiceFilterTab('mobile')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    serviceFilterTab === 'mobile'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                  }`}
                >
                  Mobile Fleet ({mobileServices.length})
                </button>
              </div>

              <div className="relative w-full sm:w-64 shrink-0">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={serviceSearch}
                  onChange={e => setServiceSearch(e.target.value)}
                  placeholder="Search ID, name, or site..."
                  aria-label="Search telecom assets"
                  className="w-full rounded-xl border border-slate-300 bg-white pl-8 pr-8 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-hidden focus:ring-2 focus:ring-teal-500/20"
                />
                {serviceSearch && (
                  <button
                    type="button"
                    onClick={() => setServiceSearch('')}
                    aria-label="Clear asset search"
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Asset List — shows all matching assets without native select truncation */}
            <div
              role="radiogroup"
              aria-label="Select Telecom Asset"
              className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 bg-white"
            >
              {filteredServices.map(svc => {
                const isSelected = selectedServiceId === svc.id;
                const isImpacted =
                  svc.status.toLowerCase().includes('degraded') ||
                  svc.status.toLowerCase().includes('critical');
                return (
                  <button
                    key={svc.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setSelectedServiceId(svc.id)}
                    className={`w-full px-3.5 py-2.5 text-left transition flex items-center justify-between gap-3 cursor-pointer ${
                      isSelected ? 'bg-teal-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          isSelected
                            ? 'border-teal-600 bg-teal-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isSelected && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {svc.name}
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                            {svc.id}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 truncate mt-0.5">
                          {svc.location}
                          {svc.bandwidth ? ` • ${svc.bandwidth}` : ''}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        isImpacted
                          ? 'bg-amber-100 text-amber-800 border-amber-300'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {svc.status}
                    </span>
                  </button>
                );
              })}

              {/* General Enterprise Account / Billing fallback option */}
              <button
                type="button"
                role="radio"
                aria-checked={selectedServiceId === 'GENERAL-ACCT'}
                onClick={() => setSelectedServiceId('GENERAL-ACCT')}
                className={`w-full px-3.5 py-2.5 text-left transition flex items-center justify-between gap-3 cursor-pointer ${
                  selectedServiceId === 'GENERAL-ACCT' ? 'bg-teal-50/80' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      selectedServiceId === 'GENERAL-ACCT'
                        ? 'border-teal-600 bg-teal-600 text-white'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {selectedServiceId === 'GENERAL-ACCT' && (
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900">
                      General Enterprise Account / Billing Support
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Account-level inquiries, invoices, or non-circuit requests
                    </div>
                  </div>
                </div>
                <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                  Account
                </span>
              </button>

              {filteredServices.length === 0 && (
                <div className="px-4 py-4 text-center text-xs text-slate-500">
                  No matching telecom assets found for "{serviceSearch}". You can still select
                  General Enterprise Account above.
                </div>
              )}
            </div>
          </Card>

          {/* Card 2: Issue Details */}
          <Card className="p-6 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <Activity className="h-5 w-5 text-teal-600" />
              <h2 className="font-bold text-slate-900 text-base">Issue Details</h2>
            </div>

            <div>
              <label
                htmlFor="case-subject"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Case Summary / Symptom *
              </label>
              <input
                id="case-subject"
                type="text"
                required
                value={subject}
                onChange={e => setSubject(e.target.value)}
                placeholder="e.g. Intermittent packet loss on Bangalore SD-WAN edge trunk"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-hidden focus:ring-2 focus:ring-teal-500/20 shadow-xs"
              />
            </div>

            <div>
              <label
                htmlFor="case-priority"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Severity / Business Impact *
              </label>
              <select
                id="case-priority"
                value={priority}
                onChange={e => setPriority(e.target.value as CreateCasePayload['priority'])}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-teal-500 focus:outline-hidden focus:ring-2 focus:ring-teal-500/20 shadow-xs cursor-pointer"
              >
                <option value="P1 - Critical">P1 - Critical (Total site/circuit outage — 15 min SLA)</option>
                <option value="P2 - High">P2 - High (Severe degradation / redundancy lost — 30 min SLA)</option>
                <option value="P3 - Moderate">P3 - Moderate (Standard technical incident — 2 hr SLA)</option>
                <option value="P4 - Minor">P4 - Minor (Information request / MACD change — 4 hr SLA)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="case-description"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Description
              </label>
              <textarea
                id="case-description"
                rows={4}
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Describe what happened, when it started, and any business impact or error messages..."
                className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-hidden focus:ring-2 focus:ring-teal-500/20 shadow-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Attach Logs or Screenshots (Optional)
              </label>
              <div className="border-2 border-dashed border-slate-200 rounded-2xl p-4 text-center bg-slate-50/50 hover:bg-slate-50 transition">
                <Upload className="mx-auto h-6 w-6 text-slate-400 mb-1" />
                <label
                  htmlFor="file-upload"
                  className="cursor-pointer text-xs font-bold text-teal-600 hover:text-teal-700"
                >
                  Click to upload files
                  <input
                    id="file-upload"
                    type="file"
                    multiple
                    onChange={handleFileUpload}
                    className="sr-only"
                  />
                </label>
                <span className="text-[11px] text-slate-500 block mt-0.5">
                  Supports PNG, JPG, PDF, TXT, LOG up to 25MB
                </span>

                {uploadedFiles.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2 justify-center">
                    {uploadedFiles.map((file, idx) => (
                      <span
                        key={`${file.name}-${idx}`}
                        className="inline-flex items-center gap-1.5 bg-teal-100 text-teal-800 text-[11px] font-bold px-2.5 py-1 rounded-md"
                      >
                        {file.name}
                        <button
                          type="button"
                          onClick={() => handleRemoveFile(idx)}
                          aria-label={`Remove ${file.name}`}
                          className="hover:text-teal-950 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>

        {/* Right Column: Contact Information + Submission Card */}
        <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-6">
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <User className="h-5 w-5 text-[#092E4C]" />
                <h2 className="font-bold text-slate-900 text-base">Contact Information</h2>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="contact-name"
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Contact Name
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    id="contact-name"
                    type="text"
                    value={contactName}
                    onChange={e => setContactName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-xs font-semibold text-slate-900 bg-slate-50/50 focus:border-teal-500 focus:bg-white focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="contact-email"
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    id="contact-email"
                    type="email"
                    value={contactEmail}
                    onChange={e => setContactEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-xs font-semibold text-slate-900 bg-slate-50/50 focus:border-teal-500 focus:bg-white focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="contact-phone"
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    id="contact-phone"
                    type="text"
                    value={contactPhone}
                    onChange={e => setContactPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-xs font-semibold text-slate-900 bg-slate-50/50 focus:border-teal-500 focus:bg-white focus:outline-hidden"
                  />
                </div>
              </div>
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-teal-700">
                NOC Assurance Dispatch
              </div>
              <div className="text-xs text-slate-600 mt-1">
                Account: <strong className="text-slate-900">{portalData.account || 'Tata B2B Enterprise Services'}</strong>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Selected Asset
              </div>
              <div className="text-xs font-bold text-slate-900">
                {currentService ? currentService.name : 'General Enterprise Account / Billing Support'}
              </div>
              {currentService && (
                <div className="text-[11px] text-slate-600">
                  <span className="font-mono font-semibold">{currentService.id}</span> •{' '}
                  {currentService.location}
                </div>
              )}
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Selected severity, asset category, and contractual SLA policy are applied automatically upon submission.
            </p>

            {submitError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="flex flex-col gap-2.5 pt-1">
              <Button
                type="submit"
                variant="teal"
                disabled={submitting || !subject.trim()}
                className="w-full flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Logging Case...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Submit Support Case
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => onNavigate('cases')}
                className="w-full cursor-pointer"
              >
                Cancel
              </Button>
            </div>
          </Card>
        </div>
      </form>
    </div>
  );
};
