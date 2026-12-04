import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  Send,
  X,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Smartphone,
  Network,
  FileText,
  Package,
  ThumbsUp,
  ThumbsDown,
  Clock,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Headphones,
  Download,
  ExternalLink,
  Star,
  Filter,
  Copy,
  Check,
  ArrowDown
} from 'lucide-react';
import { SERVICENOW_CONFIG } from '../config/servicenow.config';
import { serviceNowAuthService } from '../services/servicenowAuth';
import { serviceNowRestService } from '../services/servicenowApi';
import { PageType, VirtualAssistantContext } from '../types/portalTypes';

interface CandidateAsset {
  id?: string;
  number: string;
  name: string;
  category?: string;
  phone?: string;
  device?: string;
  location?: string;
  assignedUser?: string;
  carrier?: string;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  executionEngine?: string;
  nowAssistStatus?: string;
  nowAssistMessage?: string;
  sourceBadge?: string;
  suggestedPrompts?: string[];
  candidateAssets?: CandidateAsset[];
  disambiguationActive?: boolean;
  selectedAsset?: string;
  focusedCaseNumber?: string;
  caseActions?: string[];
  records?: any[];
  handoffTriggered?: boolean;
  handoffDetails?: {
    specialist_name?: string;
    specialist_role?: string;
    queue_name?: string;
    queue_position?: number;
    estimated_wait?: string;
    summary?: string;
  };
  feedbackGiven?: 'up' | 'down';
  lastAction?: string;
  hasOpenCase?: boolean;
  deflectionOffered?: boolean;
  deflectionResolved?: boolean;
  deflectionCaseCreated?: string;
  isError?: boolean;
  retryQuery?: string;
}

export interface SelectedCaseContext {
  number: string;
  short_description?: string;
  status?: string;
  priority?: string;
}

interface ServiceNowAutonomousNLQChatProps {
  isOpen: boolean;
  onClose: () => void;
  customerName?: string;
  customerEmail?: string;
  userName?: string;
  accountName?: string;
  activePage?: PageType;
  selectedCase?: SelectedCaseContext;
  initialContext?: VirtualAssistantContext;
  contextTriggerId?: number;
  onNavigateToPage?: (page: PageType, param?: string) => void;
  onOpenCaseInSupportCenter?: (caseNumber: string) => void;
  onCaseMutated?: () => void;
}

const isSafeHttpUrl = (raw: string) => /^https?:\/\/[^\s"'<>]+$/i.test(raw.trim());

const formatInlineTokens = (line: string, isUser: boolean) => {
  const tokens = line.split(/(\*\*.*?\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s)]+)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong
          key={idx}
          className={`font-semibold ${isUser ? 'text-white' : 'text-[#0F273B]'}`}
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className={`font-mono text-[11px] px-1.5 py-0.5 rounded break-all ${
            isUser
              ? 'bg-white/15 text-white'
              : 'bg-slate-100 text-[#0F273B] border border-slate-200'
          }`}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    const mdLinkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (mdLinkMatch && isSafeHttpUrl(mdLinkMatch[2])) {
      return (
        <a
          key={idx}
          href={mdLinkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className={`underline font-medium break-all ${isUser ? 'text-sky-200 hover:text-white' : 'text-teal-700 hover:text-teal-900'}`}
        >
          {mdLinkMatch[1]}
        </a>
      );
    }
    if (isSafeHttpUrl(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className={`underline font-medium break-all ${isUser ? 'text-sky-200 hover:text-white' : 'text-teal-700 hover:text-teal-900'}`}
        >
          {part}
        </a>
      );
    }
    return part;
  });
};

const renderFormattedText = (text: string, isUser: boolean) => {
  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();

    // 1. Fenced code block (``` ... ```)
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      elements.push(
        <pre
          key={`code-${i}`}
          className="my-2 p-2.5 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] leading-relaxed overflow-x-auto max-w-full"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      i++;
      continue;
    }

    // 2. Markdown table (| col | col | + | --- | --- |)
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
          <table className="w-full text-left text-[11.5px] border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className="px-2.5 py-1.5 whitespace-nowrap">
                    {formatInlineTokens(h, false)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bodyRows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50/70">
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-2.5 py-1.5 text-slate-700 align-top">
                      {formatInlineTokens(row[cIdx] || '', false)}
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

    // 3. Markdown headings (#, ##, ###)
    const headingMatch = !isUser ? trimmed.match(/^(#{1,3})\s+(.+)$/) : null;
    if (headingMatch) {
      const level = headingMatch[1].length;
      elements.push(
        <div
          key={`hd-${i}`}
          className={`mt-2 mb-1 font-bold text-[#032D42] ${level === 1 ? 'text-sm' : 'text-[13px]'}`}
        >
          {formatInlineTokens(headingMatch[2], false)}
        </div>
      );
      i++;
      continue;
    }

    // 4. Blockquote (> ...)
    if (!isUser && trimmed.startsWith('>')) {
      const cleanLine = trimmed.replace(/^>\s*/, '').replace(/\*(.*?)\*/g, '$1');
      elements.push(
        <div
          key={`bq-${i}`}
          className="my-2 px-3 py-2 bg-[#F0F4F8] border-l-3 border-[#295B82] rounded-r-lg text-[11.5px] text-[#1E3A52] leading-relaxed"
        >
          {formatInlineTokens(cleanLine, false)}
        </div>
      );
      i++;
      continue;
    }

    // 5. Bullet lists (- or •)
    if (!isUser && /^[-•]\s+/.test(trimmed)) {
      const itemText = trimmed.replace(/^[-•]\s+/, '');
      elements.push(
        <div key={`ul-${i}`} className="flex items-start gap-2 my-1 pl-0.5">
          <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#4F52BD] shrink-0" />
          <span className="flex-1 min-w-0">{formatInlineTokens(itemText, false)}</span>
        </div>
      );
      i++;
      continue;
    }

    // 6. Numbered lists (1. ...)
    const orderedMatch = !isUser ? trimmed.match(/^(\d+\.)\s+(.+)$/) : null;
    if (orderedMatch) {
      elements.push(
        <div key={`ol-${i}`} className="flex items-start gap-2 my-1 pl-0.5">
          <span className="font-mono text-[11px] font-bold text-[#032D42] shrink-0 mt-0.5">{orderedMatch[1]}</span>
          <span className="flex-1 min-w-0">{formatInlineTokens(orderedMatch[2], false)}</span>
        </div>
      );
      i++;
      continue;
    }

    if (trimmed === '') {
      elements.push(<div key={`sp-${i}`} className="h-2" />);
      i++;
      continue;
    }

    elements.push(
      <div key={`p-${i}`} className="leading-relaxed">
        {formatInlineTokens(lines[i], isUser)}
      </div>
    );
    i++;
  }

  return elements;
};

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

const getChatStorageKey = (): string => {
  if (typeof window === 'undefined') return 'sn_now_assist_chat_session_anon';
  const u = (sessionStorage.getItem('sn_username') || localStorage.getItem('sn_username') || 'anon').toLowerCase();
  return `sn_now_assist_chat_session_${u}`;
};

interface PersistedChatSession {
  sessionId?: string;
  interactionNumber?: string;
  interactionSysId?: string;
  sessionEnded?: boolean;
  csatRating?: number;
  csatSubmitted?: boolean;
  messages?: ChatMessage[];
}

const loadPersistedChatSession = (): PersistedChatSession | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(getChatStorageKey());
    if (!raw) return null;
    return JSON.parse(raw) as PersistedChatSession;
  } catch {
    return null;
  }
};

export const ServiceNowAutonomousNLQChat: React.FC<ServiceNowAutonomousNLQChatProps> = ({
  isOpen,
  onClose,
  customerName = '',
  customerEmail = '',
  userName = '',
  accountName = 'Enterprise Account',
  activePage = 'dashboard',
  selectedCase,
  initialContext,
  contextTriggerId = 0,
  onNavigateToPage,
  onOpenCaseInSupportCenter,
  onCaseMutated
}) => {
  const displayFirstName = ((userName || customerName || 'there').trim().split(' ')[0]) || 'there';
  const resolvedAccountName = (accountName || 'Enterprise Account').trim();

  const getPageContextConfig = (
    page: string,
    selCase?: SelectedCaseContext,
    acct = resolvedAccountName,
    first = displayFirstName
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

  const pageConfig = getPageContextConfig(activePage, selectedCase, resolvedAccountName, displayFirstName);

  /**
   * Builds the personalized welcome message for Personal Assistant.
   * When launched from a specific case or service context (e.g., "Ask Personal Assistant"
   * on an incident card), tailors the greeting to that context; otherwise shows the
   * standard portal greeting above the 2x2 quick-operation cards.
   */
  const getInitialGreeting = (name: string, ctx?: VirtualAssistantContext): ChatMessage => {
    if (ctx?.caseNumbers && ctx.caseNumbers.length > 1) {
      return {
        id: 'greeting-ctx-multi',
        sender: 'assistant',
        text: `Welcome back, **${name || 'there'}**. I’m your **Personal Assistant**—I’ve loaded your **${ctx.caseNumbers.length} active P1/P2 account cases** (${ctx.caseNumbers.join(', ')}).\n\nPulling their live status and details now...`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
    }
    if (ctx?.caseNumber) {
      const cleanSvc = String(ctx.serviceName || '').replace(/^[a-f0-9]{32}:\s*/i, '').trim();
      return {
        id: 'greeting-ctx',
        sender: 'assistant',
        text: `Welcome back, **${name || 'there'}**. I’m your **Personal Assistant**—I’ve loaded support case **${ctx.caseNumber}**${cleanSvc ? ` (**${cleanSvc}**)` : ''}.\n\nPulling the latest status and recommended next steps for you now...`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
    }
    if (ctx?.serviceName) {
      return {
        id: 'greeting-svc',
        sender: 'assistant',
        text: `Welcome back, **${name || 'there'}**. I’m your **Personal Assistant**—I have **${ctx.serviceName}** loaded in context.\n\nTell me what you’d like to check or troubleshoot for this service, or pick an option below.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
    }
    const cfg = getPageContextConfig(activePage, selectedCase, resolvedAccountName, name || displayFirstName);
    return {
      id: 'greeting',
      sender: 'assistant',
      text: cfg.greetingText,
      suggestedPrompts: cfg.chips,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
  };

  /**
   * Loads persisted chat state from sessionStorage (isolated per signed-in user).
   * Automatically upgrades any legacy cached greeting that still mentions "Now Assist"
   * so returning browser tabs immediately display the Personal Assistant greeting.
   */
  const rawPersisted = loadPersistedChatSession();
  const persistedRef = useRef<PersistedChatSession | null>(
    rawPersisted?.sessionEnded ? null : rawPersisted
  );

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const saved = persistedRef.current?.messages;
    if (saved && saved.length > 0) {
      if (saved[0].id === 'greeting' && /Now Assist/i.test(saved[0].text)) {
        return [getInitialGreeting(displayFirstName), ...saved.slice(1)];
      }
      return saved;
    }
    return [getInitialGreeting(displayFirstName)];
  });
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [interactionNumber, setInteractionNumber] = useState<string>(() => persistedRef.current?.interactionNumber || '');
  const [interactionSysId, setInteractionSysId] = useState<string>(() => persistedRef.current?.interactionSysId || '');
  const [activeContext, setActiveContext] = useState<VirtualAssistantContext | undefined>(initialContext);

  // Pagination & Filter state for interactive card lists
  const [visibleCountByMsg, setVisibleCountByMsg] = useState<Record<string, number>>({});
  const [recordFilterByMsg, setRecordFilterByMsg] = useState<Record<string, 'all' | 'p1'>>({});

  // End-of-chat CSAT Survey state
  const [sessionEnded, setSessionEnded] = useState<boolean>(() => Boolean(persistedRef.current?.sessionEnded));
  const [csatRating, setCsatRating] = useState<number>(() => persistedRef.current?.csatRating || 0);
  const [csatHover, setCsatHover] = useState<number>(0);
  const [csatSubmitted, setCsatSubmitted] = useState<boolean>(() => Boolean(persistedRef.current?.csatSubmitted));

  const [, setToggleRevision] = useState(0);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);

  const sessionIdRef = useRef<string>(
    persistedRef.current?.sessionId || `portal-chat-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`
  );
  const lastHandledTriggerRef = useRef<number>(0);
  const feedRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const storageKeyRef = useRef<string>(getChatStorageKey());

  useEffect(() => {
    const onStorageSync = () => setToggleRevision((n) => n + 1);
    window.addEventListener('storage', onStorageSync);
    return () => window.removeEventListener('storage', onStorageSync);
  }, []);

  // Reset isolated chat state whenever the signed-in user switches
  useEffect(() => {
    const nextKey = getChatStorageKey();
    if (nextKey !== storageKeyRef.current) {
      storageKeyRef.current = nextKey;
      const rawSaved = loadPersistedChatSession();
      const saved = rawSaved?.sessionEnded ? null : rawSaved;
      sessionIdRef.current = saved?.sessionId || `portal-chat-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      setMessages(saved?.messages && saved.messages.length > 0 ? saved.messages : [getInitialGreeting(displayFirstName)]);
      setInteractionNumber(saved?.interactionNumber || '');
      setInteractionSysId(saved?.interactionSysId || '');
      setSessionEnded(Boolean(saved?.sessionEnded));
      setCsatRating(saved?.csatRating || 0);
      setCsatSubmitted(Boolean(saved?.csatSubmitted));
    }
  }, [customerName, customerEmail, displayFirstName]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const payload: PersistedChatSession = {
        sessionId: sessionIdRef.current,
        interactionNumber,
        interactionSysId,
        sessionEnded,
        csatRating,
        csatSubmitted,
        messages: messages.slice(-40)
      };
      sessionStorage.setItem(getChatStorageKey(), JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [messages, interactionNumber, interactionSysId, sessionEnded, csatRating, csatSubmitted]);

  // Read feature toggles from Profile Preferences / localStorage
  const isNowAssistMasterActive = typeof window !== 'undefined' ? localStorage.getItem('sn_feature_now_assist_enabled') !== 'false' : true;
  const isDeflectionActive = typeof window !== 'undefined' ? localStorage.getItem('sn_feature_deflection_playbooks') !== 'false' : true;
  const isDisambiguationActive = typeof window !== 'undefined' ? localStorage.getItem('sn_feature_asset_disambiguation') !== 'false' : true;
  const isInteractionTrackingActive = typeof window !== 'undefined' ? localStorage.getItem('sn_feature_interaction_tracking') !== 'false' : true;
  const isLiveAgentActive = typeof window !== 'undefined' ? localStorage.getItem('sn_feature_live_agent_handoff') !== 'false' : true;
  const isInlineCardsActive = typeof window !== 'undefined' ? localStorage.getItem('sn_feature_inline_cards') !== 'false' : true;
  const isResponseFeedbackActive = typeof window !== 'undefined' ? localStorage.getItem('sn_feature_response_feedback') !== 'false' : true;

  const getEndpointAndAuth = () => {
    const isHosted = typeof window !== 'undefined' && window.location.origin.includes('service-now.com');
    const baseUrl = isHosted ? window.location.origin : SERVICENOW_CONFIG.instanceUrl;
    const endpoint = `${baseUrl.replace(/\/$/, '')}/api/sn_itsm_gen_ai/b2c_telecom_selfcare/nlq-chat`;
    const portalData = serviceNowRestService.getPortalData();
    const userEmail = customerEmail || (typeof window !== 'undefined' ? (sessionStorage.getItem('sn_email') || localStorage.getItem('sn_email')) : null) || portalData.email || '';
    const userName = (typeof window !== 'undefined' ? (sessionStorage.getItem('sn_username') || localStorage.getItem('sn_username')) : null) || customerName || '';
    return { endpoint, portalData, userEmail, userName };
  };

  useEffect(() => {
    if (feedRef.current) {
      if (messages.length <= 1) {
        feedRef.current.scrollTop = 0;
        setShowJumpToLatest(false);
      } else {
        feedRef.current.scrollTop = feedRef.current.scrollHeight;
      }
    }
  }, [messages, loading, sessionEnded, activePage, isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const resetChatSession = (ctx?: VirtualAssistantContext) => {
    const freshId = `portal-chat-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    sessionIdRef.current = freshId;
    setInteractionNumber('');
    setInteractionSysId('');
    setSessionEnded(false);
    setCsatRating(0);
    setCsatHover(0);
    setCsatSubmitted(false);
    setVisibleCountByMsg({});
    setRecordFilterByMsg({});
    setActiveContext(ctx);
    const greeting = getInitialGreeting(displayFirstName, ctx);
    setMessages([greeting]);
    return { freshId, greeting };
  };

  /**
   * Core message dispatcher to the ServiceNow `nlq-chat` Scripted REST API.
   * 1. Appends the user bubble (unless hidden for silent context auto-queries).
   * 2. Sends the message + last 8 turns of history + Profile Preference feature flags.
   * 3. Hydrates the assistant response bubble with ui_mode cards (asset_picker,
   *    deflection_prompt, case_actions, record_cards, live_handoff) and syncs
   *    any created/updated/resolved cases back into the portal via `b2c_cases_updated`.
   */
  const sendMessageInternal = async (
    queryText: string,
    options?: {
      hideUserBubble?: boolean;
      baseMessages?: ChatMessage[];
      overrideSessionId?: string;
      overrideInteractionSysId?: string;
    }
  ) => {
    if (!queryText.trim() || !isNowAssistMasterActive || loading) return;

    const currentHistory = options?.baseMessages || messages;
    const activeSessionId = options?.overrideSessionId || sessionIdRef.current;
    const activeInteractionId = options?.overrideInteractionSysId !== undefined ? options.overrideInteractionSysId : interactionSysId;

    if (!options?.hideUserBubble) {
      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        sender: 'user',
        text: queryText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages((prev) => [
        ...prev.map((m) => (m.suggestedPrompts || m.caseActions ? { ...m, suggestedPrompts: undefined, caseActions: undefined } : m)),
        userMsg
      ]);
    }
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    setLoading(true);

    try {
      const { endpoint, portalData, userEmail, userName } = getEndpointAndAuth();

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          ...serviceNowAuthService.getAuthHeaders()
        },
        body: JSON.stringify({
          message: queryText,
          email: userEmail,
          user_name: userName,
          session_id: activeSessionId,
          interaction_id: activeInteractionId,
          enable_now_assist: isNowAssistMasterActive,
          enable_deflection: isDeflectionActive,
          enable_asset_disambiguation: isDisambiguationActive,
          enable_interaction_tracking: isInteractionTrackingActive,
          enable_live_agent_handoff: isLiveAgentActive,
          enable_inline_cards: isInlineCardsActive,
          history: currentHistory.slice(-8).map((m) => ({ sender: m.sender, text: m.text }))
        })
      });

      const res = await response.json();
      const resultData = res.result || res;

      if (resultData.success) {
        if (resultData.interaction_number) {
          setInteractionNumber(resultData.interaction_number);
        }
        if (resultData.interaction_sys_id) {
          setInteractionSysId(resultData.interaction_sys_id);
        }

        if (resultData.tool_executed === 'createCase' || resultData.case_created) {
          Promise.all([
            serviceNowRestService.fetchActiveCases(10, true),
            serviceNowRestService.fetchServices()
          ]).then(() => {
            window.dispatchEvent(new CustomEvent('b2c_cases_updated'));
          }).catch(() => {});
        }

        if (resultData.tool_executed === 'addCaseComment' || resultData.comment_added) {
          const fallbackActiveCase = serviceNowRestService.getActiveCases()[0]?.caseNumber || '';
          const targetCase = resultData.case_number || (queryText.match(/CS\d+/i) || [fallbackActiveCase])[0].toUpperCase();
          const commentContent = resultData.comment_text || queryText.replace(/^(?:please\s+)?(?:can\s+you\s+)?(?:add|post|submit|log)\s+(?:a\s+)?(?:comment|note|update)(?:\s+that|\s+saying|\s+to|\s*:)?\s*/i, '').trim();

          const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          const newAct = {
            id: 'act-' + Date.now(),
            author: customerName || portalData.customer || 'Customer',
            role: 'Customer' as const,
            text: commentContent,
            timestamp: `Today, ${nowTime}`,
            isUrgent: false
          };

          serviceNowRestService.addCaseActivity(targetCase, newAct);
          serviceNowRestService.fetchActiveCases(10, true).catch(() => {});
          window.dispatchEvent(new CustomEvent('b2c_case_activities_updated', {
            detail: { caseNumber: targetCase, activity: newAct }
          }));
        }

        const isDeflectionResolved = Boolean(resultData.deflection_resolved || resultData.tool_executed === 'logDeflection');
        const createdCaseNum = resultData.case_number || (resultData.case_created ? resultData.case_number : undefined);
        const actionCaseNum = createdCaseNum || (
          resultData.focused_case_number &&
          ['case_viewed', 'comment_added', 'priority_updated', 'case_resolved'].includes(String(resultData.last_action || ''))
            ? resultData.focused_case_number
            : undefined
        );

        if (isDeflectionResolved) {
          setMessages((prev) =>
            prev.map((m) => (m.deflectionOffered ? { ...m, deflectionResolved: true } : m))
          );
        }

        if (resultData.case_created && createdCaseNum) {
          setMessages((prev) =>
            prev.map((m) => (m.deflectionOffered ? { ...m, deflectionCaseCreated: createdCaseNum } : m))
          );
        }

        if (resultData.case_created || resultData.priority_updated || resultData.case_resolved || resultData.comment_added || resultData.tool_executed === 'createCase' || resultData.tool_executed === 'addCaseComment' || resultData.tool_executed === 'updateCasePriority' || resultData.tool_executed === 'resolveOrCloseCase') {
          onCaseMutated?.();
          Promise.all([
            serviceNowRestService.fetchActiveCases(10, true),
            serviceNowRestService.fetchServices()
          ]).then(() => {
            window.dispatchEvent(new CustomEvent('b2c_cases_updated', {
              detail: {
                caseNumber: resultData.case_number,
                priority: resultData.updated_priority,
                resolved: Boolean(resultData.case_resolved)
              }
            }));
          }).catch(() => {});
          if (resultData.case_number) {
            window.dispatchEvent(new CustomEvent('b2c_case_activities_updated', {
              detail: { caseNumber: resultData.case_number }
            }));
          }
        }

        const assistantMsg: ChatMessage = {
          id: `asst-${Date.now()}`,
          sender: 'assistant',
          text: resultData.ai_response || 'I received your message. Would you like me to update an existing case, run diagnostics, or connect you with a live engineer?',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          executionEngine: resultData.execution_engine,
          nowAssistStatus: resultData.now_assist_status,
          nowAssistMessage: resultData.now_assist_message,
          sourceBadge: resultData.source_badge,
          suggestedPrompts: Array.isArray(resultData.suggested_prompts) ? resultData.suggested_prompts : undefined,
          candidateAssets: resultData.candidate_assets,
          disambiguationActive: Boolean(resultData.disambiguation_active),
          focusedCaseNumber: resultData.focused_case_number || undefined,
          caseActions: Array.isArray(resultData.case_actions) ? resultData.case_actions : undefined,
          records: resultData.records,
          handoffTriggered: Boolean(resultData.handoff_triggered),
          handoffDetails: resultData.handoff_details,
          lastAction: resultData.last_action || undefined,
          hasOpenCase: resultData.has_open_case !== undefined ? Boolean(resultData.has_open_case) : undefined,
          deflectionOffered: Boolean(resultData.deflection_offered),
          deflectionResolved: isDeflectionResolved,
          deflectionCaseCreated: actionCaseNum
        };
        setMessages((prev) => [...prev, assistantMsg]);
      } else {
        const errorMsg: ChatMessage = {
          id: `asst-err-${Date.now()}`,
          sender: 'assistant',
          text: resultData.message || 'Unable to process your request at this moment.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isError: true,
          retryQuery: queryText
        };
        setMessages((prev) => [...prev, errorMsg]);
      }
    } catch (err: any) {
      console.error('[NowAssistChat] Error:', err);
      const errorMsg: ChatMessage = {
        id: `asst-err-${Date.now()}`,
        sender: 'assistant',
        text: 'Unable to connect to the telecom service assistant. Please check your network connection.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isError: true,
        retryQuery: queryText
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyMessage = (msgId: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedMsgId(msgId);
    setTimeout(() => setCopiedMsgId(null), 1800);
  };

  const handleScrollToLatest = () => {
    if (feedRef.current) {
      feedRef.current.scrollTo({ top: feedRef.current.scrollHeight, behavior: 'smooth' });
      setShowJumpToLatest(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !contextTriggerId || contextTriggerId === lastHandledTriggerRef.current) return;
    lastHandledTriggerRef.current = contextTriggerId;

    if (initialContext && (initialContext.caseNumber || (initialContext.caseNumbers && initialContext.caseNumbers.length > 0) || initialContext.serviceName)) {
      const { freshId, greeting } = resetChatSession(initialContext);

      if (isNowAssistMasterActive && initialContext.caseNumbers && initialContext.caseNumbers.length > 1) {
        const autoQuery = `Show active P1/P2 account cases: ${initialContext.caseNumbers.join(', ')}`;
        sendMessageInternal(autoQuery, {
          hideUserBubble: true,
          baseMessages: [greeting],
          overrideSessionId: freshId,
          overrideInteractionSysId: ''
        });
      } else if (initialContext.caseNumber && isNowAssistMasterActive) {
        const autoQuery = `Check live status and details for support case ${initialContext.caseNumber}`;
        sendMessageInternal(autoQuery, {
          hideUserBubble: true,
          baseMessages: [greeting],
          overrideSessionId: freshId,
          overrideInteractionSysId: ''
        });
      }
    }
  }, [isOpen, contextTriggerId, initialContext, isNowAssistMasterActive]);

  // Keep page-aware welcome banner, greeting, quick cards, and starter chips synced when no user conversation is active
  useEffect(() => {
    const hasExplicitInitialCtx = Boolean(
      initialContext?.caseNumber ||
      (initialContext?.caseNumbers && initialContext.caseNumbers.length > 0) ||
      initialContext?.serviceName
    );
    const hasUserMessages = messages.some((m) => m.sender === 'user');
    if (loading || sessionEnded || hasExplicitInitialCtx || hasUserMessages) return;

    setActiveContext(undefined);
    setMessages([getInitialGreeting(displayFirstName, undefined)]);
  }, [
    isOpen,
    activePage,
    selectedCase?.number,
    selectedCase?.short_description,
    selectedCase?.status,
    selectedCase?.priority,
    initialContext,
    resolvedAccountName,
    displayFirstName
  ]);

  const handleSend = (textToSend?: string) => {
    const queryText = (textToSend || input).trim();
    if (!queryText || loading || sessionEnded || !isNowAssistMasterActive) return;
    sendMessageInternal(queryText);
  };

  /**
   * Closes the active ServiceNow interaction (action: 'end_session') and reveals
   * the inline 1-5 star CSAT survey card inside the chat stream.
   */
  const handleEndSession = async () => {
    if (sessionEnded || loading) return;
    setSessionEnded(true);
    try {
      const { endpoint, userEmail, userName } = getEndpointAndAuth();
      await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          ...serviceNowAuthService.getAuthHeaders()
        },
        body: JSON.stringify({
          action: 'end_session',
          email: userEmail,
          user_name: userName,
          session_id: sessionIdRef.current,
          interaction_id: interactionSysId,
          enable_interaction_tracking: isInteractionTrackingActive
        })
      });
    } catch {
      // non-blocking UI close
    }
  };

  const handleSubmitCsat = async (score: number) => {
    setCsatRating(score);
    setCsatSubmitted(true);
    try {
      const { endpoint, userEmail, userName } = getEndpointAndAuth();
      await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          ...serviceNowAuthService.getAuthHeaders()
        },
        body: JSON.stringify({
          action: 'submit_csat',
          csat_score: score,
          email: userEmail,
          user_name: userName,
          session_id: sessionIdRef.current,
          interaction_id: interactionSysId,
          enable_interaction_tracking: isInteractionTrackingActive
        })
      });
    } catch {
      // non-blocking CSAT record
    }
  };

  const handleDownloadTranscript = () => {
    const headerLines = [
      `Personal Assistant — Conversation Transcript`,
      `Session ID: ${interactionNumber || sessionIdRef.current}`,
      `Customer: ${customerName || 'Enterprise User'}`,
      `Exported: ${new Date().toLocaleString()}`,
      `------------------------------------------------------------`,
      ''
    ];
    const bodyLines = messages.map((m) => {
      const who = m.sender === 'user' ? (displayFirstName || 'Customer') : 'Personal Assistant';
      return `[${m.timestamp}] ${who}:\n${m.text}\n`;
    });
    const content = [...headerLines, ...bodyLines].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `personal-assistant-transcript-${interactionNumber || 'session'}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const isHex32 = (v?: string) => /^[a-f0-9]{32}$/i.test(String(v || '').trim());

  const handleAssetSelect = (asset: CandidateAsset, msgId: string) => {
    const cleanId = !isHex32(asset.number) ? asset.number : asset.name;
    const cleanTitle = asset.name && asset.name !== cleanId ? asset.name : '';
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, selectedAsset: cleanId } : m))
    );
    const selectionPrompt = `Troubleshoot ${cleanId}${cleanTitle ? ` (${asset.phone ? asset.phone + ' - ' : ''}${cleanTitle})` : ''}`;
    handleSend(selectionPrompt);
  };

  const handleRecordClick = (rec: any) => {
    if (loading || sessionEnded || !isNowAssistMasterActive) return;
    const num = rec.number || '';
    if (!num) return;

    if (rec.record_type === 'case' || /^CS\d+/i.test(num)) {
      handleSend(`Show current status and details for case ${num}`);
    } else if (rec.record_type === 'order' || /^ORD/i.test(num)) {
      handleSend(`Check delivery status for order ${num}`);
    } else {
      handleSend(`Check health and diagnostics for ${num}`);
    }
  };

  const handleFeedback = async (msgId: string, type: 'up' | 'down') => {
    const targetMsg = messages.find((m) => m.id === msgId);
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, feedbackGiven: type } : m))
    );
    if (!isNowAssistMasterActive) return;
    try {
      const { endpoint, userEmail, userName } = getEndpointAndAuth();
      await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          ...serviceNowAuthService.getAuthHeaders()
        },
        body: JSON.stringify({
          action: 'submit_feedback',
          feedback_type: type,
          message_id: msgId,
          message_excerpt: targetMsg?.text ? targetMsg.text.substring(0, 200) : '',
          email: userEmail,
          user_name: userName,
          session_id: sessionIdRef.current,
          interaction_id: interactionSysId,
          enable_now_assist: isNowAssistMasterActive,
          enable_interaction_tracking: isInteractionTrackingActive
        })
      });
    } catch {
      // non-blocking micro-feedback persistence
    }
  };

  const handleDeflectionResolved = (msgId: string, hasOpenCase?: boolean) => {
    const selectedSvc =
      [...messages].reverse().find((m) => m.selectedAsset)?.selectedAsset ||
      activeContext?.serviceName ||
      'this service';
    if (hasOpenCase === false) {
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, deflectionOffered: false } : m))
      );
      handleSend(`Everything is working fine on ${selectedSvc}, no case needed`);
      return;
    }
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, deflectionResolved: true } : m))
    );
    handleSend('Yes, the diagnostic steps resolved my issue! Please log this self-service resolution.');
  };

  const handleDeflectionOpenCase = () => {
    const selectedSvc =
      [...messages].reverse().find((m) => m.selectedAsset)?.selectedAsset ||
      activeContext?.serviceName ||
      'this service';
    handleSend(`I still have an issue with ${selectedSvc} and want to open a support case`);
  };

  if (!isOpen) return null;

  // Dynamic context-aware quick prompts (uses latest backend suggestedPrompts when available)
  const latestAsstWithPrompts = [...messages].reverse().find((m) => m.sender === 'assistant' && m.suggestedPrompts && m.suggestedPrompts.length > 0);
  const quickPrompts = latestAsstWithPrompts?.suggestedPrompts
    ? latestAsstWithPrompts.suggestedPrompts
    : activeContext?.caseNumber
    ? [
        `Status of ${activeContext.caseNumber}`,
        `Add an update to ${activeContext.caseNumber}`,
        `Troubleshoot ${activeContext.serviceName || activeContext.caseNumber}`,
        'Speak to a live agent'
      ]
    : activeContext?.serviceName
    ? [
        `Troubleshoot ${activeContext.serviceName}`,
        'Summary of open cases',
        'Active WAN & Fiber circuits',
        'Speak to a live agent'
      ]
    : [
        ...pageConfig.chips
      ];

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="now-assist-dialog-title"
      className="fixed bottom-5 right-5 z-40 w-[calc(100vw-2rem)] sm:w-[440px] h-[min(620px,82vh)] bg-[#F5F6F8] rounded-2xl shadow-[0_20px_60px_-15px_rgba(3,45,66,0.45)] border border-[#D4DCE6] flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200"
    >
        
        {/* Polaris Header */}
        <div className="bg-[#032D42] px-3.5 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between gap-2 text-white shrink-0 border-b border-[#0D415A]">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div className="relative shrink-0">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-br from-[#4F52BD] via-[#6D4AFF] to-[#329393] flex items-center justify-center shadow-inner ring-2 ring-white/15">
                <Sparkles className="h-4 w-4 text-white" />
              </div>
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#032D42] ${
                  !isNowAssistMasterActive || sessionEnded ? 'bg-slate-400' : 'bg-[#62D84E]'
                }`}
                title={!isNowAssistMasterActive ? 'Disabled' : sessionEnded ? 'Session Ended' : 'Online'}
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap min-w-0">
                <h3 id="now-assist-dialog-title" className="font-bold text-sm tracking-tight text-white whitespace-nowrap">Personal Assistant</h3>
                <span className={`text-[10px] font-semibold border px-1.5 sm:px-2 py-0.5 rounded-full leading-none whitespace-nowrap shrink-0 ${
                  isNowAssistMasterActive
                    ? 'bg-[#62D84E]/15 text-[#7AE868] border-[#62D84E]/30'
                    : 'bg-slate-400/20 text-slate-200 border-slate-300/30'
                }`}>
                  {isNowAssistMasterActive ? 'Online' : 'Disabled'}
                </span>
              </div>
              <p
                className="text-[11px] text-slate-300/95 truncate mt-0.5"
                title={interactionNumber && isInteractionTrackingActive ? `ServiceNow Interaction Record: ${interactionNumber}` : undefined}
              >
                {!isNowAssistMasterActive
                  ? 'Disabled in Profile Preferences'
                  : sessionEnded
                  ? 'Conversation ended'
                  : interactionNumber && isInteractionTrackingActive
                  ? `Session ${interactionNumber} · Connected`
                  : 'Enterprise Telecom Assurance · Connected'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {messages.length > 1 && (
              <button
                type="button"
                onClick={handleDownloadTranscript}
                title="Download Conversation Transcript"
                className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition cursor-pointer"
              >
                <Download className="h-4 w-4" />
              </button>
            )}
            {!sessionEnded && messages.length > 1 && (
              <button
                type="button"
                onClick={handleEndSession}
                title="End Conversation & Rate"
                className="px-2 py-1 text-[11px] font-semibold text-slate-200 hover:text-white bg-white/10 hover:bg-rose-500/80 rounded-lg transition cursor-pointer mx-0.5"
              >
                End Chat
              </button>
            )}
            <button
              type="button"
              onClick={() => resetChatSession(undefined)}
              title="Start New Conversation"
              className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Close Window (Esc)"
              className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Active Ticket / Service / Page Context Strip */}
        <div className="bg-[#EDF2F7] border-b border-[#D8E1EB] px-4 py-2 flex items-center justify-between gap-2 text-[11px] shrink-0">
          <div className="flex items-center gap-2 min-w-0 text-[#032D42]">
            <FileText className="w-3.5 h-3.5 text-[#4F52BD] shrink-0" />
            <span className="font-semibold truncate">
              {activeContext && (activeContext.caseNumber || (activeContext.caseNumbers && activeContext.caseNumbers.length > 0) || activeContext.serviceName)
                ? (
                    <>
                      {activeContext.caseNumbers && activeContext.caseNumbers.length > 1
                        ? `${activeContext.caseNumbers.length} Active P1/P2 Account Cases`
                        : activeContext.caseNumber
                        ? `Ticket ${activeContext.caseNumber}`
                        : 'Service Context'}
                      {!(activeContext.caseNumbers && activeContext.caseNumbers.length > 1) && activeContext.serviceName
                        ? ` · ${String(activeContext.serviceName).replace(/^[a-f0-9]{32}:\s*/i, '').trim()}`
                        : ''}
                    </>
                  )
                : pageConfig.bannerText}
            </span>
          </div>
          {(activeContext?.status || (!(activeContext?.caseNumber || (activeContext?.caseNumbers && activeContext?.caseNumbers.length > 0) || activeContext?.serviceName) && pageConfig.statusBadge)) && (
            <span className="text-[10px] font-bold bg-white text-[#032D42] border border-[#CBD5E1] px-2 py-0.5 rounded-full shrink-0">
              {activeContext?.status || pageConfig.statusBadge}
            </span>
          )}
        </div>

        {/* Chat Stream Canvas */}
        <div
          ref={feedRef}
          onScroll={() => {
            if (!feedRef.current) return;
            const { scrollTop, scrollHeight, clientHeight } = feedRef.current;
            setShowJumpToLatest(scrollHeight - scrollTop - clientHeight > 120);
          }}
          className="relative flex-1 overflow-y-auto overflow-x-hidden px-3.5 sm:px-5 py-4 space-y-4 bg-[#F5F6F8]"
        >
          <div className="flex justify-center">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 bg-white border border-slate-200/80 px-3 py-0.5 rounded-full shadow-2xs">
              Today
            </span>
          </div>

          {messages.map((msg) => {
            const isUser = msg.sender === 'user';

            // Pagination & Filtering computation for msg.records
            const activeFilter = recordFilterByMsg[msg.id] || 'all';
            const allRecords = msg.records || [];
            const isCaseList = allRecords.some((r) => r.record_type === 'case' || /^CS\d+/i.test(r.number || ''));
            const isOrderList = allRecords.some((r) => r.record_type === 'order' || /^ORD/i.test(r.number || ''));
            const hasP1Cases = isCaseList && allRecords.some((r) => /\b1\b|p1|critical/i.test(String(r.priority || r.status || '')));

            const filteredRecords = activeFilter === 'p1'
              ? allRecords.filter((r) => /\b1\b|p1|critical/i.test(String(r.priority || r.status || '')))
              : allRecords;

            const currentLimit = visibleCountByMsg[msg.id] || 5;
            const visibleRecords = filteredRecords.slice(0, currentLimit);
            const remainingCount = Math.max(0, filteredRecords.length - visibleRecords.length);

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} w-full`}
              >
                <div className={`flex items-center gap-1.5 mb-1 px-1 ${isUser ? 'justify-end' : 'justify-start'}`}>
                  {!isUser && (
                    <span className="w-4 h-4 rounded-full bg-gradient-to-br from-[#4F52BD] to-[#7C3AED] flex items-center justify-center shrink-0">
                      <Sparkles className="w-2.5 h-2.5 text-white" />
                    </span>
                  )}
                  <span className="text-[11px] font-semibold text-slate-700">
                    {isUser ? (displayFirstName || 'You') : 'Personal Assistant'}
                  </span>
                  <span className="text-[11px] text-slate-600">· {msg.timestamp}</span>
                </div>

                <div
                  className={`max-w-[92%] sm:max-w-[85%] px-4 py-3 text-[13px] leading-relaxed transition-all break-words [overflow-wrap:anywhere] ${
                    isUser
                      ? 'bg-[#032D42] text-white rounded-2xl rounded-tr-xs shadow-xs'
                      : msg.isError
                      ? 'bg-rose-50 border border-rose-200 text-rose-950 rounded-2xl rounded-tl-xs shadow-[0_1px_2px_rgba(15,23,42,0.04)]'
                      : 'bg-white border border-[#E1E6ED] text-[#181C21] rounded-2xl rounded-tl-xs shadow-[0_1px_2px_rgba(15,23,42,0.04)]'
                  }`}
                >
                  {msg.isError && (
                    <div className="flex items-center gap-1.5 text-rose-700 font-bold text-xs mb-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Assistant Request Issue</span>
                    </div>
                  )}
                  {renderFormattedText(msg.text, isUser)}
                  {/* Quick-Operation Card Grid & Portal Quick Links rendered below the initial greeting */}
                  {!isUser && msg.id === 'greeting' && isNowAssistMasterActive && (
                    <div className="mt-3 pt-3 border-t border-slate-100 space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {pageConfig.quickCards.map((op) => {
                          const Icon = op.icon;
                          return (
                            <button
                              key={op.title}
                              type="button"
                              disabled={loading || sessionEnded}
                              onClick={() => handleSend(op.prompt)}
                              className="group flex items-start gap-2 p-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white hover:border-[#4F52BD]/45 hover:shadow-xs text-left transition cursor-pointer disabled:opacity-50"
                            >
                              <div className={`w-7 h-7 rounded-lg ${op.iconBg} flex items-center justify-center shrink-0 mt-0.5`}>
                                <Icon className="w-3.5 h-3.5" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold text-[#032D42] group-hover:text-[#4F52BD] leading-tight line-clamp-1">
                                  {op.title}
                                </div>
                                <div className="text-[11px] text-slate-500 leading-snug line-clamp-2 whitespace-normal mt-0.5">
                                  {op.subtitle}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {msg.isError && msg.retryQuery && !loading && (
                    <div className="mt-2.5 pt-2 border-t border-rose-200/80">
                      <button
                        type="button"
                        onClick={() => sendMessageInternal(msg.retryQuery!, { hideUserBubble: true })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[28px] rounded-lg bg-white border border-rose-300 hover:bg-rose-100 text-rose-800 text-[11px] font-semibold transition cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Retry</span>
                      </button>
                    </div>
                  )}

                  {/* Grounding Source Pill */}
                  {!isUser && msg.sourceBadge && (
                    <div className="mt-2 inline-flex items-center gap-1.5 text-[10px] font-medium text-[#4F52BD] bg-[#EEF2FF] border border-[#DCE3FC] px-2 py-0.5 rounded-full">
                      <ShieldCheck className="w-3 h-3" />
                      <span>Source: {msg.sourceBadge}</span>
                    </div>
                  )}

                  {/* Virtual Agent Interactive Asset Picker Cards (with clean Top-5 Pagination) */}
                  {!isUser && isInlineCardsActive && msg.candidateAssets && msg.candidateAssets.length > 0 && (() => {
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
                              key={asset.sys_id || asset.number}
                              type="button"
                              disabled={Boolean(msg.selectedAsset) || sessionEnded}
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
                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                  isSelected ? 'bg-[#4F52BD] text-white' : 'bg-[#F0F4F8] text-[#032D42] group-hover:bg-[#EEF2FF] group-hover:text-[#4F52BD]'
                                }`}>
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
                                  <div className="text-[11px] text-slate-500 truncate">
                                    {asset.phone ? `${asset.phone} · ` : ''}{asset.location}
                                  </div>
                                </div>
                              </div>
                              <ChevronRight className={`w-4 h-4 shrink-0 transition-transform ${
                                isSelected ? 'text-[#4F52BD]' : 'text-slate-300 group-hover:text-[#4F52BD] group-hover:translate-x-0.5'
                              }`} />
                            </button>
                          );
                        })}
                      </div>
                      {(remAssets > 0 || assetLimit > 5) && (
                        <div className="flex items-center gap-1.5 pt-0.5">
                          {remAssets > 0 && (
                            <button
                              type="button"
                              onClick={() => setVisibleCountByMsg((prev) => ({ ...prev, ['asset-' + msg.id]: assetLimit + 5 }))}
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
                    <div className="mt-3 p-3 rounded-xl bg-[#F8FAFC] border border-[#D5DCE4] space-y-2.5">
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
                        <span className="text-[10px] font-bold bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] px-2 py-0.5 rounded-full shrink-0">
                          Queue #{msg.handoffDetails.queue_position || 1}
                        </span>
                      </div>

                      {msg.handoffDetails.summary && (
                        <div className="p-2.5 rounded-lg bg-white border border-slate-200/80 text-[11.5px] text-slate-700 leading-relaxed">
                          <div className="font-bold text-[10px] uppercase tracking-wider text-[#4F52BD] mb-1 flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            Personal Assistant Chat Summary
                          </div>
                          {msg.handoffDetails.summary}
                        </div>
                      )}

                      <div className="text-[11px] text-slate-500 flex items-center justify-between">
                        <span className="truncate">{msg.handoffDetails.queue_name || 'Tier-2 NOC Queue'}</span>
                        <span className="flex items-center gap-1 shrink-0 font-medium text-slate-700">
                          <Clock className="w-3 h-3 text-slate-400" />
                          {msg.handoffDetails.estimated_wait || '< 2 mins'}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Paginated & Filterable Interactive Record Cards */}
                  {!isUser && isInlineCardsActive && allRecords.length > 0 && !msg.deflectionOffered && !msg.candidateAssets?.length && (
                    <div className="mt-3 pt-2.5 border-t border-slate-100 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                        <span className="font-semibold text-[#032D42]">
                          Showing {visibleRecords.length} of {filteredRecords.length}
                          {activeFilter === 'p1' ? ` P1 Critical (${allRecords.length} total)` : ` records`}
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

                      {/* Pagination Controls & Deep-Link Action */}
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
                  )}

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
                            onClick={() => handleSend(actLabel)}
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

                  {/* Micro-Feedback & Copy Bar */}
                  {!isUser && msg.id !== 'greeting' && (
                    <div className="mt-2 pt-1.5 border-t border-slate-100/80 flex items-center justify-between text-slate-600 gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg.id, msg.text)}
                          title="Copy response"
                          aria-label="Copy response"
                          className="inline-flex items-center gap-1 px-2 py-1 min-w-[28px] min-h-[28px] rounded-md hover:bg-slate-100 text-slate-600 hover:text-[#032D42] text-[11px] font-medium transition cursor-pointer"
                        >
                          {copiedMsgId === msg.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span className="text-emerald-700">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>

                      {isResponseFeedbackActive && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-slate-600">Helpful?</span>
                          {msg.feedbackGiven ? (
                            <span className="text-[11px] font-medium text-[#032D42] flex items-center gap-1 min-h-[28px]">
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                              Feedback recorded
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleFeedback(msg.id, 'up')}
                                title="Thumbs up"
                                aria-label="Thumbs up"
                                className="p-1.5 min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded-md hover:bg-slate-100 hover:text-[#032D42] text-slate-600 transition cursor-pointer"
                              >
                                <ThumbsUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleFeedback(msg.id, 'down')}
                                title="Thumbs down"
                                aria-label="Thumbs down"
                                className="p-1.5 min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded-md hover:bg-rose-50 hover:text-rose-600 text-slate-600 transition cursor-pointer"
                              >
                                <ThumbsDown className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {loading && (
            <div className="flex flex-col items-start">
              <div className="flex items-center gap-1.5 mb-1 px-1">
                <span className="w-4 h-4 rounded-full bg-gradient-to-br from-[#4F52BD] to-[#7C3AED] flex items-center justify-center">
                  <Sparkles className="w-2.5 h-2.5 text-white animate-spin" />
                </span>
                <span className="text-[11px] font-semibold text-slate-600">Personal Assistant</span>
              </div>
              <div className="px-4 py-2.5 bg-white border border-[#E1E6ED] rounded-2xl rounded-tl-xs shadow-2xs flex items-center gap-2">
                <div className="flex gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4F52BD] animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4F52BD] animate-bounce [animation-delay:0.15s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4F52BD] animate-bounce [animation-delay:0.3s]" />
                </div>
                <span className="text-xs text-slate-500 font-medium">
                  {(() => {
                    const lastUserText = [...messages].reverse().find((m) => m.sender === 'user')?.text?.toLowerCase() || '';
                    if (/subscription|service|circuit/i.test(lastUserText) && !/troubleshoot|slow|down|issue/i.test(lastUserText)) {
                      return 'Checking your subscriptions...';
                    }
                    if (/case|ticket|cs\d+/i.test(lastUserText)) {
                      return 'Loading open cases...';
                    }
                    if (/order|ord-/i.test(lastUserText)) {
                      return 'Checking order status...';
                    }
                    if (/troubleshoot|slow|down|issue|light|restart/i.test(lastUserText)) {
                      return 'Checking troubleshooting step...';
                    }
                    return 'Personal Assistant is checking your request...';
                  })()}
                </span>
              </div>
            </div>
          )}

          {/* Post-Chat CSAT Survey Card (Native Premium Chat Closure) */}
          {sessionEnded && (
            <div className="bg-white border border-[#D4DCE6] rounded-2xl p-4 shadow-xs text-center space-y-3 animate-in fade-in duration-200">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#032D42] bg-[#F0F4F8] px-3 py-1 rounded-full">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                <span>Session {interactionNumber ? `${interactionNumber} ` : ''}Closed</span>
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-xs text-slate-900">
                  {csatSubmitted ? 'Thank you for rating your experience!' : 'How satisfied were you with Personal Assistant today?'}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {csatSubmitted
                    ? `Your ${csatRating}/5 rating helps us improve enterprise support.`
                    : 'Tap a star below to share quick feedback.'}
                </p>
              </div>
              <div className="flex items-center justify-center gap-1.5">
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
                      className={`p-1.5 rounded-lg transition ${csatSubmitted ? 'cursor-default' : 'cursor-pointer hover:bg-amber-50'}`}
                      title={`Rate ${star} out of 5`}
                    >
                      <Star className={`w-5 h-5 ${active ? 'text-amber-400 fill-amber-400' : 'text-slate-300'}`} />
                    </button>
                  );
                })}
              </div>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => resetChatSession(undefined)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#032D42] hover:bg-[#0B4664] text-white text-xs font-semibold transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Start New Conversation</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Jump to Latest Scroll Pill */}
        {showJumpToLatest && (
          <div className="relative flex justify-center h-0 z-10">
            <button
              type="button"
              onClick={handleScrollToLatest}
              className="absolute -top-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#032D42] hover:bg-[#0B4664] text-white text-[11px] font-semibold shadow-lg border border-[#1E5370] transition cursor-pointer"
            >
              <ArrowDown className="w-3.5 h-3.5" />
              <span>Jump to latest</span>
            </button>
          </div>
        )}

        {/* Context-Aware Suggested Prompts */}
        {!sessionEnded && (
          <div className="px-3.5 sm:px-4 py-2 bg-white border-t border-[#E6EBF1] flex flex-nowrap sm:flex-wrap overflow-x-auto no-scrollbar items-center gap-1.5 shrink-0">
            {!isNowAssistMasterActive ? (
              <div className="w-full flex items-center justify-between gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-[11px] text-amber-900">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="truncate font-medium">Personal Assistant is currently disabled in Profile Preferences.</span>
                </div>
                {onNavigateToPage && (
                  <button
                    type="button"
                    onClick={() => onNavigateToPage('profile')}
                    className="font-bold text-[#032D42] hover:underline shrink-0 cursor-pointer"
                  >
                    Enable in Preferences
                  </button>
                )}
              </div>
            ) : (
              quickPrompts.map((prompt, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={loading || !isNowAssistMasterActive}
                  onClick={() => handleSend(prompt)}
                  className="text-[11px] bg-[#F5F7FA] hover:bg-[#EEF2FF] hover:text-[#3B4DF0] hover:border-[#C7D2FE] border border-[#DCE3EC] text-[#1E293B] px-2.5 py-1.5 min-h-[28px] rounded-full whitespace-nowrap transition cursor-pointer disabled:opacity-50 font-medium shrink-0"
                >
                  {prompt}
                </button>
              ))
            )}
          </div>
        )}

        {/* Composer Bar */}
        <form
          onSubmit={(e) => { e.preventDefault(); handleSend(); }}
          className="px-3.5 sm:px-4 pt-2.5 pb-2 bg-white border-t border-[#E6EBF1] shrink-0"
        >
          <div className={`flex items-end gap-2 border rounded-xl px-3 py-1.5 transition ${
            !isNowAssistMasterActive
              ? 'bg-slate-100 border-slate-200 opacity-75'
              : 'bg-[#F5F6F8] border-[#D4DCE6] focus-within:bg-white focus-within:border-[#0D9488] focus-within:ring-2 focus-within:ring-[#0D9488]/25'
          }`}>
            <textarea
              ref={textareaRef}
              rows={1}
              maxLength={2000}
              aria-label="Message Personal Assistant"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={
                !isNowAssistMasterActive
                  ? 'Personal Assistant is disabled in Preferences'
                  : sessionEnded
                  ? 'Conversation ended — Start New Conversation'
                  : 'Ask Personal Assistant... (Shift+Enter)'
              }
              disabled={loading || sessionEnded || !isNowAssistMasterActive}
              className="flex-1 min-w-0 bg-transparent py-1.5 text-[13px] leading-snug resize-none min-h-[30px] max-h-[120px] outline-none focus-visible:outline-none placeholder:text-slate-500 text-[#181C21] disabled:cursor-not-allowed"
            />
            <button
              type="submit"
              disabled={loading || sessionEnded || !isNowAssistMasterActive || !input.trim()}
              className="p-2 min-w-[32px] min-h-[32px] inline-flex items-center justify-center bg-[#032D42] hover:bg-[#0B4664] disabled:bg-slate-300 text-white rounded-lg transition cursor-pointer disabled:cursor-not-allowed shrink-0"
              aria-label="Send message"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-600 px-0.5">
            <span className="truncate flex-1 text-center">
              Personal Assistant AI can make mistakes. Verify critical network changes.
            </span>
            {input.length >= 1600 && (
              <span className={`font-mono text-[10.5px] shrink-0 ${input.length >= 1950 ? 'text-rose-700 font-bold' : 'text-slate-600'}`}>
                {input.length}/2000
              </span>
            )}
          </div>
        </form>

      </div>
  );
};

function isOrderRecPage(isOrderList: boolean): PageType {
  return isOrderList ? 'orders' : 'services';
}
