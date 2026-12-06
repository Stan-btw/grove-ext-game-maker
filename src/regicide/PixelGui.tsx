import React from 'react';

const BAR_A = { w: 95, h: 17 };
const FILL_H = 6;

function DarkBar({
  barUrl,
  value,
  max,
  scale = 1,
  w,
  h,
  fillColor,
  flip = false,
}: {
  barUrl: string;
  value: number;
  max: number;
  scale?: number;
  w: number;
  h: number;
  fillColor: string;
  flip?: boolean;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const width = w * scale;
  const height = h * scale;
  const fillHeight = FILL_H * scale;
  const fillY = (height - fillHeight) / 2;
  return (
    <div className="relative" style={{ width, height, imageRendering: 'pixelated' }}>
      <div
        className="absolute"
        style={{
          left: 0,
          top: fillY,
          width: `${pct * 100}%`,
          height: fillHeight,
          backgroundColor: fillColor,
        }}
      />
      <img
        src={barUrl}
        className="absolute inset-0 pointer-events-none"
        style={{
          width,
          height,
          imageRendering: 'pixelated',
          transform: flip ? 'scaleY(-1)' : undefined,
        }}
        alt=""
      />
    </div>
  );
}

export default function PixelHud({
  healthBarUrl,
  manaBarUrl,
  health,
  maxHealth,
  mana,
  maxMana,
}: {
  healthBarUrl: string;
  manaBarUrl: string;
  health: number;
  maxHealth: number;
  mana: number;
  maxMana: number;
}) {
  return (
    <div className="absolute inset-x-0 bottom-3 px-3 pointer-events-none z-10">
      <div className="flex flex-col gap-1.5 items-start">
        <DarkBar
          barUrl={healthBarUrl}
          value={health}
          max={maxHealth}
          scale={2}
          w={BAR_A.w}
          h={BAR_A.h}
          fillColor="#d6314f"
        />
        <DarkBar
          barUrl={manaBarUrl}
          value={mana}
          max={maxMana}
          scale={2}
          w={BAR_A.w}
          h={BAR_A.h}
          fillColor="#2b6cdf"
          flip
        />
      </div>
    </div>
  );
}
