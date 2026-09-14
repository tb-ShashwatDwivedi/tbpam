import React from "react";

const SessionHydrationOverlay = () => (
  <div
    className="fixed inset-0 z-[10000] flex flex-col items-center justify-center bg-gray-900/85 backdrop-blur-sm"
    role="status"
    aria-live="polite"
    aria-busy="true"
  >
    <div className="flex flex-col items-center max-w-md px-6 text-center">
      <div className="h-12 w-12 animate-spin rounded-full border-2 border-blue-400 border-t-transparent" />
      <h2 className="mt-6 text-lg font-semibold text-white">
        Setting up your session
      </h2>

      <p className="text-xs text-slate-400">Please wait while we verify your session.</p>

    </div>
  </div>
);

export default SessionHydrationOverlay;
