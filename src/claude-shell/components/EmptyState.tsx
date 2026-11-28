import React from 'react';
import { FramoraLogo } from './Logo';
import { Film, Type, Wand2, Mic, Sparkles } from 'lucide-react';

interface EmptyStateProps {
  onSelectSuggestion: (text: string) => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ onSelectSuggestion }) => {
  const suggestions = [
    {
      id: 'promo',
      title: 'Product promo reel',
      desc: 'High-energy 9:16 reel with kinetic text & bass-drop cut sync',
      prompt: 'Create a high-energy 9:16 Instagram Reel promoting a premium product launch. Include an arresting hook in the first 2 seconds, kinetic typography captions with bold terracotta highlights, and beat-synced cuts.',
      icon: <Film size={15} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />,
    },
    {
      id: 'kinetic',
      title: 'Kinetic text intro',
      desc: 'Bold animated typography teaser with rhythmic cut pacing',
      prompt: 'Generate a dynamic kinetic typography video intro for a social teaser. High contrast, warm terracotta highlights, rhythmic transitions on every audio beat, and smooth camera zooms.',
      icon: <Type size={15} strokeWidth={1.75} className="text-amber-400" />,
    },
    {
      id: 'logo',
      title: 'Logo reveal',
      desc: 'Minimalist 3D particle dissolve and sound design outro',
      prompt: 'Direct an elegant 15-second logo reveal animation with ambient 3D depth, particle dissolve effects, and a subtle cinematic sound design impact.',
      icon: <Wand2 size={15} strokeWidth={1.75} className="text-purple-400" />,
    },
    {
      id: 'podcast',
      title: 'Podcast clip with captions',
      desc: 'Audiogram waveform with auto-highlighted animated subtitles',
      prompt: 'Format a 60-second podcast soundbite into a viral Shorts/Reel video. Include an animated soundwave visualizer, center-aligned dynamic word-by-word captions, and background blur.',
      icon: <Mic size={15} strokeWidth={1.75} className="text-emerald-400" />,
    },
  ];

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 max-w-[768px] mx-auto w-full select-none text-center">
      {/* Centered logo mark with soft glowing pulse */}
      <div className="mb-4 animate-empty-logo-glow cursor-pointer">
        <FramoraLogo size={42} showText={false} animate={false} />
      </div>

      {/* Greeting Heading in Creator Language */}
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--cc-text)] mb-2">
        What should we animate today?
      </h1>
      <p className="text-[14px] text-[var(--cc-muted)] max-w-md mb-8 leading-relaxed">
        FRAMORA directs scene pacing, generates kinetic captions, beat-syncs audio cuts, and renders studio-quality social motion videos.
      </p>

      {/* Suggestion Chips */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-[620px] mb-8">
        {suggestions.map((item) => (
          <button
            key={item.id}
            onClick={() => onSelectSuggestion(item.prompt)}
            className="flex items-start gap-3 p-3 rounded-xl text-left border border-[var(--cc-border)] bg-[var(--cc-card)] hover:border-[var(--cc-accent)] hover:bg-[var(--cc-card-hover)] hover:-translate-y-0.5 hover:shadow-xs transition-all duration-200 group shadow-xs relative overflow-hidden"
          >
            <div className="mt-0.5 p-1.5 rounded-lg bg-[var(--cc-page)] border border-[var(--cc-border)] shrink-0 transition-transform group-hover:scale-110">
              {item.icon}
            </div>
            <div className="min-w-0">
              <div className="font-medium text-[13.5px] text-[var(--cc-text)] group-hover:text-[var(--cc-accent)] transition-colors flex items-center gap-1.5">
                <span>{item.title}</span>
                <Sparkles
                  size={11}
                  strokeWidth={1.75}
                  className="opacity-0 group-hover:opacity-100 transition-opacity text-[var(--cc-accent)]"
                />
              </div>
              <div className="text-[12px] text-[var(--cc-muted)] line-clamp-1 mt-0.5">
                {item.desc}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
