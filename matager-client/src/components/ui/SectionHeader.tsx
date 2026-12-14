import React from "react";

export interface SectionHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  badge,
  action,
  className = "",
}) => {
  return (
    <div className={`flex flex-wrap justify-between items-end gap-3 mb-4 ${className}`}>
      <div className="flex items-start gap-2.5 min-w-0">
        {badge}
        <div className="min-w-0">
          <h3 className="text-[14px] font-semibold font-heading text-[var(--color-text-primary)] tracking-[-0.015em]">
            {title}
          </h3>
          {subtitle && (
            <p className="text-[11px] font-subtitle text-[var(--color-text-muted)] mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
    </div>
  );
};
