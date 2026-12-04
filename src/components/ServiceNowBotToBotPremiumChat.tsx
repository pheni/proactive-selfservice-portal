import React, { useState, useEffect, useRef } from 'react';
import {
  Bot,
  Sparkles,
  Send,
  X,
  RotateCcw,
  Download,
  Headphones,
  ThumbsUp,
  ThumbsDown,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Star,
  ExternalLink,
  Network,
  FileText,
  Package,
  ShieldCheck,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Smartphone,
  Clock,
  Filter,
  Check,
  Copy,
  ArrowDown
} from 'lucide-react';
import { SERVICENOW_CONFIG, getServiceNowFullUrl } from '../config/servicenow.config';
import { serviceNowAuthService } from '../services/servicenowAuth';
import { serviceNowRestService } from '../services/servicenowApi';
import { PageType } from '../types/portalTypes';

export interface BotPickerOption {
  label: string;
  value: string;
  description?: string;
}

export interface CandidateAsset {
  id?: string;
  sys_id?: string;
  number: string;
  name: string;
  category?: string;
  phone?: string;
  device?: string;
  location?: string;
  assignedUser?: string;
  carrier?: string;
}

export interface SelectedCaseContext {
  number: string;
  short_description?: string;
  status?: string;
  priority?: string;
}

export interface BotControl {
  uiType:
    | 'OutputText'
    | 'OutputHtml'
    | 'OutputCard'
    | 'Picker'
    | 'GroupedParts'
    | 'OutputLink'
    | 'Image'
    | 'Table';
  text?: string;
  html?: string;
  title?: string;
  subtitle?: string;
  fields?: Array<{ label?: string; value?: string }>;
  label?: string;
  url?: string;
  altText?: string;
  itemType?: string;
  multiSelect?: boolean;
  options?: BotPickerOption[];
  header?: string;
  values?: any[];
  headers?: string[];
  rows?: string[][];
}

interface BotChatMessage {
  id: string;
  sender: 'user' | 'bot';
  text?: string;
  control?: BotControl;
  timestamp: string;
  feedbackGiven?: 'up' | 'down';
  isError?: boolean;
  retryPayload?: { text: string; value?: string };
  selectedOptionValue?: string;
  sourceBadge?: string;
  suggestedPrompts?: string[];
  candidateAssets?: CandidateAsset[];
  selectedAsset?: string;
  focusedCaseNumber?: string;
  caseActions?: string[];
  records?: any[];
  lastAction?: string;
  hasOpenCase?: boolean;
  deflectionOffered?: boolean;
  deflectionResolved?: boolean;
  deflectionCaseCreated?: string;
  handoffTriggered?: boolean;
  handoffDetails?: {
    specialist_name?: string;
    specialist_role?: string;
    queue_name?: string;
    queue_position?: number;
    estimated_wait?: string;
    summary?: string;
  };
}

interface PersistedBotSession {
  clientSessionId?: string;
  nowSessionId?: string;
  interactionNumber?: string;
  interactionSysId?: string;
  sessionEnded?: boolean;
  agentChat?: boolean;
  csatRating?: number;
  csatSubmitted?: boolean;
  messages?: BotChatMessage[];
}

interface ServiceNowBotToBotPremiumChatProps {
  customerName?: string;
  customerEmail?: string;
  userName?: string;
  accountName?: string;
  degradedCount?: number;
  openCasesCount?: number;
  activePage?: PageType;
  selectedCase?: SelectedCaseContext;
  onNavigateToPage?: (page: PageType, param?: string) => void;
  onOpenCaseInSupportCenter?: (caseNumber: string) => void;
  onCaseMutated?: () => void;
}

const getBotStorageKey = (): string => {
  if (typeof window === 'undefined') return 'b2b_va_bot_session_anon';
  const u = (sessionStorage.getItem('sn_username') || localStorage.getItem('sn_username') || 'anon').toLowerCase();
  return `b2b_va_bot_session_${u}`;
};

const loadBotSession = (): PersistedBotSession | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(getBotStorageKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedBotSession;
    // Session Lifecycle Hygiene: never lock user on "Conversation ended" after reload/login
    if (parsed?.sessionEnded) {
      sessionStorage.removeItem(getBotStorageKey());
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

const isSafeHttpUrl = (raw?: string): boolean => Boolean(raw && /^https?:\/\/[^\s"'<>]+$/i.test(raw.trim()));

const sanitizeHtml = (rawHtml: string): string => {
  return rawHtml
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:[^\s"'>]+/gi, '#');
};

const renderInlineTokens = (line: string, isUser: boolean) => {
  const tokens = line.split(/(\*\*.*?\*\*|`[^`]+`|https?:\/\/[^\s)]+)/g);
  return tokens.map((part, pIdx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={pIdx} className={`font-semibold ${isUser ? 'text-white' : 'text-[#032D42]'}`}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={pIdx}
          className={`font-mono text-[11px] px-1.5 py-0.5 rounded ${
            isUser ? 'bg-white/15 text-white' : 'bg-slate-100 text-[#032D42] border border-slate-200'
          }`}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (isSafeHttpUrl(part)) {
      return (
        <a
          key={pIdx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className={`underline font-medium break-all ${isUser ? 'text-teal-200 hover:text-white' : 'text-teal-700 hover:text-teal-900'}`}
        >
          {part}
        </a>
      );
    }
    return part;
  });
};

const renderInlineMarkdown = (text: string, isUser: boolean) => {
  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();

    // Markdown table (| col | col | + | --- | --- |)
    if (!isUser && trimmed.startsWith('|') && trimmed.endsWith('|') && i + 1 < lines.length && /^\|\s*[-:|\s]+\|$/.test(lines[i + 1].trim())) {
      const parseCells = (rowStr: string) =>
        rowStr.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
      const headers = parseCells(trimmed);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
        bodyRows.push(parseCells(lines[i]));
        i++;
      }
      elements.push(
        <div key={`tbl-${i}`} className="my-2 overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-[11px] border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className="px-2 py-1.5 whitespace-nowrap">
                    {renderInlineTokens(h, false)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bodyRows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50/70">
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-2 py-1.5 text-slate-700 align-top">
                      {renderInlineTokens(row[cIdx] || '', false)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings (#, ##, ###)
    const headingMatch = !isUser ? trimmed.match(/^(#{1,3})\s+(.+)$/) : null;
    if (headingMatch) {
      elements.push(
        <div key={`hd-${i}`} className="mt-1.5 mb-1 font-bold text-[12.5px] text-[#032D42]">
          {renderInlineTokens(headingMatch[2], false)}
        </div>
      );
      i++;
      continue;
    }

    // Bullet lists (- or •)
    if (!isUser && /^[-•]\s+/.test(trimmed)) {
      elements.push(
        <div key={`ul-${i}`} className="flex items-start gap-1.5 my-0.5">
          <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-teal-600 shrink-0" />
          <span className="flex-1 min-w-0">{renderInlineTokens(trimmed.replace(/^[-•]\s+/, ''), false)}</span>
        </div>
      );
      i++;
      continue;
    }

    // Numbered lists (1. ...)
    const orderedMatch = !isUser ? trimmed.match(/^(\d+\.)\s+(.+)$/) : null;
    if (orderedMatch) {
      elements.push(
        <div key={`ol-${i}`} className="flex items-start gap-1.5 my-0.5">
          <span className="font-mono text-[11px] font-bold text-[#032D42] shrink-0 mt-0.5">{orderedMatch[1]}</span>
          <span className="flex-1 min-w-0">{renderInlineTokens(orderedMatch[2], false)}</span>
        </div>
      );
      i++;
      continue;
    }

    if (trimmed === '') {
      elements.push(<div key={`sp-${i}`} className="h-1.5" />);
      i++;
      continue;
    }

    elements.push(
      <div key={`p-${i}`} className="leading-relaxed">
        {renderInlineTokens(lines[i], isUser)}
      </div>
    );
    i++;
  }

  return elements;
};

const isHex32 = (v?: string) => /^[a-f0-9]{32}$/i.test(String(v || '').trim());

const getBadgeToneClass = (statusText: string, fullStatus?: string) => {
  const combined = `${statusText} ${fullStatus || ''}`.toLowerCase();
  if (/\b1\b|p1|critical|degraded|outage|down/i.test(combined)) {
    return 'bg-rose-100 text-rose-800 border border-rose-200';
  }
  if (/\b2\b|p2|high|warning|elevated/i.test(combined)) {
    return 'bg-amber-100 text-amber-800 border border-amber-200';
  }
  if (/\b3\b|p3|moderate|in progress|investigating|new/i.test(combined)) {
    return 'bg-sky-100 text-sky-800 border border-sky-200';
  }
  if (/operational|active|resolved|closed|installed/i.test(combined)) {
    return 'bg-emerald-100 text-emerald-800 border border-emerald-200';
  }
  return 'bg-slate-100 text-slate-700 border border-slate-200';
};

function isOrderRecPage(isOrderList: boolean): PageType {
  return isOrderList ? 'orders' : 'services';
}

const getPageContextConfig = (
  page: string,
  selCase?: SelectedCaseContext,
  acct = 'Tata B2B Enterprise Services',
  first = 'Goutam'
): {
  bannerText: string;
  statusBadge?: string;
  greetingText: string;
  chips: string[];
  quickCards: Array<{
    title: string;
    subtitle: string;
    prompt: string;
    icon: React.ComponentType<{ className?: string }>;
    iconBg: string;
  }>;
} => {
  if (page === 'case-detail' && selCase?.number) {
    const cleanTitle = String(selCase.short_description || '')
      .replace(/^[a-f0-9]{32}:\s*/i, '')
      .replace(/[:\-\s]*\bundefined\b/gi, '')
      .trim();
    const caseNum = selCase.number;
    return {
      bannerText: cleanTitle ? `Ticket ${caseNum} · ${cleanTitle}` : `Ticket ${caseNum}`,
      statusBadge: selCase.status || undefined,
      greetingText: `Hi ${first}, I've loaded case **${caseNum}**. Would you like to check the latest NOC update, add a comment, or update its status?`,
      chips: [
        `View ${caseNum} details`,
        `Add an update to ${caseNum}`,
        'Check latest NOC update',
        `Mark ${caseNum} resolved`
      ],
      quickCards: [
        {
          title: 'Case Summary',
          subtitle: 'Status, priority & details',
          prompt: `View ${caseNum} details`,
          icon: FileText,
          iconBg: 'bg-indigo-50 text-indigo-600'
        },
        {
          title: 'Add Update',
          subtitle: 'Post a comment to NOC',
          prompt: `Add an update to ${caseNum}`,
          icon: Send,
          iconBg: 'bg-sky-50 text-sky-600'
        },
        {
          title: 'NOC Status',
          subtitle: 'Latest engineer notes',
          prompt: `Check latest NOC update for ${caseNum}`,
          icon: ShieldCheck,
          iconBg: 'bg-teal-50 text-teal-600'
        },
        {
          title: 'Resolve Case',
          subtitle: `Mark ${caseNum} resolved`,
          prompt: `Mark ${caseNum} resolved`,
          icon: CheckCircle2,
          iconBg: 'bg-emerald-50 text-emerald-600'
        }
      ]
    };
  }

  if (page === 'services' || page === 'service-detail') {
    return {
      bannerText: `Subscriptions & Service Health · ${acct}`,
      greetingText: `Hi ${first}, I see your 10 active subscriptions across WAN, Fiber, Voice, and Mobile. Which service would you like to check or troubleshoot?`,
      chips: [
        'Troubleshoot a service',
        'Check my subscriptions',
        'Report a connection issue',
        'Show my open cases'
      ],
      quickCards: [
        {
          title: 'Troubleshoot',
          subtitle: 'Fix a circuit or SIM issue',
          prompt: 'I need help troubleshooting a service issue',
          icon: ShieldCheck,
          iconBg: 'bg-emerald-50 text-emerald-600'
        },
        {
          title: 'All Services',
          subtitle: 'Inspect 10 active subscriptions',
          prompt: 'Check my subscriptions',
          icon: Network,
          iconBg: 'bg-sky-50 text-sky-600'
        },
        {
          title: 'Service Health',
          subtitle: 'Check SLA & degraded lines',
          prompt: 'Check service health and degraded circuits',
          icon: CheckCircle2,
          iconBg: 'bg-teal-50 text-teal-600'
        },
        {
          title: 'Report Issue',
          subtitle: 'Open a new service ticket',
          prompt: 'I want to report a connection issue',
          icon: AlertCircle,
          iconBg: 'bg-rose-50 text-rose-600'
        }
      ]
    };
  }

  if (page === 'orders') {
    return {
      bannerText: `Orders & Provisioning · ${acct}`,
      greetingText: `Hi ${first}, I can track delivery milestones, hardware dispatch, and provisioning progress for your active orders.`,
      chips: [
        'Track my orders',
        'Check in-progress orders',
        'Check delivery milestones',
        'Speak to a live agent'
      ],
      quickCards: [
        {
          title: 'All Orders',
          subtitle: 'View status of all 10 orders',
          prompt: 'Track my orders',
          icon: Package,
          iconBg: 'bg-amber-50 text-amber-600'
        },
        {
          title: 'In Progress',
          subtitle: 'Check active rollouts',
          prompt: 'Show orders currently in progress',
          icon: Clock,
          iconBg: 'bg-sky-50 text-sky-600'
        },
        {
          title: 'Milestones',
          subtitle: 'Delivery & install stages',
          prompt: 'Check delivery milestones for my orders',
          icon: CheckCircle2,
          iconBg: 'bg-emerald-50 text-emerald-600'
        },
        {
          title: 'Order Help',
          subtitle: 'Ask about a delivery delay',
          prompt: 'I have a question about an order delay',
          icon: AlertCircle,
          iconBg: 'bg-indigo-50 text-indigo-600'
        }
      ]
    };
  }

  if (page === 'cases' || page === 'support' || page === 'create-case' || page === 'closed-case') {
    return {
      bannerText: 'Support Center · Active & Closed Cases',
      greetingText: `Hi ${first}, I can check live NOC updates on your open support cases, post a comment, or help report a new issue.`,
      chips: [
        'Show my open cases',
        'Add an update to a case',
        'Report a new issue',
        'Speak to a live agent'
      ],
      quickCards: [
        {
          title: 'Open Cases',
          subtitle: 'View active account tickets',
          prompt: 'Show my open cases',
          icon: FileText,
          iconBg: 'bg-indigo-50 text-indigo-600'
        },
        {
          title: 'Update Case',
          subtitle: 'Add comment or details',
          prompt: 'I want to add an update to an open case',
          icon: Send,
          iconBg: 'bg-sky-50 text-sky-600'
        },
        {
          title: 'Escalate Case',
          subtitle: 'Raise ticket priority',
          prompt: 'I need to escalate an open support case',
          icon: AlertCircle,
          iconBg: 'bg-amber-50 text-amber-600'
        },
        {
          title: 'New Ticket',
          subtitle: 'Report a new service issue',
          prompt: 'I want to report a new issue',
          icon: ShieldCheck,
          iconBg: 'bg-emerald-50 text-emerald-600'
        }
      ]
    };
  }

  if (page === 'billing') {
    return {
      bannerText: `Billing & Contracted Subscriptions · ${acct}`,
      greetingText: `Hi ${first}, I can help review your monthly statement, contracted subscription charges, or raise a billing inquiry.`,
      chips: [
        'Check my subscriptions',
        'Open a billing inquiry',
        'Track my orders',
        'Speak to a live agent'
      ],
      quickCards: [
        {
          title: 'Active Plans',
          subtitle: 'View 10 contracted services',
          prompt: 'Check my subscriptions',
          icon: Network,
          iconBg: 'bg-sky-50 text-sky-600'
        },
        {
          title: 'MRR Summary',
          subtitle: 'Review recurring charges',
          prompt: 'Show my contracted subscriptions and monthly charges',
          icon: FileText,
          iconBg: 'bg-indigo-50 text-indigo-600'
        },
        {
          title: 'Billing Query',
          subtitle: 'Raise an invoice question',
          prompt: 'I want to open a billing inquiry',
          icon: AlertCircle,
          iconBg: 'bg-amber-50 text-amber-600'
        },
        {
          title: 'Order Billing',
          subtitle: 'Check new order MRC',
          prompt: 'Track my orders',
          icon: Package,
          iconBg: 'bg-emerald-50 text-emerald-600'
        }
      ]
    };
  }

  if (page === 'account' || page === 'sites') {
    return {
      bannerText: `Account & Sites · ${acct}`,
      greetingText: `Hi ${first}, I can check active subscriptions, open incidents, or delivery orders across your enterprise sites.`,
      chips: [
        'Check my subscriptions',
        'Show my open cases',
        'Track my orders',
        'Speak to a live agent'
      ],
      quickCards: [
        {
          title: 'Site Services',
          subtitle: 'Subscriptions by location',
          prompt: 'Check my subscriptions',
          icon: Network,
          iconBg: 'bg-sky-50 text-sky-600'
        },
        {
          title: 'Site Incidents',
          subtitle: 'Open cases across sites',
          prompt: 'Show my open cases',
          icon: FileText,
          iconBg: 'bg-indigo-50 text-indigo-600'
        },
        {
          title: 'Site Orders',
          subtitle: 'Deliveries by site',
          prompt: 'Track my orders',
          icon: Package,
          iconBg: 'bg-amber-50 text-amber-600'
        },
        {
          title: 'Live Support',
          subtitle: 'Speak with account team',
          prompt: 'Speak to a live agent',
          icon: Headphones,
          iconBg: 'bg-emerald-50 text-emerald-600'
        }
      ]
    };
  }

  return {
    bannerText: `Account Overview · ${acct}`,
    greetingText: `Welcome back, **${first}**. How can I help with **${acct}** today—would you like to check open cases, subscriptions, or active orders?`,
    chips: [
      'Summary of open cases',
      'Check my subscriptions',
      'Track my orders',
      'Troubleshoot a service'
    ],
    quickCards: [
      {
        title: 'Open Cases',
        subtitle: 'View active support tickets',
        prompt: 'Show my open cases',
        icon: FileText,
        iconBg: 'bg-indigo-50 text-indigo-600'
      },
      {
        title: 'Troubleshoot',
        subtitle: 'Guided service health check',
        prompt: 'I need help troubleshooting a service issue',
        icon: ShieldCheck,
        iconBg: 'bg-emerald-50 text-emerald-600'
      },
      {
        title: 'Subscriptions',
        subtitle: 'View all 10 active services',
        prompt: 'Check my subscriptions',
        icon: Network,
        iconBg: 'bg-sky-50 text-sky-600'
      },
      {
        title: 'Track Orders',
        subtitle: 'Check provisioning & delivery',
        prompt: 'Track my orders',
        icon: Package,
        iconBg: 'bg-amber-50 text-amber-600'
      }
    ]
  };
};

const createClientSessionId = (): string =>
  `b2b-va-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;

export const ServiceNowBotToBotPremiumChat: React.FC<ServiceNowBotToBotPremiumChatProps> = ({
  customerName = '',
  customerEmail = '',
  userName = '',
  accountName = 'Tata B2B Enterprise Services',
  degradedCount = 0,
  openCasesCount = 0,
  activePage = 'overview',
  selectedCase,
  onNavigateToPage,
  onOpenCaseInSupportCenter,
  onCaseMutated
}) => {
  const firstName = (customerName || 'Goutam').split(' ')[0];
  const resolvedAccountName = accountName || 'Tata B2B Enterprise Services';
  const persistedRef = useRef<PersistedBotSession | null>(loadBotSession());

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const isOpenRef = useRef<boolean>(false);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  const [clientSessionId, setClientSessionId] = useState<string>(
    () => persistedRef.current?.clientSessionId || createClientSessionId()
  );
  const [nowSessionId, setNowSessionId] = useState<string>(() => persistedRef.current?.nowSessionId || '');
  const [interactionNumber, setInteractionNumber] = useState<string>(
    () => persistedRef.current?.interactionNumber || ''
  );
  const [interactionSysId, setInteractionSysId] = useState<string>(
    () => persistedRef.current?.interactionSysId || ''
  );
  const [agentChat, setAgentChat] = useState<boolean>(() => Boolean(persistedRef.current?.agentChat));
  const [sessionEnded, setSessionEnded] = useState<boolean>(false);
  const [csatRating, setCsatRating] = useState<number>(() => persistedRef.current?.csatRating || 0);
  const [csatHover, setCsatHover] = useState<number>(0);
  const [csatSubmitted, setCsatSubmitted] = useState<boolean>(() => Boolean(persistedRef.current?.csatSubmitted));

  const [visibleCountByMsg, setVisibleCountByMsg] = useState<Record<string, number>>({});
  const [recordFilterByMsg, setRecordFilterByMsg] = useState<Record<string, 'all' | 'p1'>>({});

  const buildWelcomeMessage = (name: string, greetingText?: string): BotChatMessage => {
    const pageCfg = getPageContextConfig(activePage, selectedCase, resolvedAccountName, name || firstName);
    return {
      id: 'b2b-welcome',
      sender: 'bot',
      text: greetingText || pageCfg.greetingText,
      suggestedPrompts: pageCfg.chips,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
  };

  const [messages, setMessages] = useState<BotChatMessage[]>(() => {
    const saved = persistedRef.current?.messages;
    return saved && saved.length > 0 ? saved : [];
  });

  const [input, setInput] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [activeQueryText, setActiveQueryText] = useState<string>('');
  const [loadingSeconds, setLoadingSeconds] = useState<number>(0);
  const [typingSequencing, setTypingSequencing] = useState<boolean>(false);
  const [multiSelections, setMultiSelections] = useState<Record<string, string[]>>({});
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [showJumpToLatest, setShowJumpToLatest] = useState<boolean>(false);
  const initialGreetingFetchedRef = useRef<boolean>(Boolean(persistedRef.current?.messages?.length));

  const storageKeyRef = useRef<string>(getBotStorageKey());
  const feedRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!loading) {
      setLoadingSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setLoadingSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [loading]);

  useEffect(() => {
    isOpenRef.current = isOpen;
    if (isOpen) {
      setUnreadCount(0);
    }
  }, [isOpen]);

  // Reset isolated session if signed-in user switches
  useEffect(() => {
    const nextKey = getBotStorageKey();
    if (nextKey !== storageKeyRef.current) {
      storageKeyRef.current = nextKey;
      const saved = loadBotSession();
      setClientSessionId(saved?.clientSessionId || createClientSessionId());
      setNowSessionId(saved?.nowSessionId || '');
      setInteractionNumber(saved?.interactionNumber || '');
      setInteractionSysId(saved?.interactionSysId || '');
      setAgentChat(Boolean(saved?.agentChat));
      setSessionEnded(false);
      setCsatRating(saved?.csatRating || 0);
      setCsatSubmitted(Boolean(saved?.csatSubmitted));
      const nextMsgs = saved?.messages && saved.messages.length > 0 ? saved.messages : [];
      initialGreetingFetchedRef.current = nextMsgs.length > 0;
      setMessages(nextMsgs);
    }
  }, [customerName, customerEmail, firstName]);

  // Persist isolated state to b2b_va_bot_session_<user>
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const payload: PersistedBotSession = {
        clientSessionId,
        nowSessionId,
        interactionNumber,
        interactionSysId,
        sessionEnded,
        agentChat,
        csatRating,
        csatSubmitted,
        messages: messages.slice(-40)
      };
      sessionStorage.setItem(getBotStorageKey(), JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
  }, [clientSessionId, nowSessionId, interactionNumber, interactionSysId, sessionEnded, agentChat, csatRating, csatSubmitted, messages]);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [messages, loading, typingSequencing, sessionEnded]);

  const getProxyEndpointAndIdentity = () => {
    const endpoint = getServiceNowFullUrl(SERVICENOW_CONFIG.scriptedBotToBotPath);
    const portalData = serviceNowRestService.getPortalData() as any;
    const userEmail =
      customerEmail ||
      (typeof window !== 'undefined' ? sessionStorage.getItem('sn_email') || localStorage.getItem('sn_email') : '') ||
      portalData.email ||
      '';
    const userName =
      (typeof window !== 'undefined' ? sessionStorage.getItem('sn_username') || localStorage.getItem('sn_username') : '') ||
      portalData.user_name ||
      '';
    const fullName =
      customerName ||
      (typeof window !== 'undefined' ? sessionStorage.getItem('sn_fullname') || localStorage.getItem('sn_fullname') : '') ||
      portalData.customer ||
      '';
    const contactId =
      (typeof window !== 'undefined' ? sessionStorage.getItem('sn_contact_id') || localStorage.getItem('sn_contact_id') : '') ||
      portalData.contact_id ||
      portalData.contactSysId ||
      '';
    return { endpoint, userEmail, userName, fullName, contactId };
  };

  const parseSafeJsonResponse = async (response: Response): Promise<Record<string, any>> => {
    const rawText = await response.text();
    const trimmedText = rawText.trim();
    if (!trimmedText) {
      return {
        success: false,
        status: response.status,
        error: `Virtual Agent proxy returned an empty response (HTTP ${response.status}).`
      };
    }
    if (/^(<!doctype|<html)/i.test(trimmedText)) {
      return {
        success: false,
        status: response.status,
        error: `Virtual Agent proxy returned HTTP ${response.status} (${response.statusText || 'Service Unavailable'}). Please retry.`
      };
    }
    try {
      const parsed = JSON.parse(trimmedText);
      const inner = parsed?.result && typeof parsed.result === 'object' ? parsed.result : parsed;
      if (!response.ok && inner && typeof inner === 'object' && inner.success === undefined) {
        return {
          ...inner,
          success: false,
          status: response.status,
          error: inner.error || inner.message || `Virtual Agent returned HTTP ${response.status}`
        };
      }
      return inner;
    } catch {
      return {
        success: false,
        status: response.status,
        error: `Invalid JSON response from Virtual Agent (HTTP ${response.status}).`
      };
    }
  };

  // Page-aware sync: when activePage or selectedCase changes and no user messages have been sent yet,
  // immediately refresh the welcome greeting and quick prompts to match the active page.
  useEffect(() => {
    setMessages((prev) => {
      const hasUserMessage = prev.some((m) => m.sender === 'user');
      if (hasUserMessage) return prev;
      if (prev.length === 0) return prev;
      return [buildWelcomeMessage(firstName)];
    });
  }, [activePage, selectedCase?.number, resolvedAccountName, firstName]);

  // Auto-send START_CONVERSATION when widget opens with an empty thread for instant ~10-30ms greeting
  const startInstantGreeting = async (targetClientSessionId: string) => {
    const pageCfg = getPageContextConfig(activePage, selectedCase, resolvedAccountName, firstName);
    setMessages([buildWelcomeMessage(firstName, pageCfg.greetingText)]);
    try {
      const { endpoint, userEmail, userName: uName, fullName, contactId } = getProxyEndpointAndIdentity();
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...serviceNowAuthService.getAuthHeaders()
        },
        body: JSON.stringify({
          action: 'START_CONVERSATION',
          message: '',
          client_session_id: targetClientSessionId,
          now_session_id: '',
          email: userEmail,
          user_email: userEmail,
          user_name: uName || userName,
          full_name: fullName,
          user_full_name: fullName,
          contact_id: contactId,
          active_page: activePage
        })
      });
      const res = await parseSafeJsonResponse(resp);
      if (res?.client_session_id) {
        const baseCid = String(res.client_session_id).replace(/:turn-\d+$/, '');
        setClientSessionId(baseCid);
      }
      if (res?.now_session_id !== undefined) {
        setNowSessionId(res.now_session_id || '');
      }
    } catch {
      // keep instant local page-aware greeting
    }
  };

  useEffect(() => {
    if (isOpen && !initialGreetingFetchedRef.current && messages.length === 0 && !loading) {
      initialGreetingFetchedRef.current = true;
      startInstantGreeting(clientSessionId);
    }
  }, [isOpen]);

  const appendBotResponseFromResult = (res: any, controls: BotControl[]) => {
    const nowTs = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const lastAction = String(res?.last_action || '');
    const isCaseMutation =
      lastAction === 'case_created' ||
      lastAction === 'comment_added' ||
      lastAction === 'priority_updated' ||
      lastAction === 'case_resolved';

    const actionCaseNum =
      res?.case_number ||
      res?.focused_case_number ||
      (Array.isArray(res?.records) && res.records[0]?.number) ||
      undefined;

    const isDeflectionResolved = Boolean(res?.deflection_resolved || res?.tool_executed === 'logDeflection');
    const createdCaseNum = res?.case_number || (res?.tool_executed === 'createCase' ? actionCaseNum : undefined);

    if (isDeflectionResolved) {
      setMessages((prev) =>
        prev.map((m) => (m.deflectionOffered ? { ...m, deflectionResolved: true } : m))
      );
    } else if (createdCaseNum) {
      setMessages((prev) =>
        prev.map((m) => (m.deflectionOffered ? { ...m, deflectionCaseCreated: createdCaseNum } : m))
      );
    }

    const effectiveControls: BotControl[] =
      controls && controls.length > 0
        ? controls
        : [{ uiType: 'OutputText', text: res?.answer || res?.message || 'Virtual Agent received your message. How else can I help you today?' }];

    const newMessages: BotChatMessage[] = effectiveControls.map((ctrl, idx) => {
      const isLast = idx === effectiveControls.length - 1;
      return {
        id: `b2b-bot-${Date.now()}-${idx}`,
        sender: 'bot',
        text: ctrl.uiType === 'OutputText' ? ctrl.text : undefined,
        control: ctrl,
        timestamp: nowTs(),
        ...(isLast
          ? {
              sourceBadge: res?.source_badge || res?.execution_engine || undefined,
              suggestedPrompts: Array.isArray(res?.suggested_prompts) ? res.suggested_prompts : undefined,
              candidateAssets: Array.isArray(res?.candidate_assets) ? res.candidate_assets : undefined,
              focusedCaseNumber: res?.focused_case_number || undefined,
              caseActions: Array.isArray(res?.case_actions) ? res.case_actions : undefined,
              records: Array.isArray(res?.records) ? res.records : undefined,
              lastAction: lastAction || undefined,
              hasOpenCase: typeof res?.has_open_case === 'boolean' ? res.has_open_case : undefined,
              deflectionOffered: Boolean(res?.deflection_offered),
              deflectionResolved: isDeflectionResolved,
              deflectionCaseCreated:
                actionCaseNum && (isCaseMutation || res?.last_action === 'case_viewed') ? actionCaseNum : undefined,
              handoffTriggered: Boolean(res?.handoff_triggered),
              handoffDetails: res?.handoff_details || undefined
            }
          : {})
      };
    });

    setMessages((prev) => [...prev, ...newMessages]);
    if (!isOpenRef.current) {
      setUnreadCount((c) => c + newMessages.length);
    }

    if (isCaseMutation || createdCaseNum) {
      window.dispatchEvent(new CustomEvent('b2c_cases_updated'));
      if (onCaseMutated) {
        try {
          onCaseMutated();
        } catch {
          // non-blocking
        }
      }
    }
  };

  const dispatchBotTurn = async (
    displayText: string,
    opts?: {
      action?: 'start_conversation' | 'send_message' | 'end_session' | 'switch_to_live_agent';
      value?: string;
      hideUserBubble?: boolean;
      overrideClientSessionId?: string;
      overrideNowSessionId?: string;
    }
  ) => {
    const trimmed = displayText.trim();
    const effectiveAction =
      opts?.action || (!nowSessionId && !opts?.overrideNowSessionId ? 'start_conversation' : 'send_message');

    if (!opts?.hideUserBubble && trimmed) {
      setMessages((prev) => [
        ...prev.map((m) => (m.suggestedPrompts || m.caseActions ? { ...m, suggestedPrompts: undefined, caseActions: undefined } : m)),
        {
          id: `b2b-user-${Date.now()}`,
          sender: 'user',
          text: trimmed,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    }

    setInput('');
    setActiveQueryText(trimmed);
    setLoading(true);

    try {
      const { endpoint, userEmail, userName: uName, fullName, contactId } = getProxyEndpointAndIdentity();
      const activeClientId = opts?.overrideClientSessionId || clientSessionId;
      const activeNowId = opts?.overrideNowSessionId !== undefined ? opts.overrideNowSessionId : nowSessionId;
      const finalAction = effectiveAction;

      const historyPayload = messages
        .filter((m) => m.id !== 'b2b-welcome' && !m.isError)
        .slice(-10)
        .map((m) => ({
          role: m.sender === 'user' ? 'user' : 'assistant',
          text: m.text || m.control?.text || m.control?.label || '',
          ...(m.focusedCaseNumber ? { focused_case_number: m.focusedCaseNumber } : {}),
          ...(m.lastAction ? { last_action: m.lastAction } : {})
        }));

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...serviceNowAuthService.getAuthHeaders()
        },
        body: JSON.stringify({
          action: finalAction,
          message: trimmed || 'Hi',
          ...(opts?.value ? { value: opts.value } : {}),
          client_session_id: activeClientId,
          now_session_id: activeNowId,
          interaction_id: interactionSysId,
          email: userEmail,
          user_email: userEmail,
          user_name: uName || userName,
          full_name: fullName,
          user_full_name: fullName,
          contact_id: contactId,
          active_page: activePage,
          ...(selectedCase?.number ? { selected_case: selectedCase } : {}),
          history: historyPayload
        })
      });

      let res = await parseSafeJsonResponse(response);

      // Poll fast (<100ms) action:"poll" every 2500ms (up to 90s max = 36 attempts) when async worker returns pending: true
      if (res.success && res.pending === true) {
        const pollDeadline = Date.now() + 90000;
        const pollClientId = res.client_session_id || activeClientId;
        const pollStartMs = res.request_start_ms;
        while (res.success && res.pending === true && Date.now() < pollDeadline) {
          await new Promise((r) => setTimeout(r, 2500));
          const isFinalPoll = Date.now() + 2600 >= pollDeadline;
          const pollResp = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              ...serviceNowAuthService.getAuthHeaders()
            },
            body: JSON.stringify({
              action: 'poll',
              client_session_id: pollClientId,
              request_start_ms: pollStartMs,
              final_poll: isFinalPoll,
              message: trimmed,
              email: userEmail,
              user_email: userEmail,
              user_name: userName,
              full_name: fullName,
              user_full_name: fullName,
              contact_id: contactId
            })
          });
          res = await parseSafeJsonResponse(pollResp);
        }
        if (res.success && res.pending === true) {
          res = {
            success: false,
            error: 'The AI Agent is still processing your request. Please retry in a few seconds.'
          };
        }
      }

      if (res.success) {
        if (res.client_session_id) {
          setClientSessionId(String(res.client_session_id).replace(/:turn-\d+$/, ''));
        }
        if (res.now_session_id !== undefined) {
          setNowSessionId(res.now_session_id || '');
        }
        if (res.interaction_number) setInteractionNumber(res.interaction_number);
        if (res.interaction_sys_id) setInteractionSysId(res.interaction_sys_id);
        if (typeof res.agent_chat === 'boolean') setAgentChat(res.agent_chat);

        const controls: BotControl[] = Array.isArray(res.controls) ? res.controls : [];
        appendBotResponseFromResult(res, controls);

        if (res.completed || effectiveAction === 'end_session') {
          setSessionEnded(true);
        }
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `b2b-err-${Date.now()}`,
            sender: 'bot',
            text: res.error || 'Unable to reach ServiceNow Virtual Agent Bot-to-Bot channel.',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            isError: true,
            retryPayload: { text: trimmed, value: opts?.value }
          }
        ]);
      }
    } catch (err) {
      console.error('[ServiceNowBotToBotPremiumChat] Request failed:', err);
      setMessages((prev) => [
        ...prev,
        {
          id: `b2b-err-${Date.now()}`,
          sender: 'bot',
          text: 'Network error communicating with ServiceNow Virtual Agent. Please verify the Bot-to-Bot proxy endpoint.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isError: true,
          retryPayload: { text: trimmed, value: opts?.value }
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleAssetSelect = (asset: CandidateAsset, msgId: string) => {
    const cleanId = !isHex32(asset.number) ? asset.number : asset.name;
    const cleanTitle = asset.name && asset.name !== cleanId ? asset.name : '';
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, selectedAsset: cleanId } : m))
    );
    const selectionPrompt = `I have an issue with ${cleanId}${cleanTitle ? ` (${asset.phone ? asset.phone + ' - ' : ''}${cleanTitle})` : ''}`;
    dispatchBotTurn(selectionPrompt);
  };

  const handleRecordClick = (rec: any) => {
    if (loading || sessionEnded) return;
    const num = rec.number || '';
    if (!num) return;
    if (rec.record_type === 'case' || /^CS\d+/i.test(num)) {
      dispatchBotTurn(`Show current status and details for case ${num}`);
    } else if (rec.record_type === 'order' || /^ORD/i.test(num)) {
      dispatchBotTurn(`Check delivery status for order ${num}`);
    } else {
      dispatchBotTurn(`Check health and diagnostics for ${num}`);
    }
  };

  const handleDeflectionResolved = (msgId: string, hasOpenCase?: boolean) => {
    const selectedSvc =
      [...messages].reverse().find((m) => m.selectedAsset)?.selectedAsset || 'this service';
    if (hasOpenCase === false) {
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, deflectionOffered: false } : m))
      );
      dispatchBotTurn(`Everything is working fine on ${selectedSvc}, no case needed`);
      return;
    }
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, deflectionResolved: true } : m))
    );
    dispatchBotTurn('Yes, the diagnostic steps resolved my issue! Please log this self-service resolution.');
  };

  const handleDeflectionOpenCase = () => {
    const selectedSvc =
      [...messages].reverse().find((m) => m.selectedAsset)?.selectedAsset || 'this service';
    dispatchBotTurn(`I still have an issue with ${selectedSvc} and want to open a support case`);
  };

  const handleRestart = () => {
    const freshClientId = createClientSessionId();
    setClientSessionId(freshClientId);
    setNowSessionId('');
    setInteractionNumber('');
    setInteractionSysId('');
    setAgentChat(false);
    setSessionEnded(false);
    setCsatRating(0);
    setCsatHover(0);
    setCsatSubmitted(false);
    setMultiSelections({});
    setMessages([]);
    initialGreetingFetchedRef.current = true;
    startInstantGreeting(freshClientId);
  };

  const handleEndSession = async () => {
    if (sessionEnded || loading) return;
    setSessionEnded(true);
    if (nowSessionId) {
      await dispatchBotTurn('End conversation', { action: 'end_session', hideUserBubble: true });
    }
  };

  const handleSubmitCsat = async (score: number) => {
    setCsatRating(score);
    setCsatSubmitted(true);
    try {
      const { endpoint, userEmail, userName } = getProxyEndpointAndIdentity();
      await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...serviceNowAuthService.getAuthHeaders()
        },
        body: JSON.stringify({
          action: 'submit_csat',
          csat_score: score,
          interaction_id: interactionSysId,
          client_session_id: clientSessionId,
          email: userEmail,
          user_name: userName
        })
      });
    } catch {
      // non-blocking
    }
  };

  const handleFeedback = async (msgId: string, type: 'up' | 'down') => {
    const target = messages.find((m) => m.id === msgId);
    setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, feedbackGiven: type } : m)));
    try {
      const { endpoint, userEmail, userName } = getProxyEndpointAndIdentity();
      await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...serviceNowAuthService.getAuthHeaders()
        },
        body: JSON.stringify({
          action: 'submit_feedback',
          feedback_type: type,
          message_excerpt: (target?.text || target?.control?.text || target?.control?.title || '').substring(0, 200),
          interaction_id: interactionSysId,
          client_session_id: clientSessionId,
          email: userEmail,
          user_name: userName
        })
      });
    } catch {
      // non-blocking
    }
  };

  const handleDownloadTranscript = () => {
    const header = [
      'ServiceNow Virtual Agent (Bot-to-Bot) — Transcript',
      `Session: ${interactionNumber || nowSessionId || clientSessionId}`,
      `Customer: ${customerName || 'Enterprise User'}`,
      `Exported: ${new Date().toLocaleString()}`,
      '------------------------------------------------------------',
      ''
    ];
    const body = messages.map((m) => {
      const who = m.sender === 'user' ? firstName || 'You' : 'Virtual Agent';
      const content = m.text || m.control?.text || m.control?.title || m.control?.label || `[${m.control?.uiType || 'Message'}]`;
      return `[${m.timestamp}] ${who}:\n${content}\n`;
    });
    const blob = new Blob([...header, ...body].join('\n').split(''), { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `va-bot-to-bot-transcript-${interactionNumber || 'session'}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSinglePickerSelect = (msgId: string, opt: BotPickerOption) => {
    if (loading || sessionEnded) return;
    setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, selectedOptionValue: opt.value } : m)));
    dispatchBotTurn(opt.label, { value: opt.value });
  };

  const toggleMultiOption = (msgId: string, val: string) => {
    setMultiSelections((prev) => {
      const current = prev[msgId] || [];
      const next = current.includes(val) ? current.filter((v) => v !== val) : [...current, val];
      return { ...prev, [msgId]: next };
    });
  };

  const submitMultiPicker = (msgId: string, options: BotPickerOption[]) => {
    const selectedVals = multiSelections[msgId] || [];
    if (selectedVals.length === 0 || loading || sessionEnded) return;
    const labels = options.filter((o) => selectedVals.includes(o.value)).map((o) => o.label);
    setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, selectedOptionValue: selectedVals.join(',') } : m)));
    dispatchBotTurn(labels.join(', '), { value: selectedVals.join(',') });
  };

  interface StructuredActionCard {
    kind: 'service' | 'case' | 'order';
    id: string;
    title: string;
    status?: string;
    prompt: string;
    value?: string;
  }

  const [expandedCardsByMsg, setExpandedCardsByMsg] = useState<Record<string, boolean>>({});

  const extractStructuredCards = (text?: string, pickerOpts?: BotPickerOption[]): StructuredActionCard[] => {
    const cards: StructuredActionCard[] = [];
    const seen = new Set<string>();

    if (Array.isArray(pickerOpts) && pickerOpts.length > 0) {
      for (const opt of pickerOpts) {
        const label = String(opt.label || opt.value || '').trim();
        if (!label) continue;
        const parts = label.split(/\s+—\s+|\s+-\s+/);
        const id = parts[0].trim();
        const title = parts.slice(1).join(' — ').trim() || label;
        const isCase = /^CS\d+/i.test(id);
        const isOrder = /^ORD[-_]/i.test(id);
        const kind: StructuredActionCard['kind'] = isCase ? 'case' : isOrder ? 'order' : 'service';
        const key = `${kind}:${id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        cards.push({
          kind,
          id,
          title,
          status: opt.description,
          prompt:
            kind === 'case'
              ? `Show details for case ${id}`
              : kind === 'order'
              ? `Track status of order ${id}`
              : `Troubleshoot ${id} (${title})`,
          value: opt.value
        });
      }
      return cards;
    }

    const raw = String(text || '');
    if (!raw) return cards;
    const lines = raw.split('\n');
    for (const line of lines) {
      const m = line.trim().match(/^[-•]\s+\*\*([A-Z0-9-]+)\*\*\s*(?:—|-)\s*(.+)$/);
      if (!m) continue;
      const id = m[1].trim();
      let rest = m[2].trim();
      let status: string | undefined;
      const statusParen = rest.match(/\(([^)]+)\)\s*$/);
      if (statusParen) {
        status = statusParen[1].trim();
        rest = rest.replace(/\(([^)]+)\)\s*$/, '').trim();
      } else {
        const leadBadge = rest.match(/^\*([^*]+)\*\s*(?:—|-)\s*(.+)$/);
        if (leadBadge) {
          status = leadBadge[1].trim();
          rest = leadBadge[2].trim();
        } else {
          const boldBadge = rest.match(/^\*\*([^*]+)\*\*\s*(?:—|-)\s*(.+)$/);
          if (boldBadge) {
            status = boldBadge[1].trim();
            rest = boldBadge[2].trim();
          }
        }
      }
      const cleanTitle = rest.replace(/\*\*/g, '').replace(/\*/g, '').trim() || id;
      const isCase = /^CS\d+/i.test(id);
      const isOrder = /^ORD[-_]/i.test(id);
      const kind: StructuredActionCard['kind'] = isCase ? 'case' : isOrder ? 'order' : 'service';
      const key = `${kind}:${id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      cards.push({
        kind,
        id,
        title: cleanTitle,
        status,
        prompt:
          kind === 'case'
            ? `Show details for case ${id}`
            : kind === 'order'
            ? `Track status of order ${id}`
            : `Troubleshoot ${id} (${cleanTitle})`
      });
    }
    return cards;
  };

  const renderInteractiveCards = (cards: StructuredActionCard[], msg: BotChatMessage) => {
    if (!cards || cards.length === 0) return null;
    const isExpanded = Boolean(expandedCardsByMsg[msg.id]);
    const visibleCards = isExpanded ? cards : cards.slice(0, 5);
    const remaining = cards.length - visibleCards.length;

    return (
      <div className="mt-2.5 pt-2.5 border-t border-slate-100 space-y-1.5">
        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
          Quick Select ({cards.length})
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {visibleCards.map((card) => {
            const isSelected = msg.selectedOptionValue === (card.value || card.id);
            const Icon = card.kind === 'case' ? FileText : card.kind === 'order' ? Package : Network;
            const statusLower = (card.status || '').toLowerCase();
            const statusTone =
              statusLower.includes('degrad') || statusLower.includes('breach') || statusLower.includes('p1')
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : statusLower.includes('resolved') || statusLower.includes('installed') || statusLower.includes('operational')
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-slate-100 text-slate-700 border-slate-200';

            return (
              <button
                key={`${card.kind}-${card.id}`}
                type="button"
                disabled={loading || sessionEnded}
                onClick={() => {
                  setMessages((prev) =>
                    prev.map((m) => (m.id === msg.id ? { ...m, selectedOptionValue: card.value || card.id } : m))
                  );
                  dispatchBotTurn(card.prompt, card.value ? { value: card.value } : undefined);
                }}
                className={`w-full p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2.5 cursor-pointer disabled:opacity-50 ${
                  isSelected
                    ? 'bg-teal-50 border-teal-500 ring-1 ring-teal-500'
                    : 'bg-white hover:bg-slate-50 border-slate-200 hover:border-teal-400 shadow-2xs group'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'bg-teal-600 text-white'
                        : 'bg-[#F0F4F8] text-[#032D42] group-hover:bg-teal-50 group-hover:text-teal-700'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono font-bold text-[11px] text-[#032D42]">{card.id}</span>
                      {card.status && (
                        <span className={`text-[9.5px] font-semibold px-1.5 py-0.5 rounded-full border leading-none ${statusTone}`}>
                          {card.status}
                        </span>
                      )}
                    </div>
                    <div className="text-[11.5px] font-medium text-slate-700 truncate">{card.title}</div>
                  </div>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-teal-600 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </button>
            );
          })}
        </div>
        {(remaining > 0 || isExpanded) && (
          <button
            type="button"
            onClick={() => setExpandedCardsByMsg((prev) => ({ ...prev, [msg.id]: !isExpanded }))}
            className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer pt-0.5"
          >
            {isExpanded ? 'Show fewer' : `Show ${remaining} more`}
          </button>
        )}
      </div>
    );
  };

  const renderBotControl = (msg: BotChatMessage) => {
    const ctrl = msg.control;
    if (!ctrl) {
      const cards = msg.id !== 'b2b-welcome' ? extractStructuredCards(msg.text) : [];
      return (
        <div>
          {renderInlineMarkdown(msg.text || '', false)}
          {renderInteractiveCards(cards, msg)}
        </div>
      );
    }

    switch (ctrl.uiType) {
      case 'OutputText': {
        const cards = msg.id !== 'b2b-welcome' ? extractStructuredCards(ctrl.text) : [];
        return (
          <div>
            {renderInlineMarkdown(ctrl.text || '', false)}
            {renderInteractiveCards(cards, msg)}
          </div>
        );
      }

      case 'OutputHtml':
        return (
          <div
            className="prose prose-xs max-w-none text-[12.5px] leading-relaxed text-slate-800"
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(ctrl.html || '') }}
          />
        );

      case 'OutputLink':
        return isSafeHttpUrl(ctrl.url) ? (
          <a
            href={ctrl.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-xs font-semibold transition"
          >
            <span>{ctrl.label || 'Open Link'}</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        ) : (
          <span>{ctrl.label || ctrl.url}</span>
        );

      case 'Image':
        return isSafeHttpUrl(ctrl.url) ? (
          <img
            src={ctrl.url}
            alt={ctrl.altText || 'Virtual Agent Image'}
            className="max-h-48 w-auto rounded-lg border border-slate-200 object-contain"
          />
        ) : null;

      case 'OutputCard':
        return (
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2">
            {ctrl.title && <div className="font-bold text-xs text-[#032D42]">{ctrl.title}</div>}
            {ctrl.subtitle && <div className="text-[11px] text-slate-600">{ctrl.subtitle}</div>}
            {ctrl.fields && ctrl.fields.length > 0 && (
              <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-slate-200/80">
                {ctrl.fields.map((f, fIdx) => (
                  <div key={fIdx} className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 truncate">
                      {f.label}
                    </div>
                    <div className="text-[11.5px] font-semibold text-slate-800 truncate">{f.value}</div>
                  </div>
                ))}
              </div>
            )}
            {isSafeHttpUrl(ctrl.url) && (
              <a
                href={ctrl.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:underline pt-1"
              >
                <span>Open Record</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        );

      case 'Picker': {
        const opts = ctrl.options || [];
        const isMulti = Boolean(ctrl.multiSelect);
        const alreadyChosen = Boolean(msg.selectedOptionValue);
        const chosenList = multiSelections[msg.id] || [];

        if (!isMulti && opts.length > 0) {
          const pickerCards = extractStructuredCards(undefined, opts);
          if (pickerCards.length > 0) {
            return (
              <div className="space-y-2">
                {ctrl.label && <div className="font-medium text-[12.5px] text-[#032D42]">{renderInlineMarkdown(ctrl.label, false)}</div>}
                {renderInteractiveCards(pickerCards, msg)}
              </div>
            );
          }
        }

        return (
          <div className="space-y-2">
            {ctrl.label && <div className="font-medium text-[12.5px] text-[#032D42]">{renderInlineMarkdown(ctrl.label, false)}</div>}
            <div className="flex flex-wrap gap-1.5">
              {opts.map((opt, oIdx) => {
                const isSelected = isMulti
                  ? chosenList.includes(opt.value)
                  : msg.selectedOptionValue === opt.value;

                return (
                  <button
                    key={`${opt.value}-${oIdx}`}
                    type="button"
                    disabled={loading || sessionEnded || alreadyChosen}
                    onClick={() =>
                      isMulti ? toggleMultiOption(msg.id, opt.value) : handleSinglePickerSelect(msg.id, opt)
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-left text-xs font-semibold transition cursor-pointer disabled:cursor-not-allowed ${
                      isSelected
                        ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                        : alreadyChosen
                        ? 'bg-slate-50 text-slate-400 border-slate-200'
                        : 'bg-white hover:bg-teal-50 text-[#032D42] border-slate-300 hover:border-teal-500'
                    }`}
                  >
                    {isMulti && (
                      <span
                        className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 ${
                          isSelected ? 'bg-white text-teal-700 border-white' : 'border-slate-400'
                        }`}
                      >
                        {isSelected && <Check className="w-2.5 h-2.5" />}
                      </span>
                    )}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
            {isMulti && !alreadyChosen && (
              <button
                type="button"
                disabled={chosenList.length === 0 || loading || sessionEnded}
                onClick={() => submitMultiPicker(msg.id, opts)}
                className="px-3 py-1.5 rounded-lg bg-[#032D42] hover:bg-[#0B4664] disabled:bg-slate-300 text-white text-[11px] font-semibold transition cursor-pointer"
              >
                Submit Selection ({chosenList.length})
              </button>
            )}
          </div>
        );
      }

      case 'GroupedParts':
        return (
          <div className="space-y-2">
            {ctrl.header && <div className="font-bold text-xs text-[#032D42]">{ctrl.header}</div>}
            <div className="flex gap-2 overflow-x-auto pb-1">
              {(ctrl.values || []).map((part: any, pIdx: number) => (
                <div
                  key={pIdx}
                  className="min-w-[210px] max-w-[240px] shrink-0 rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-1"
                >
                  <div className="font-bold text-xs text-[#032D42] truncate">
                    {part.label || part.title || part.header || `Item ${pIdx + 1}`}
                  </div>
                  {part.description && (
                    <div className="text-[11px] text-slate-600 line-clamp-2">{part.description}</div>
                  )}
                  {part.value && typeof part.value === 'string' && !isSafeHttpUrl(part.value) && (
                    <div className="text-[11px] font-mono text-teal-700 truncate">{part.value}</div>
                  )}
                  {isSafeHttpUrl(part.action || part.url) && (
                    <a
                      href={part.action || part.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:underline pt-0.5"
                    >
                      <span>View</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        );

      case 'Table':
        return (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-[11px] border-collapse">
              {ctrl.headers && ctrl.headers.length > 0 && (
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                    {ctrl.headers.map((h, hIdx) => (
                      <th key={hIdx} className="px-2.5 py-1.5 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody className="divide-y divide-slate-100">
                {(ctrl.rows || []).map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50/70">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-2.5 py-1.5 text-slate-700 align-top">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      default:
        return <div>{renderInlineMarkdown(ctrl.text || '', false)}</div>;
    }
  };

  return (
    <>
      {/* Bottom-Left Floating Launcher */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="fixed bottom-5 left-5 z-40 flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#0F766E] to-[#032D42] hover:from-[#0D9488] hover:to-[#0B4664] text-white px-4 py-2.5 text-xs font-semibold shadow-xl border border-teal-500/40 transition-all hover:scale-[1.03] cursor-pointer"
          aria-label="Open ServiceNow Virtual Agent Bot-to-Bot Chat"
        >
          <span className="relative w-6 h-6 rounded-full bg-white/15 flex items-center justify-center">
            <Bot className="w-3.5 h-3.5 text-teal-200" />
            <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-[#032D42]" />
          </span>
          <span>Virtual Agent</span>
          <span className="text-[10px] font-bold uppercase tracking-wider bg-white/15 px-1.5 py-0.5 rounded-full text-teal-100">
            Bot-to-Bot
          </span>
          {unreadCount > 0 && (
            <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center shadow-xs">
              {unreadCount}
            </span>
          )}
        </button>
      )}

      {/* Bottom-Left Headless Premium Bot-to-Bot Popover (400px x 600px) */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="ServiceNow Premium Virtual Agent"
          className="fixed bottom-5 left-5 z-40 w-[calc(100vw-2rem)] sm:w-[400px] h-[min(600px,82vh)] bg-[#F5F6F8] rounded-2xl shadow-[0_20px_60px_-15px_rgba(3,45,66,0.45)] border border-[#D4DCE6] flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200"
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-[#032D42] to-[#0F4C5C] px-4 py-3 flex items-center justify-between gap-2 text-white shrink-0 border-b border-teal-800/40">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative w-8 h-8 rounded-full bg-teal-500/25 border border-teal-300/40 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-teal-200" />
                <span
                  className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#032D42] ${
                    sessionEnded ? 'bg-slate-400' : 'bg-emerald-400'
                  }`}
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="font-bold text-sm leading-tight truncate">Virtual Agent</h3>
                  <span className="text-[9.5px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-teal-400/20 text-teal-100 border border-teal-300/30 shrink-0">
                    Bot-to-Bot
                  </span>
                </div>
                <p className="text-[10.5px] text-slate-300 truncate mt-0.5">
                  {sessionEnded
                    ? 'Conversation ended'
                    : interactionNumber
                    ? `Session ${interactionNumber} · Sync`
                    : 'B2B Telecom Sync Bot Channel'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 1 && (
                <button
                  type="button"
                  onClick={handleDownloadTranscript}
                  title="Download Transcript"
                  className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              )}
              {!sessionEnded && messages.length > 1 && (
                <button
                  type="button"
                  onClick={handleEndSession}
                  title="End Conversation & Rate"
                  className="px-2 py-1 text-[10.5px] font-semibold text-slate-200 hover:text-white bg-white/10 hover:bg-rose-500/80 rounded-lg transition cursor-pointer"
                >
                  End
                </button>
              )}
              <button
                type="button"
                onClick={handleRestart}
                title="Start New Conversation"
                className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Minimize"
                className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Page-Aware Context Strip */}
          {(() => {
            const pageConfig = getPageContextConfig(activePage, selectedCase, resolvedAccountName, firstName);
            return (
              <div className="bg-[#EEF2FF]/70 border-b border-[#DCE3EC] px-3.5 py-1.5 flex items-center justify-between gap-2 text-[11px] text-[#032D42] shrink-0">
                <span className="font-semibold truncate">{pageConfig.bannerText}</span>
                {pageConfig.statusBadge && (
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${getBadgeToneClass(pageConfig.statusBadge)}`}>
                    {pageConfig.statusBadge}
                  </span>
                )}
              </div>
            );
          })()}

          {/* Native AWA Live Agent Banner */}
          {agentChat && !sessionEnded && (
            <div className="bg-emerald-50 border-b border-emerald-200 px-3.5 py-2 flex items-center justify-between gap-2 text-[11px] text-emerald-900 shrink-0">
              <div className="flex items-center gap-1.5 font-semibold">
                <Headphones className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>Connected to Live Support Specialist (AWA)</span>
              </div>
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            </div>
          )}

          {/* Message Stream */}
          <div
            ref={feedRef}
            onScroll={() => {
              if (!feedRef.current) return;
              const { scrollTop, scrollHeight, clientHeight } = feedRef.current;
              setShowJumpToLatest(scrollHeight - scrollTop - clientHeight > 120);
            }}
            className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3 bg-[#F5F6F8]"
          >
            {messages.map((msg) => {
              const isUser = msg.sender === 'user';
              return (
                <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[90%] px-3.5 py-2.5 text-[12.5px] leading-relaxed break-words [overflow-wrap:anywhere] ${
                      isUser
                        ? 'bg-[#032D42] text-white rounded-2xl rounded-tr-xs shadow-xs'
                        : msg.isError
                        ? 'bg-rose-50 border border-rose-200 text-rose-900 rounded-2xl rounded-tl-xs'
                        : 'bg-white border border-[#E1E6ED] text-[#181C21] rounded-2xl rounded-tl-xs shadow-[0_1px_2px_rgba(15,23,42,0.04)]'
                    }`}
                  >
                    {msg.isError && (
                      <div className="flex items-center gap-1 text-rose-700 font-bold text-[11px] mb-1">
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span>Bot-to-Bot Channel Error</span>
                      </div>
                    )}

                    {isUser ? renderInlineMarkdown(msg.text || '', true) : renderBotControl(msg)}

                    {/* 2x2 Page-Aware Proactive Welcome Quick-Action Cards */}
                    {!isUser && msg.id === 'b2b-welcome' && !sessionEnded && (() => {
                      const pageConfig = getPageContextConfig(activePage, selectedCase, resolvedAccountName, firstName);
                      return (
                        <div className="mt-3 pt-2.5 border-t border-slate-100 space-y-2">
                          <div className="grid grid-cols-2 gap-1.5">
                            {pageConfig.quickCards.map((card) => {
                              const Icon = card.icon;
                              return (
                                <button
                                  key={card.title}
                                  type="button"
                                  disabled={loading}
                                  onClick={() => dispatchBotTurn(card.prompt)}
                                  className="group flex items-start gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/80 hover:bg-white hover:border-[#4F52BD] text-left transition cursor-pointer disabled:opacity-50"
                                >
                                  <span className={`w-7 h-7 rounded-lg ${card.iconBg} flex items-center justify-center shrink-0 mt-0.5`}>
                                    <Icon className="w-3.5 h-3.5" />
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="text-[11px] font-bold text-[#032D42] group-hover:text-[#4F52BD] line-clamp-1">
                                      {card.title}
                                    </div>
                                    <div className="text-[10px] text-slate-600 line-clamp-2 whitespace-normal leading-snug mt-0.5">
                                      {card.subtitle}
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                          {onNavigateToPage && (
                            <div className="flex items-center gap-3 pt-1 text-[10.5px] text-slate-500">
                              <button
                                type="button"
                                onClick={() => onNavigateToPage('services')}
                                className="font-semibold text-[#032D42] hover:text-[#4F52BD] hover:underline cursor-pointer"
                              >
                                Services Hub ↗
                              </button>
                              <button
                                type="button"
                                onClick={() => onNavigateToPage('cases')}
                                className="font-semibold text-[#032D42] hover:text-[#4F52BD] hover:underline cursor-pointer"
                              >
                                Support Center ↗
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Candidate Service / Asset Picker Cards */}
                    {!isUser && msg.candidateAssets && msg.candidateAssets.length > 0 && (() => {
                      const assetLimit = visibleCountByMsg['asset-' + msg.id] || 5;
                      const visibleAssets = msg.candidateAssets.slice(0, assetLimit);
                      const remAssets = Math.max(0, msg.candidateAssets.length - visibleAssets.length);
                      return (
                        <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                          <div className="flex items-center justify-between text-[11px] font-semibold text-[#032D42]">
                            <div className="flex items-center gap-1.5">
                              <Smartphone className="w-3.5 h-3.5 text-[#4F52BD]" />
                              <span>Select a connection ({visibleAssets.length} of {msg.candidateAssets.length}):</span>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 gap-1.5">
                            {visibleAssets.map((asset) => {
                              const displayId = !isHex32(asset.number) ? asset.number : asset.name;
                              const isSelected = msg.selectedAsset === asset.number || msg.selectedAsset === displayId;
                              const isMobile = asset.category?.toLowerCase().includes('mobile');
                              return (
                                <button
                                  key={asset.sys_id || asset.id || asset.number}
                                  type="button"
                                  disabled={Boolean(msg.selectedAsset) || sessionEnded || loading}
                                  onClick={() => handleAssetSelect(asset, msg.id)}
                                  className={`w-full p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2.5 ${
                                    isSelected
                                      ? 'bg-[#EEF2FF] border-[#4F52BD] ring-1 ring-[#4F52BD]'
                                      : msg.selectedAsset || sessionEnded
                                      ? 'bg-slate-50 border-slate-200 opacity-50 cursor-not-allowed'
                                      : 'bg-white hover:bg-[#F8FAFC] border-[#D5DCE4] hover:border-[#4F52BD] cursor-pointer group shadow-2xs'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div
                                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                        isSelected
                                          ? 'bg-[#4F52BD] text-white'
                                          : 'bg-[#F0F4F8] text-[#032D42] group-hover:bg-[#EEF2FF] group-hover:text-[#4F52BD]'
                                      }`}
                                    >
                                      {isMobile ? <Smartphone className="w-4 h-4" /> : <Network className="w-4 h-4" />}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-mono font-bold text-xs text-[#032D42]">{displayId}</span>
                                        {asset.device && (
                                          <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-medium leading-none">
                                            {asset.device.split(' ')[0]}
                                          </span>
                                        )}
                                      </div>
                                      {asset.name && asset.name !== displayId && (
                                        <div className="text-xs font-medium text-slate-800 truncate">{asset.name}</div>
                                      )}
                                      {(asset.phone || asset.location) && (
                                        <div className="text-[11px] text-slate-500 truncate">
                                          {asset.phone ? `${asset.phone} · ` : ''}
                                          {asset.location}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  <ChevronRight
                                    className={`w-4 h-4 shrink-0 transition-transform ${
                                      isSelected
                                        ? 'text-[#4F52BD]'
                                        : 'text-slate-300 group-hover:text-[#4F52BD] group-hover:translate-x-0.5'
                                    }`}
                                  />
                                </button>
                              );
                            })}
                          </div>
                          {(remAssets > 0 || assetLimit > 5) && (
                            <div className="flex items-center gap-1.5 pt-0.5">
                              {remAssets > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setVisibleCountByMsg((prev) => ({ ...prev, ['asset-' + msg.id]: assetLimit + 5 }))
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F0F4F8] hover:bg-[#E2E8F0] text-[#032D42] text-[11px] font-semibold transition cursor-pointer"
                                >
                                  <ChevronDown className="w-3.5 h-3.5" />
                                  <span>Show {Math.min(5, remAssets)} more ({remAssets} left)</span>
                                </button>
                              )}
                              {assetLimit > 5 && (
                                <button
                                  type="button"
                                  onClick={() => setVisibleCountByMsg((prev) => ({ ...prev, ['asset-' + msg.id]: 5 }))}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-[11px] font-medium transition cursor-pointer"
                                >
                                  <ChevronUp className="w-3.5 h-3.5" />
                                  <span>Show less</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Live Agent Handoff Card */}
                    {!isUser && msg.handoffTriggered && msg.handoffDetails && (
                      <div className="mt-3 p-3 rounded-xl bg-[#F8FAFC] border border-[#D5DCE4] space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-[#032D42] text-white font-bold text-xs flex items-center justify-center shrink-0">
                              <Headphones className="w-4 h-4 text-[#62D84E]" />
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-xs text-[#032D42] truncate">
                                {msg.handoffDetails.specialist_name || 'Rajesh Sharma'}
                              </div>
                              <div className="text-[10.5px] text-slate-500 truncate">
                                {msg.handoffDetails.specialist_role || 'Principal NOC Escalation Engineer'}
                              </div>
                            </div>
                          </div>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                            {msg.handoffDetails.estimated_wait || '~2 mins'}
                          </span>
                        </div>
                        {msg.handoffDetails.queue_name && (
                          <div className="text-[11px] text-slate-600">
                            Queue: <span className="font-semibold text-[#032D42]">{msg.handoffDetails.queue_name}</span>
                            {msg.handoffDetails.queue_position ? ` · Position #${msg.handoffDetails.queue_position}` : ''}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Structured Case / Order / Service Record Cards */}
                    {!isUser && Array.isArray(msg.records) && msg.records.length > 0 && !msg.deflectionOffered && !msg.candidateAssets?.length && (() => {
                      const allRecords = msg.records!;
                      const hasP1Cases = allRecords.some((r) => /p1|critical|\b1\b/i.test(String(r.priority || '')));
                      const activeFilter = recordFilterByMsg[msg.id] || 'all';
                      const filteredRecords =
                        activeFilter === 'p1'
                          ? allRecords.filter((r) => /p1|critical|\b1\b/i.test(String(r.priority || '')))
                          : allRecords;
                      const currentLimit = visibleCountByMsg[msg.id] || 5;
                      const visibleRecords = filteredRecords.slice(0, currentLimit);
                      const remainingCount = Math.max(0, filteredRecords.length - visibleRecords.length);
                      const isCaseList = allRecords.some((r) => r.record_type === 'case' || /^CS\d+/i.test(r.number || ''));
                      const isOrderList = allRecords.some((r) => r.record_type === 'order' || /^ORD/i.test(r.number || ''));

                      return (
                        <div className="mt-3 pt-2.5 border-t border-slate-100 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                            <span className="font-semibold text-[#032D42]">
                              Showing {visibleRecords.length} of {filteredRecords.length}
                              {activeFilter === 'p1' ? ` P1 Critical (${allRecords.length} total)` : ' records'}
                            </span>

                            {hasP1Cases && allRecords.length > 3 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRecordFilterByMsg((prev) => ({
                                    ...prev,
                                    [msg.id]: activeFilter === 'p1' ? 'all' : 'p1'
                                  }));
                                  setVisibleCountByMsg((prev) => ({ ...prev, [msg.id]: 5 }));
                                }}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border transition cursor-pointer ${
                                  activeFilter === 'p1'
                                    ? 'bg-rose-100 text-rose-800 border-rose-300'
                                    : 'bg-white text-slate-600 border-slate-200 hover:border-rose-300 hover:text-rose-700'
                                }`}
                              >
                                <Filter className="w-2.5 h-2.5" />
                                <span>{activeFilter === 'p1' ? 'Showing P1 Only ×' : 'Only P1 Critical'}</span>
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 gap-1.5">
                            {visibleRecords.map((rec, rIdx) => {
                              const isCaseRec = rec.record_type === 'case' || /^CS\d+/i.test(rec.number || '');
                              const isOrderRec = rec.record_type === 'order' || /^ORD/i.test(rec.number || '');
                              const statusLabel = rec.priority || rec.status || rec.state || 'Active';

                              return (
                                <button
                                  key={rIdx}
                                  type="button"
                                  disabled={loading || sessionEnded}
                                  onClick={() => {
                                    if (isCaseRec && msg.deflectionCaseCreated && onOpenCaseInSupportCenter && /^CS\d+/i.test(rec.number || '')) {
                                      onOpenCaseInSupportCenter(rec.number);
                                    } else {
                                      handleRecordClick(rec);
                                    }
                                  }}
                                  className="w-full p-2.5 rounded-xl bg-[#F8FAFC] hover:bg-white border border-[#D5DCE4] hover:border-[#4F52BD] text-left transition-all flex items-center justify-between gap-2.5 cursor-pointer group shadow-2xs disabled:opacity-60"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-8 h-8 rounded-lg bg-[#F0F4F8] text-[#032D42] group-hover:bg-[#EEF2FF] group-hover:text-[#4F52BD] flex items-center justify-center shrink-0">
                                      {isCaseRec ? (
                                        <FileText className="w-4 h-4" />
                                      ) : isOrderRec ? (
                                        <Package className="w-4 h-4" />
                                      ) : (
                                        <Network className="w-4 h-4" />
                                      )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-mono font-bold text-xs text-[#032D42]">{rec.number}</span>
                                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold leading-none ${getBadgeToneClass(statusLabel, rec.status)}`}>
                                          {statusLabel}
                                        </span>
                                        {rec.state && rec.priority && (
                                          <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded leading-none">
                                            {rec.state}
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-xs text-slate-800 line-clamp-2 font-medium mt-0.5 leading-snug">
                                        {rec.name || rec.description}
                                      </div>
                                      {rec.location && (
                                        <div className="text-[11px] text-slate-600 truncate">{rec.location}</div>
                                      )}
                                    </div>
                                  </div>
                                  <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#4F52BD] group-hover:translate-x-0.5 transition-transform shrink-0" />
                                </button>
                              );
                            })}
                          </div>

                          {(remainingCount > 0 || currentLimit > 5 || (onNavigateToPage && allRecords.length > 5)) && (
                            <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                {remainingCount > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setVisibleCountByMsg((prev) => ({ ...prev, [msg.id]: currentLimit + 5 }))}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F0F4F8] hover:bg-[#E2E8F0] text-[#032D42] text-[11px] font-semibold transition cursor-pointer"
                                  >
                                    <ChevronDown className="w-3.5 h-3.5" />
                                    <span>Show {Math.min(5, remainingCount)} more ({remainingCount} left)</span>
                                  </button>
                                )}
                                {currentLimit > 5 && (
                                  <button
                                    type="button"
                                    onClick={() => setVisibleCountByMsg((prev) => ({ ...prev, [msg.id]: 5 }))}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-[11px] font-medium transition cursor-pointer"
                                  >
                                    <ChevronUp className="w-3.5 h-3.5" />
                                    <span>Show less</span>
                                  </button>
                                )}
                              </div>

                              {onNavigateToPage && allRecords.length > 5 && (
                                <button
                                  type="button"
                                  onClick={() => onNavigateToPage(isCaseList ? 'cases' : isOrderRecPage(isOrderList))}
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4F52BD] hover:text-[#3B3E9E] transition cursor-pointer"
                                >
                                  <span>View all in {isCaseList ? 'Support Center' : isOrderList ? 'Orders' : 'Services Hub'}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Case Continuation Action Pills */}
                    {!isUser && msg.caseActions && msg.caseActions.length > 0 && !sessionEnded && (
                      <div className="mt-3 pt-2.5 border-t border-slate-100 space-y-2">
                        <div className="text-[11px] font-semibold text-[#032D42]">
                          {msg.focusedCaseNumber ? `Actions for ${msg.focusedCaseNumber}:` : 'Recommended Next Actions:'}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {msg.caseActions.map((actLabel, aIdx) => (
                            <button
                              key={aIdx}
                              type="button"
                              disabled={loading}
                              onClick={() => dispatchBotTurn(actLabel)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#F8FAFC] hover:bg-[#EEF2FF] border border-[#CBD5E1] hover:border-[#4F52BD] text-[#032D42] hover:text-[#4F52BD] text-[11.5px] font-semibold transition cursor-pointer shadow-2xs disabled:opacity-50"
                            >
                              <span>{actLabel}</span>
                              <ChevronRight className="w-3 h-3 opacity-60" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Virtual Agent Action Prompt Pills */}
                    {!isUser && msg.deflectionOffered && !msg.deflectionResolved && !msg.deflectionCaseCreated && !msg.caseActions?.length && !sessionEnded && (
                      <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleDeflectionResolved(msg.id, msg.hasOpenCase)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-[#ECFDF5] border border-[#10B981] text-[#047857] text-xs font-semibold transition cursor-pointer shadow-2xs"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{msg.hasOpenCase === false ? 'No issue — All good' : 'Resolved my issue'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeflectionOpenCase()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-[#FFF1F2] border border-[#E11D48]/60 text-[#BE123C] text-xs font-semibold transition cursor-pointer shadow-2xs"
                        >
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>Still having issues — Open Case</span>
                        </button>
                      </div>
                    )}

                    {/* Deflection Resolved Banner */}
                    {!isUser && msg.deflectionResolved && (
                      <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center gap-1.5 text-[11px] font-semibold text-[#047857]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Resolved via Self-Service · Deflection Logged</span>
                      </div>
                    )}

                    {/* Action-Typed Clickable Case Badge (opens case in Support Center) */}
                    {!isUser && msg.deflectionCaseCreated && msg.deflectionCaseCreated !== 'pending' && (
                      <div className="mt-2.5 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => {
                            if (onOpenCaseInSupportCenter && /^CS\d+/i.test(msg.deflectionCaseCreated || '')) {
                              onOpenCaseInSupportCenter(msg.deflectionCaseCreated!);
                            } else if (onNavigateToPage) {
                              onNavigateToPage('cases');
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EEF2FF] hover:bg-[#E0E7FF] text-[11px] font-semibold text-[#4F52BD] hover:text-[#3B3E9E] transition cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>
                            {msg.lastAction === 'case_created'
                              ? `Support Case Created: ${msg.deflectionCaseCreated}`
                              : msg.lastAction === 'comment_added'
                              ? `Comment Added to Case: ${msg.deflectionCaseCreated}`
                              : msg.lastAction === 'priority_updated'
                              ? `Priority Updated: ${msg.deflectionCaseCreated}`
                              : msg.lastAction === 'case_resolved'
                              ? `Case Resolved: ${msg.deflectionCaseCreated}`
                              : `Open Case in Support Center: ${msg.deflectionCaseCreated}`}
                          </span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    {/* Error Retry Button */}
                    {msg.isError && msg.retryPayload && !loading && (
                      <div className="mt-2 pt-1.5 border-t border-rose-200">
                        <button
                          type="button"
                          onClick={() =>
                            dispatchBotTurn(msg.retryPayload!.text, {
                              value: msg.retryPayload!.value,
                              hideUserBubble: true
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-rose-300 text-rose-800 text-[11px] font-semibold hover:bg-rose-100 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Retry</span>
                        </button>
                      </div>
                    )}

                    {/* Micro-Feedback & Copy Bar */}
                    {!isUser && msg.id !== 'b2b-welcome' && !msg.isError && (
                      <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[10.5px] text-slate-500">
                        <button
                          type="button"
                          onClick={() => {
                            const txt = msg.text || msg.control?.text || msg.control?.label || '';
                            if (txt && navigator.clipboard) {
                              navigator.clipboard.writeText(txt);
                              setCopiedMsgId(msg.id);
                              setTimeout(() => setCopiedMsgId(null), 1500);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-slate-100 text-slate-500 hover:text-slate-800 cursor-pointer"
                          title="Copy response"
                        >
                          {copiedMsgId === msg.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span className="text-emerald-700 font-medium">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                        <div className="flex items-center gap-1.5">
                          {msg.feedbackGiven ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                              <CheckCircle2 className="w-3 h-3" /> Thanks!
                            </span>
                          ) : (
                            <>
                              <span>Helpful?</span>
                              <button
                                type="button"
                                onClick={() => handleFeedback(msg.id, 'up')}
                                aria-label="Thumbs up"
                                className="p-1 rounded hover:bg-slate-100 hover:text-teal-700 cursor-pointer"
                              >
                                <ThumbsUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleFeedback(msg.id, 'down')}
                                aria-label="Thumbs down"
                                className="p-1 rounded hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                              >
                                <ThumbsDown className="w-3 h-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-400 mt-1 px-1">{msg.timestamp}</span>
                </div>
              );
            })}

            {/* Progressive Agentic AI Loading Indicator */}
            {(loading || typingSequencing) && (
              <div className="flex flex-col items-start gap-1">
                <div className="flex items-center gap-1.5 px-1">
                  <span className="w-4 h-4 rounded-full bg-gradient-to-br from-[#0F766E] to-[#032D42] flex items-center justify-center">
                    <Sparkles className="w-2.5 h-2.5 text-teal-200 animate-spin" />
                  </span>
                  <span className="text-[10.5px] font-semibold text-slate-600">B2B Telecom AI Agent</span>
                  {loading && loadingSeconds > 0 && (
                    <span className="text-[10px] font-mono text-slate-400">{loadingSeconds}s</span>
                  )}
                </div>
                <div className="flex items-center gap-2 px-3.5 py-2.5 bg-white border border-[#E1E6ED] rounded-2xl rounded-tl-xs w-fit shadow-2xs">
                  <div className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-600 animate-bounce" />
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-600 animate-bounce [animation-delay:0.15s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-600 animate-bounce [animation-delay:0.3s]" />
                  </div>
                  <span className="text-[11px] text-slate-600 font-medium">
                    {typingSequencing
                      ? 'Formatting response...'
                      : loadingSeconds < 5
                      ? 'Connecting to ServiceNow AI Agent...'
                      : loadingSeconds < 18
                      ? (() => {
                          const svcMatch =
                            activeQueryText.match(/(?:troubleshoot|diagnose|check)\s+([A-Z]{2,5}-[A-Z0-9-]+)/i) ||
                            activeQueryText.match(/\b((?:CKT|SIP|DIA|MOB)-[A-Z0-9-]+)\b/i);
                          if (svcMatch) {
                            return `Running diagnostics & checking telecom SOPs for ${svcMatch[1].toUpperCase()}...`;
                          }
                          if (/case|ticket|incident|sla/i.test(activeQueryText)) {
                            return 'Fetching active support cases & SLA status...';
                          }
                          if (/order|fulfillment|delivery|provision/i.test(activeQueryText)) {
                            return 'Checking telecom fulfillment orders & milestones...';
                          }
                          return 'Checking your installed B2B services & active cases...';
                        })()
                      : 'Synthesizing live response (timeout recovery active)...'}
                  </span>
                </div>
              </div>
            )}

            {/* Post-Chat CSAT Card */}
            {sessionEnded && (
              <div className="bg-white border border-[#D4DCE6] rounded-2xl p-3.5 text-center space-y-2.5 shadow-xs">
                <div className="inline-flex items-center gap-1 text-[11px] font-bold text-[#032D42] bg-slate-100 px-2.5 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Conversation Closed</span>
                </div>
                <p className="text-xs font-semibold text-slate-800">
                  {csatSubmitted ? `Thank you for your ${csatRating}/5 rating!` : 'Rate your Virtual Agent experience'}
                </p>
                <div className="flex items-center justify-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const active = (csatHover || csatRating) >= star;
                    return (
                      <button
                        key={star}
                        type="button"
                        disabled={csatSubmitted}
                        onMouseEnter={() => !csatSubmitted && setCsatHover(star)}
                        onMouseLeave={() => !csatSubmitted && setCsatHover(0)}
                        onClick={() => handleSubmitCsat(star)}
                        className="p-1 rounded-lg cursor-pointer disabled:cursor-default"
                      >
                        <Star className={`w-4 h-4 ${active ? 'text-amber-400 fill-amber-400' : 'text-slate-300'}`} />
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={handleRestart}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#032D42] hover:bg-[#0B4664] text-white text-[11px] font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Start New Conversation</span>
                </button>
              </div>
            )}
          </div>

          {/* Jump to Latest Scroll Pill */}
          {showJumpToLatest && (
            <div className="relative flex justify-center h-0 z-10">
              <button
                type="button"
                onClick={() => {
                  if (feedRef.current) {
                    feedRef.current.scrollTo({ top: feedRef.current.scrollHeight, behavior: 'smooth' });
                  }
                }}
                className="absolute -top-10 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#032D42] hover:bg-[#0B4664] text-white text-[11px] font-semibold shadow-lg border border-[#1E5370] transition cursor-pointer"
              >
                <ArrowDown className="w-3 h-3" />
                <span>Jump to latest</span>
              </button>
            </div>
          )}

          {/* Context-Aware Quick-Action & Dynamic Service Quick-Pick Chips Strip */}
          {!sessionEnded && (() => {
            const pageConfig = getPageContextConfig(activePage, selectedCase, resolvedAccountName, firstName);
            const latestBotWithPrompts = [...messages]
              .reverse()
              .find((m) => m.sender === 'bot' && m.suggestedPrompts && m.suggestedPrompts.length > 0);
            const lastBotMsg = [...messages].reverse().find((m) => m.sender === 'bot' && m.id !== 'b2b-welcome' && !m.isError);
            const pickerChips: Array<{ label: string; prompt: string; value?: string }> = [];

            if (!loading && lastBotMsg?.control?.uiType === 'Picker' && Array.isArray(lastBotMsg.control.options) && lastBotMsg.control.options.length > 0 && !lastBotMsg.selectedOptionValue) {
              for (const opt of lastBotMsg.control.options.slice(0, 3)) {
                const shortName = opt.label.split('—')[0].trim();
                pickerChips.push({
                  label: `Troubleshoot ${shortName}`,
                  prompt: opt.label,
                  value: opt.value
                });
              }
            }

            const promptChips: Array<{ label: string; prompt: string; value?: string }> =
              pickerChips.length > 0
                ? pickerChips
                : (latestBotWithPrompts?.suggestedPrompts || pageConfig.chips).map((p) => ({ label: p, prompt: p }));

            return (
              <div className="px-3.5 py-2 bg-white border-t border-[#E6EBF1] flex flex-wrap gap-1.5 max-h-24 overflow-y-auto shrink-0">
                {promptChips.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      if (lastBotMsg && pickerChips.length > 0) {
                        setMessages((prev) =>
                          prev.map((m) =>
                            m.id === lastBotMsg.id && !m.selectedOptionValue
                              ? { ...m, selectedOptionValue: chip.value || chip.label }
                              : m
                          )
                        );
                      }
                      dispatchBotTurn(chip.prompt, chip.value ? { value: chip.value } : undefined);
                    }}
                    className={`text-[11px] px-2.5 py-1 rounded-full whitespace-nowrap transition cursor-pointer disabled:opacity-50 font-medium shrink-0 border ${
                      pickerChips.length > 0
                        ? 'bg-teal-50/70 hover:bg-teal-100 text-teal-900 border-teal-300'
                        : 'bg-[#F5F7FA] hover:bg-[#EEF2FF] hover:text-[#4F52BD] hover:border-[#4F52BD]/40 border-[#DCE3EC] text-[#1E293B]'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            );
          })()}

          {/* Composer Footer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!input.trim() || loading || sessionEnded) return;
              dispatchBotTurn(input);
            }}
            className="p-3 bg-white border-t border-[#E6EBF1] shrink-0"
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={loading || sessionEnded}
                placeholder={sessionEnded ? 'Conversation ended — click Restart' : 'Message Virtual Agent... (Shift+Enter)'}
                className="flex-1 min-w-0 px-3 py-2 bg-[#F5F6F8] focus:bg-white border border-[#D4DCE6] focus:border-teal-600 rounded-xl text-xs outline-none transition placeholder:text-slate-400"
              />
              {!agentChat && !sessionEnded && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => dispatchBotTurn('Connect me with a live support agent', { action: 'switch_to_live_agent' })}
                  title="Transfer to Live Agent (AWA)"
                  className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:text-teal-700 hover:border-teal-400 hover:bg-teal-50 transition cursor-pointer disabled:opacity-50"
                >
                  <Headphones className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="submit"
                disabled={loading || sessionEnded || !input.trim()}
                className="p-2 bg-[#0F766E] hover:bg-[#0D9488] disabled:bg-slate-300 text-white rounded-xl transition cursor-pointer disabled:cursor-not-allowed"
                aria-label="Send message"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="mt-1.5 text-center text-[11px] text-slate-600 truncate">
              Virtual Agent AI can make mistakes. Verify critical network changes.
            </div>
          </form>
        </div>
      )}
    </>
  );
};
