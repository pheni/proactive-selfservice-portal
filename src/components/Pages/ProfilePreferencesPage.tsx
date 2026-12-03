import React, { useState, useEffect } from 'react';
import { PageHeader, Card, Button } from '../UIPrimitives';
import { PortalData } from '../../types/portalTypes';
import { LogOut, Sparkles } from 'lucide-react';

interface ProfilePreferencesPageProps {
  portalData: PortalData;
  onNavigate: (page: any) => void;
  onLogout: () => void;
}

export const ProfilePreferencesPage: React.FC<ProfilePreferencesPageProps> = ({ portalData, onNavigate, onLogout }) => {
  const [nowAssistEnabled, setNowAssistEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('sn_feature_now_assist_enabled') !== 'false';
    }
    return true;
  });

  const [deflectionEnabled, setDeflectionEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('sn_feature_deflection_playbooks') !== 'false';
    }
    return true;
  });

  const [disambiguationEnabled, setDisambiguationEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('sn_feature_asset_disambiguation') !== 'false';
    }
    return true;
  });

  const [interactionTrackingEnabled, setInteractionTrackingEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('sn_feature_interaction_tracking') !== 'false';
    }
    return true;
  });

  const [liveAgentHandoffEnabled, setLiveAgentHandoffEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('sn_feature_live_agent_handoff') !== 'false';
    }
    return true;
  });

  const [inlineCardsEnabled, setInlineCardsEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('sn_feature_inline_cards') !== 'false';
    }
    return true;
  });

  const [responseFeedbackEnabled, setResponseFeedbackEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('sn_feature_response_feedback') !== 'false';
    }
    return true;
  });

  const [topicVaEnabled, setTopicVaEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('sn_feature_topic_va_enabled') === 'true';
    }
    return false;
  });

  const updateFeatureToggle = (key: string, val: boolean, setter: (v: boolean) => void) => {
    setter(val);
    if (typeof window !== 'undefined') {
      localStorage.setItem(key, String(val));
      window.dispatchEvent(new Event('storage'));
    }
  };

  const activeFeaturesCount = [
    deflectionEnabled,
    disambiguationEnabled,
    interactionTrackingEnabled,
    liveAgentHandoffEnabled,
    inlineCardsEnabled,
    responseFeedbackEnabled
  ].filter(Boolean).length;

  const aiPreferenceItems = [
    {
      id: 'deflection',
      key: 'sn_feature_deflection_playbooks',
      title: 'Self-Service Deflection Playbooks',
      desc: 'Offer intelligent equipment diagnostics & check active outages before opening tickets',
      enabled: deflectionEnabled,
      setter: setDeflectionEnabled
    },
    {
      id: 'disambiguation',
      key: 'sn_feature_asset_disambiguation',
      title: 'Dynamic Asset Disambiguation & Clarification',
      desc: 'Autonomously clarify multi-line SIMs, circuits, and voice trunks before proposing equipment diagnostics',
      enabled: disambiguationEnabled,
      setter: setDisambiguationEnabled
    },
    {
      id: 'interaction_tracking',
      key: 'sn_feature_interaction_tracking',
      title: 'Persistent Interaction Tracking (IMS Sessions)',
      desc: 'Automatically maintain persistent session IDs (IMSxxxxxxx) across chats, linking resolved diagnostics & support cases',
      enabled: interactionTrackingEnabled,
      setter: setInteractionTrackingEnabled
    },
    {
      id: 'live_agent_handoff',
      key: 'sn_feature_live_agent_handoff',
      title: 'Live Agent Handoff & GenAI Summary',
      desc: 'Route to Tier-2 NOC queue with autonomous conversational handoff summary when requesting a human agent',
      enabled: liveAgentHandoffEnabled,
      setter: setLiveAgentHandoffEnabled
    },
    {
      id: 'inline_cards',
      key: 'sn_feature_inline_cards',
      title: 'Inline Interactive Telecom Cards',
      desc: 'Render actionable visual cards and asset pickers for circuits, SIMs, and cases directly within the chat feed',
      enabled: inlineCardsEnabled,
      setter: setInlineCardsEnabled
    },
    {
      id: 'response_feedback',
      key: 'sn_feature_response_feedback',
      title: 'Response Quality Micro-Feedback (👍 / 👎)',
      desc: 'Enable thumbs up / down feedback buttons under each Personal Assistant response to track resolution quality',
      enabled: responseFeedbackEnabled,
      setter: setResponseFeedbackEnabled
    },
    {
      id: 'topic_va',
      key: 'sn_feature_topic_va_enabled',
      title: 'Topic-Based Virtual Agent (Top Menu Bar)',
      desc: 'Show the classic sys_cs_topic decision-tree diagnostic chat (B2C Selfcare Repair) in the top menu bar — OFF by default',
      enabled: topicVaEnabled,
      setter: setTopicVaEnabled
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Account"
        title="Profile and preferences"
        description="Manage customer profile, communication preferences and security."
      />

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr] items-start">
        <Card className="p-6 space-y-4">
          <h3 className="font-bold text-slate-900 text-base">Contact details</h3>
          <div className="space-y-3 text-xs">
            {[
              ["First name", portalData.customer.split(' ')[0] || "Goutam"],
              ["Last name", portalData.customer.split(' ').slice(1).join(' ') || "Hazra"],
              ["Email", portalData.email],
              ["Telephone", portalData.phone]
            ].map(([label, val]) => (
              <div key={label}>
                <label className="block text-slate-500 font-bold mb-1">{label}</label>
                <input
                  type="text"
                  readOnly
                  value={val}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-normal text-slate-900 outline-none"
                />
              </div>
            ))}
          </div>
        </Card>

        <div className="space-y-6">
          <Card className="p-6 space-y-3">
            <h3 className="font-bold text-slate-900 text-base">Communication preferences</h3>
            <div className="space-y-3 text-xs">
              {[
                ["Portal notifications", "ON"],
                ["Email updates", "ON"],
                ["SMS for major issues", "OFF"]
              ].map(([item, val]) => (
                <div key={item} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="font-medium text-slate-700">{item}</span>
                  <b className="font-bold text-teal-700">{val}</b>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-6 space-y-4 border-purple-100 shadow-xs">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Sparkles className={`w-4 h-4 ${nowAssistEnabled ? 'text-purple-600' : 'text-slate-400'}`} />
                <h3 className="font-bold text-slate-900 text-base">Personal Assistant AI Preferences</h3>
              </div>
              <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full transition-colors ${
                !nowAssistEnabled
                  ? 'bg-rose-100 text-rose-700'
                  : activeFeaturesCount > 0
                  ? 'bg-purple-100 text-purple-800'
                  : 'bg-slate-100 text-slate-600'
              }`}>
                {!nowAssistEnabled
                  ? 'ASSISTANT DISABLED'
                  : activeFeaturesCount === aiPreferenceItems.length
                  ? 'ALL ACTIVE (6/6)'
                  : `${activeFeaturesCount}/${aiPreferenceItems.length} ACTIVE`}
              </span>
            </div>
            
            <p className="text-xs text-slate-500 leading-relaxed">
              Configure intelligent telecom self-service diagnostic playbooks, interaction tracking, and AI triage behavior.
            </p>

            {/* Master Now Assist Switch */}
            <div className={`p-3.5 rounded-xl border transition-all flex items-center justify-between ${
              nowAssistEnabled
                ? 'bg-[#032D42]/5 border-[#032D42]/20 shadow-2xs'
                : 'bg-rose-50/70 border-rose-200'
            }`}>
              <div className="space-y-0.5 pr-3">
                <div className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                  Enable Personal Assistant
                  <span className={`w-2 h-2 rounded-full ${nowAssistEnabled ? 'bg-[#62D84E]' : 'bg-rose-400'}`} />
                </div>
                <div className="text-[11px] text-slate-600 leading-tight">
                  Master switch controlling Personal Assistant responses, auto-greeting on login, and automated case workflows
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Enable Personal Assistant"
                aria-checked={nowAssistEnabled}
                onClick={() => updateFeatureToggle('sn_feature_now_assist_enabled', !nowAssistEnabled, setNowAssistEnabled)}
                className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#092E4C] focus-visible:ring-offset-2 ${
                  nowAssistEnabled ? 'bg-[#032D42]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                    nowAssistEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className={`space-y-2.5 pt-1 transition-opacity ${!nowAssistEnabled ? 'opacity-55 pointer-events-none select-none' : ''}`}>
              {aiPreferenceItems.map((pref) => (
                <div
                  key={pref.id}
                  className={`p-3 rounded-xl border transition-all flex items-center justify-between ${
                    pref.enabled && nowAssistEnabled
                      ? 'bg-purple-50/40 border-purple-100/90 shadow-2xs' 
                      : 'bg-slate-50/60 border-slate-100 opacity-80'
                  }`}
                >
                  <div className="space-y-0.5 pr-3">
                    <div className="font-semibold text-xs text-slate-800 flex items-center gap-1.5">
                      {pref.title}
                      {pref.enabled && nowAssistEnabled && (
                        <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-pulse" />
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 leading-tight">
                      {pref.desc}
                    </div>
                  </div>
                  
                  <button
                    type="button"
                    role="switch"
                    aria-label={pref.title}
                    aria-checked={pref.enabled}
                    disabled={!nowAssistEnabled}
                    onClick={() => updateFeatureToggle(pref.key, !pref.enabled, pref.setter)}
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed ${
                      pref.enabled ? 'bg-purple-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                        pref.enabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-6 space-y-3">
            <h3 className="font-bold text-slate-900 text-base">Security & Session</h3>
            <Button variant="outline" className="w-full text-xs" onClick={() => onNavigate('security')}>
              View security and access activity
            </Button>
            <Button variant="outline" className="w-full text-xs text-rose-600 border-rose-200 hover:bg-rose-50 flex items-center justify-center gap-2" onClick={onLogout}>
              <LogOut className="h-4 w-4" />
              Log out of portal session
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
};
