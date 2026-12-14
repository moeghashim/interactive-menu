import type { ReactNode } from 'react';

type PattyCount = 'single' | 'double' | 'triple';
type CheeseOption = 'american' | 'swiss' | 'cheddar' | 'none';
type HeatLevel = 'mild' | 'medium' | 'spicy';
type BunStyle = 'brioche' | 'lettuce_wrap' | 'gluten_free';

const iconChoices: Record<string, string[]> = {
  patties: ['single', 'double', 'triple'],
  cheese: ['american', 'swiss', 'cheddar', 'none'],
  heat: ['mild', 'medium', 'spicy'],
  bun: ['brioche', 'lettuce_wrap', 'gluten_free'],
};

/** Whether every choice in this option group has a drawn icon */
export function hasOptionIcons(groupId: string, choiceIds: string[]): boolean {
  const known = iconChoices[groupId];
  return Boolean(known) && choiceIds.every((id) => known.includes(id));
}

export function OptionIcon({
  groupId,
  choiceId,
  active,
  highlighted,
}: { groupId: string; choiceId: string; active: boolean; highlighted?: boolean }): ReactNode {
  if (groupId === 'patties') return <PattyIcon count={choiceId as PattyCount} active={active} highlighted={highlighted} />;
  if (groupId === 'cheese') return <CheeseIcon option={choiceId as CheeseOption} active={active} highlighted={highlighted} />;
  if (groupId === 'heat') return <HeatIcon level={choiceId as HeatLevel} active={active} highlighted={highlighted} />;
  if (groupId === 'bun') return <BunIcon style={choiceId as BunStyle} active={active} highlighted={highlighted} />;
  return null;
}

interface IconProps {
  active: boolean;
  highlighted?: boolean;
  className?: string;
}

function getStrokeColor(active: boolean, highlighted?: boolean) {
  if (highlighted && active) return '#e5a438';
  if (active) return '#f6f0e6';
  return 'rgba(246, 240, 230, 0.24)';
}

export function PattyIcon({
  count,
  active,
  highlighted,
}: IconProps & { count: PattyCount }) {
  const stroke = getStrokeColor(active, highlighted);
  const layers = count === 'single' ? 1 : count === 'double' ? 2 : 3;
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="transition-transform duration-200"
    >
      {/* Top bun arc */}
      <path
        d="M5 10C5 6.8 8.1 5 12 5C15.9 5 19 6.8 19 10H5Z"
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Patty layers */}
      {Array.from({ length: layers }).map((_, i) => (
        <rect
          key={i}
          x="4.5"
          y={11.8 + i * 2.7}
          width="15"
          height="1.9"
          rx="0.95"
          fill={active ? stroke : 'none'}
          stroke={stroke}
          strokeWidth="1.2"
        />
      ))}
    </svg>
  );
}

export function CheeseIcon({
  option,
  active,
  highlighted,
}: IconProps & { option: CheeseOption }) {
  const stroke = getStrokeColor(active, highlighted);

  if (option === 'none') {
    return (
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="7.5" stroke={stroke} strokeWidth="1.6" />
        <path d="M6.8 17.2L17.2 6.8" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }

  if (option === 'swiss') {
    return (
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M4.5 17.5V10.5L15.5 6L19.5 10.5V17.5H4.5Z"
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <circle cx="9.5" cy="13.8" r="1.3" stroke={stroke} strokeWidth="1.3" />
        <circle cx="14.8" cy="12.2" r="1.5" stroke={stroke} strokeWidth="1.3" />
      </svg>
    );
  }

  if (option === 'cheddar') {
    return (
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M4.5 17.5L12 6.5L19.5 17.5H4.5Z"
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M8.5 14H15.5" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }

  // American melted slice
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect
        x="5"
        y="6.5"
        width="14"
        height="11"
        rx="2"
        stroke={stroke}
        strokeWidth="1.6"
      />
      <path d="M8.5 10.5H15.5M8.5 13.5H12.5" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function HeatIcon({
  level,
  active,
  highlighted,
}: IconProps & { level: HeatLevel }) {
  const stroke = getStrokeColor(active, highlighted);
  const count = level === 'mild' ? 1 : level === 'medium' ? 2 : 3;

  return (
    <svg width="20" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {count === 1 && (
        <path
          d="M12 5.5C12 5.5 16.5 9.6 16.5 13.8C16.5 16.4 14.5 18.5 12 18.5C9.5 18.5 7.5 16.4 7.5 13.8C7.5 11.4 9.1 9.1 10.5 7.7C10.5 9.1 11.4 9.7 12 9.7C12.7 8.4 12 5.5 12 5.5Z"
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      )}
      {count === 2 && (
        <>
          <path
            d="M8.5 7C8.5 7 11.5 10 11.5 13.5C11.5 15.5 10.2 17.5 8.5 17.5C6.8 17.5 5.5 15.5 5.5 13.5C5.5 10 8.5 7 8.5 7Z"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M15.5 6C15.5 6 18.5 9.5 18.5 13.5C18.5 15.8 17.2 17.5 15.5 17.5C13.8 17.5 12.5 15.8 12.5 13.5C12.5 9.5 15.5 6 15.5 6Z"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </>
      )}
      {count === 3 && (
        <>
          <path
            d="M6.5 9.5C6.5 9.5 8.5 11.8 8.5 14.3C8.5 15.9 7.6 17.2 6.5 17.2C5.4 17.2 4.5 15.9 4.5 14.3C4.5 11.8 6.5 9.5 6.5 9.5Z"
            stroke={stroke}
            strokeWidth="1.45"
            strokeLinejoin="round"
          />
          <path
            d="M12 5.5C12 5.5 14.5 9 14.5 13.5C14.5 15.8 13.4 17.5 12 17.5C10.6 17.5 9.5 15.8 9.5 13.5C9.5 9 12 5.5 12 5.5Z"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M17.5 9.5C17.5 9.5 19.5 11.8 19.5 14.3C19.5 15.9 18.6 17.2 17.5 17.2C16.4 17.2 15.5 15.9 15.5 14.3C15.5 11.8 17.5 9.5 17.5 9.5Z"
            stroke={stroke}
            strokeWidth="1.45"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}

export function BunIcon({
  style,
  active,
  highlighted,
}: IconProps & { style: BunStyle }) {
  const stroke = getStrokeColor(active, highlighted);

  if (style === 'lettuce_wrap') {
    return (
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M6 17.5C6 10.5 11 5.5 18.5 5.5C18.5 13 13.5 18 6 17.5Z"
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M6 17.5L13.5 10" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (style === 'gluten_free') {
    return (
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4.5" y="6.5" width="15" height="11" rx="3" stroke={stroke} strokeWidth="1.5" />
        <text
          x="12"
          y="14.5"
          textAnchor="middle"
          fill={stroke}
          fontSize="7.5"
          fontWeight="600"
          fontFamily="JetBrains Mono, monospace"
        >
          GF
        </text>
      </svg>
    );
  }

  // Brioche bun
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4.5 13.5C4.5 9.2 7.8 6.5 12 6.5C16.2 6.5 19.5 9.2 19.5 13.5H4.5Z"
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M5 16.5H19"
        stroke={stroke}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
