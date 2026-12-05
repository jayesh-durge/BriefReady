export function Footer() {
  return (
    <footer className="border-t border-slate-900/10 bg-[#F7F6F2]/90 py-10 transition-colors dark:border-white/[0.06] dark:bg-[#0A0B0E]/90">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6 lg:px-8 dark:text-[#6B7280]">
        <div>
          <span className="font-medium text-slate-800 dark:text-[#D1D5DB]">BriefReady Live</span> ·
          Team Epoch Zero (Keshava Kathane, Jayesh Durge, Kamal Hariramani)
        </div>
        <div className="font-mono text-[11px]">
          M1 Frontend Preview · Human-in-the-Loop Scope Verification
        </div>
      </div>
    </footer>
  );
}
