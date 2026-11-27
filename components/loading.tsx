// specs/15 §7 (D-088): skeleton of the app shown until browser state is read; no store access here.
const Bar = ({ className }: { className: string }) => <div aria-hidden className={`rounded-[6px] bg-border ${className}`} />;

export function AppLoading() {
  return (
    <div data-testid="app-loading" role="status" aria-live="polite" className="flex min-h-screen motion-safe:animate-pulse">
      <span className="sr-only">Loading the demo workspace</span>
      <div aria-hidden className="sticky top-0 flex h-screen w-[68px] shrink-0 flex-col gap-3 border-r border-sidebar-active bg-sidebar px-3 py-4 lg:w-[240px]">
        <div className="flex items-center gap-2">
          <div className="size-9 shrink-0 rounded-[8px] bg-sidebar-active" />
          <div className="hidden flex-1 space-y-1.5 lg:block"><div className="h-3 w-28 rounded bg-sidebar-active" /><div className="h-2.5 w-36 rounded bg-sidebar-active/70" /></div>
        </div>
        <div className="mt-4 space-y-2">
          {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-8 rounded-[6px] bg-sidebar-active/60" />)}
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div aria-hidden className="flex h-[57px] items-center gap-3 border-b border-border bg-surface px-6">
          <Bar className="h-4 w-28" /><div className="flex-1" /><Bar className="h-8 w-56" /><div className="h-8 w-24 rounded-[6px] bg-signal/30" /><Bar className="h-8 w-20" />
        </div>
        <div aria-hidden className="mx-auto w-full max-w-[1400px] space-y-5 px-6 py-6">
          <div className="space-y-2"><Bar className="h-7 w-64" /><Bar className="h-3.5 w-96 max-w-full" /></div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
            {Array.from({ length: 7 }, (_, i) => (
              <div key={i} className="space-y-2 rounded-[8px] border border-border bg-surface p-3"><Bar className="h-3 w-20" /><Bar className="h-6 w-10" /></div>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {[0, 1].map((k) => (
              <div key={k} className="space-y-3 rounded-[8px] border border-border bg-surface p-4">
                <Bar className="h-4 w-40" />
                {Array.from({ length: 4 }, (_, i) => <div key={i} className="space-y-1.5 border-t border-border pt-3"><Bar className="h-3.5 w-3/4" /><Bar className="h-3 w-1/3" /></div>)}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
