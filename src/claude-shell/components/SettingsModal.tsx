import React, { useState } from 'react';
import {
  X,
  Sliders,
  Palette,
  Plug,
  Paintbrush,
  Shield,
  BarChart3,
  CreditCard,
  Key,
  Sun,
  Moon,
  Check,
  Sparkles,
} from 'lucide-react';
import { ThemeMode, UserProfile } from '../types';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: string;
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
  user: UserProfile;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'general',
  theme,
  onThemeChange,
  user,
}) => {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [aspectDefault, setAspectDefault] = useState('9:16');
  const [brandColor, setBrandColor] = useState('#D97757');
  const [autoApproveStock, setAutoApproveStock] = useState(true);
  const [reviewRenderCuts, setReviewRenderCuts] = useState(true);

  if (!isOpen) return null;

  const tabs = [
    { id: 'general', label: 'General', icon: <Sliders size={14} strokeWidth={1.75} /> },
    { id: 'appearance', label: 'Appearance', icon: <Palette size={14} strokeWidth={1.75} /> },
    { id: 'brand_kit', label: 'Brand kit', icon: <Paintbrush size={14} strokeWidth={1.75} /> },
    { id: 'integrations', label: 'Integrations', icon: <Plug size={14} strokeWidth={1.75} /> },
    { id: 'permissions', label: 'Render policy', icon: <Shield size={14} strokeWidth={1.75} /> },
    { id: 'usage', label: 'Usage & Quota', icon: <BarChart3 size={14} strokeWidth={1.75} /> },
    { id: 'billing', label: 'Subscription', icon: <CreditCard size={14} strokeWidth={1.75} /> },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn select-none">
      <div
        className="w-full max-w-3xl h-[560px] rounded-2xl overflow-hidden shadow-2xl flex flex-col border border-[var(--cc-border-strong)]"
        style={{ backgroundColor: 'var(--cc-card)' }}
      >
        {/* Header */}
        <div className="h-12 px-5 flex items-center justify-between claude-hairline-b bg-[var(--cc-sidebar)] shrink-0">
          <span className="font-semibold text-[14.5px] text-[var(--cc-text)]">
            Studio Preferences & Brand Settings
          </span>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-card)] transition-colors"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        {/* Body with left navigation */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left Nav */}
          <div className="w-52 claude-hairline-r bg-[var(--cc-sidebar)] p-2 space-y-0.5 overflow-y-auto claude-scroll shrink-0">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors text-left ${
                    isActive
                      ? 'bg-[var(--cc-card)] text-[var(--cc-accent)] font-semibold shadow-xs'
                      : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-card)]/40'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Right Tab Content */}
          <div className="flex-1 p-6 overflow-y-auto claude-scroll text-[13.5px] leading-relaxed">
            {/* General Tab */}
            {activeTab === 'general' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-[16px] font-semibold text-[var(--cc-text)]">
                    Creator Profile
                  </h3>
                  <p className="text-[12.5px] text-[var(--cc-muted)] mt-1">
                    Manage your account details and social motion channels.
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-[12px] font-medium text-[var(--cc-muted)] mb-1">
                      Creator / Brand Name
                    </label>
                    <input
                      type="text"
                      defaultValue={user.name}
                      className="w-full max-w-sm px-3 py-1.5 rounded-lg bg-[var(--cc-sidebar)] border border-[var(--cc-border)] text-[var(--cc-text)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[var(--cc-muted)] mb-1">
                      Account Email
                    </label>
                    <input
                      type="email"
                      defaultValue={user.email}
                      disabled
                      className="w-full max-w-sm px-3 py-1.5 rounded-lg bg-[var(--cc-sidebar)]/50 border border-[var(--cc-border)] text-[var(--cc-muted)]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Appearance Tab */}
            {activeTab === 'appearance' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-[16px] font-semibold text-[var(--cc-text)]">Studio Theme</h3>
                  <p className="text-[12.5px] text-[var(--cc-muted)] mt-1">
                    Select your preferred interface color theme.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 max-w-md">
                  <button
                    onClick={() => onThemeChange('dark')}
                    className={`p-3.5 rounded-xl border flex items-center justify-between transition-all ${
                      theme === 'dark'
                        ? 'border-[var(--cc-accent)] bg-[var(--cc-accent-subtle)] font-medium text-[var(--cc-text)]'
                        : 'border-[var(--cc-border)] hover:bg-[var(--cc-sidebar)] text-[var(--cc-muted)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Moon size={16} strokeWidth={1.75} />
                      <span>Dark Theme (Default)</span>
                    </div>
                    {theme === 'dark' && (
                      <Check size={14} strokeWidth={2} style={{ color: 'var(--cc-accent)' }} />
                    )}
                  </button>

                  <button
                    onClick={() => onThemeChange('light')}
                    className={`p-3.5 rounded-xl border flex items-center justify-between transition-all ${
                      theme === 'light'
                        ? 'border-[var(--cc-accent)] bg-[var(--cc-accent-subtle)] font-medium text-[var(--cc-text)]'
                        : 'border-[var(--cc-border)] hover:bg-[var(--cc-sidebar)] text-[var(--cc-muted)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Sun size={16} strokeWidth={1.75} />
                      <span>Light Theme</span>
                    </div>
                    {theme === 'light' && (
                      <Check size={14} strokeWidth={2} style={{ color: 'var(--cc-accent)' }} />
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Brand Kit Tab */}
            {activeTab === 'brand_kit' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-[16px] font-semibold text-[var(--cc-text)]">
                    Brand Kit
                  </h3>
                  <p className="text-[12.5px] text-[var(--cc-muted)] mt-1">
                    Presets for brand colors, watermark logos, and kinetic font styles.
                  </p>
                </div>

                <div className="space-y-4 max-w-md">
                  <div>
                    <label className="block text-[12px] font-medium text-[var(--cc-muted)] mb-1">
                      Primary Accent Color
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={brandColor}
                        onChange={(e) => setBrandColor(e.target.value)}
                        className="w-8 h-8 rounded border border-[var(--cc-border)] cursor-pointer"
                      />
                      <span className="font-mono text-[13px]">{brandColor}</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[12px] font-medium text-[var(--cc-muted)] mb-1">
                      Default Social Format
                    </label>
                    <select
                      value={aspectDefault}
                      onChange={(e) => setAspectDefault(e.target.value)}
                      className="px-3 py-1.5 rounded-lg bg-[var(--cc-sidebar)] border border-[var(--cc-border)] text-[var(--cc-text)] text-[13px]"
                    >
                      <option value="9:16">9:16 (Instagram Reels / TikTok / YouTube Shorts)</option>
                      <option value="1:1">1:1 (Square Carousel & Feed)</option>
                      <option value="16:9">16:9 (Landscape HD / YouTube)</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* Integrations Tab */}
            {activeTab === 'integrations' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-[16px] font-semibold text-[var(--cc-text)]">
                    Publishing Integrations
                  </h3>
                  <p className="text-[12.5px] text-[var(--cc-muted)] mt-1">
                    Connect your creator channels to publish rendered reels directly.
                  </p>
                </div>

                <div className="space-y-2.5">
                  {[
                    { name: 'Instagram Creator Account', desc: 'Direct export to Instagram Reels & Carousels', connected: true },
                    { name: 'TikTok Creator Portal', desc: 'Sync videos directly with TikTok music library', connected: true },
                    { name: 'YouTube Studio', desc: 'Publish high-resolution YouTube Shorts with custom thumbnails', connected: false },
                    { name: 'Dropbox / Google Drive', desc: 'Auto-backup rendered 4K master ProRes videos', connected: false },
                  ].map((c) => (
                    <div
                      key={c.name}
                      className="p-3.5 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] flex items-center justify-between"
                    >
                      <div>
                        <div className="font-medium text-[13.5px] text-[var(--cc-text)]">{c.name}</div>
                        <div className="text-[12px] text-[var(--cc-muted)]">{c.desc}</div>
                      </div>
                      <button
                        className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors ${
                          c.connected
                            ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                            : 'bg-[var(--cc-card)] border border-[var(--cc-border)] text-[var(--cc-text)] hover:bg-[var(--cc-card-hover)]'
                        }`}
                      >
                        {c.connected ? 'Connected' : 'Connect'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Permissions Tab */}
            {activeTab === 'permissions' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-[16px] font-semibold text-[var(--cc-text)]">
                    Render & Media Policy
                  </h3>
                  <p className="text-[12.5px] text-[var(--cc-muted)] mt-1">
                    Control automated stock footage loading and hardware render approvals.
                  </p>
                </div>

                <div className="space-y-3">
                  <label className="flex items-start gap-3 p-3 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoApproveStock}
                      onChange={(e) => setAutoApproveStock(e.target.checked)}
                      className="mt-1"
                    />
                    <div>
                      <div className="font-medium text-[13.5px]">Auto-select stock footage & music</div>
                      <div className="text-[12px] text-[var(--cc-muted)]">
                        Allow FRAMORA to match 4K royalty-free clips based on prompt sentiment.
                      </div>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 p-3 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reviewRenderCuts}
                      onChange={(e) => setReviewRenderCuts(e.target.checked)}
                      className="mt-1"
                    />
                    <div>
                      <div className="font-medium text-[13.5px]">Review each scene before final 60fps export</div>
                      <div className="text-[12px] text-[var(--cc-muted)]">
                        Prompts for confirmation before running heavy GPU motion blur passes.
                      </div>
                    </div>
                  </label>
                </div>
              </div>
            )}

            {/* Usage & Quota / Subscription Tab */}
            {['usage', 'billing'].includes(activeTab) && (
              <div className="py-8 text-center text-[var(--cc-muted)] space-y-2">
                <BarChart3 size={28} strokeWidth={1.75} className="mx-auto opacity-50 text-[var(--cc-accent)]" />
                <div className="font-medium text-[var(--cc-text)] capitalize">
                  {activeTab === 'usage' ? 'Monthly Render Usage' : 'Creator Pro Subscription'}
                </div>
                <p className="text-[12px] max-w-sm mx-auto">
                  Your plan includes 1,000 video render seconds per month with 60fps ProRes exports.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="h-12 px-5 flex items-center justify-end claude-hairline-t bg-[var(--cc-sidebar)] shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-[13px] font-medium text-white shadow-xs transition-colors btn-primary-sheen"
            style={{ backgroundColor: 'var(--cc-accent)' }}
          >
            Save preferences
          </button>
        </div>
      </div>
    </div>
  );
};
