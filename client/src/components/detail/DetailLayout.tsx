import React from 'react';

// Shared two-column layout for ticket and task detail pages (ClickUp-style):
// the work on the left, a conversation/activity panel pinned on the right.
export function DetailLayout({ main, panel }: { main: React.ReactNode; panel: React.ReactNode }) {
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[minmax(0,1fr)_26rem]">
      <div className="min-w-0 space-y-5">{main}</div>
      <aside className="xl:sticky xl:top-4 xl:h-[calc(100vh-9.5rem)] xl:self-start">{panel}</aside>
    </div>
  );
}

export function Section({
  title,
  icon,
  action,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-brand-700">
          {icon}
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

// Label + value rows laid out in two columns, like ClickUp's property block
export function PropertyGrid({ children }: { children: React.ReactNode }) {
  return <dl className="grid grid-cols-1 gap-x-10 gap-y-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">{children}</dl>;
}

export function Property({
  icon,
  label,
  children,
}: {
  icon?: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[2rem] min-w-0 items-center gap-3">
      <dt className="flex w-24 shrink-0 items-center gap-2 text-sm text-gray-500">
        {icon && <span className="text-gray-400">{icon}</span>}
        {label}
      </dt>
      <dd className="min-w-0 flex-1 text-sm text-gray-800">{children}</dd>
    </div>
  );
}
