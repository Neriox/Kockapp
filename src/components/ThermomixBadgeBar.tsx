import React from "react";
import { Timer, Thermometer, RotateCcw, Gauge, Sparkles } from "lucide-react";
import type { ThermomixSettings } from "@/types/cookbook";
import { formatThermomixTime } from "@/lib/scaling";
import { cn } from "@/lib/cn";

interface ThermomixBadgeBarProps {
  settings: ThermomixSettings | null;
  large?: boolean;
  className?: string;
}

export function ThermomixBadgeBar({
  settings,
  large = false,
  className,
}: ThermomixBadgeBarProps) {
  if (!settings) return null;

  const hasContent =
    (settings.time_sec !== null && settings.time_sec !== undefined && settings.time_sec > 0) ||
    Boolean(settings.temp) ||
    Boolean(settings.reverse) ||
    Boolean(settings.speed) ||
    Boolean(settings.mode);

  if (!hasContent) return null;

  const badgeClass = cn(
    "inline-flex items-center gap-1.5 rounded-xl font-semibold border border-[#2E6F4E]/20 bg-[var(--tm-sage-soft)] text-[var(--tm-sage)] tabular-nums",
    large ? "px-3.5 py-2 text-base" : "px-2.5 py-1 text-xs sm:text-sm"
  );

  return (
    <div
      className={cn("flex flex-wrap items-center gap-2", className)}
      aria-label="Thermomix-Einstellungen"
    >
      {settings.time_sec !== null && settings.time_sec !== undefined && settings.time_sec > 0 && (
        <span className={badgeClass}>
          <Timer className={large ? "w-4 h-4" : "w-3.5 h-3.5"} aria-hidden="true" />
          <span>{formatThermomixTime(settings.time_sec)}</span>
        </span>
      )}
      {settings.temp && (
        <span className={badgeClass}>
          <Thermometer className={large ? "w-4 h-4" : "w-3.5 h-3.5"} aria-hidden="true" />
          <span>{settings.temp}</span>
        </span>
      )}
      {settings.reverse && (
        <span className={badgeClass}>
          <RotateCcw className={large ? "w-4 h-4" : "w-3.5 h-3.5"} aria-hidden="true" />
          <span>Linkslauf</span>
        </span>
      )}
      {settings.speed && (
        <span className={badgeClass}>
          <Gauge className={large ? "w-4 h-4" : "w-3.5 h-3.5"} aria-hidden="true" />
          <span>
            {/^stufe/i.test(settings.speed) ||
            /sanft|teig|turbo/i.test(settings.speed)
              ? settings.speed
              : `Stufe ${settings.speed}`}
          </span>
        </span>
      )}
      {settings.mode && !settings.speed?.toLowerCase().includes(settings.mode.toLowerCase()) && (
        <span className={badgeClass}>
          <Sparkles className={large ? "w-4 h-4" : "w-3.5 h-3.5"} aria-hidden="true" />
          <span>{settings.mode}</span>
        </span>
      )}
    </div>
  );
}
