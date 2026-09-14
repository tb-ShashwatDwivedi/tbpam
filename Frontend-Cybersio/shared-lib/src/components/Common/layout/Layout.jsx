import React, { useEffect, useState } from "react";
import Sidebar from "./Sidebar";
import Header from "./Header";
import { RealmProvider } from "../../../context/RealmContext";
import { fetchConfig, parseConfiguration } from "../../../config";

const Bot = React.lazy(() =>
  import(/* webpackIgnore: true */ "@tb/chatBot-ui").then((module) => ({
    default: module.Bot,
  }))
);

export default function Layout({
  children,
  navigation,
  onNavigate,
  currentPath,
  onLogout,
  toolName,
  userRole,
  addTeam,
  teams,
  onTeamSelect,
  onAddTeam,
  showVersionsFooter = false,
  version,
  isOverlay = false,
}) {
  const [isChatBot, setIsChatBot] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

  const parsedConfigData = async () => {
    try {
      const configData = await fetchConfig();
      const products = parseConfiguration(configData, []);
      const chatBotObj = Array.isArray(products)
        ? products.find(
            (item) => item.chatBot !== undefined || item.chatbot !== undefined
          )
        : undefined;
      setIsChatBot(
        chatBotObj?.chatBot === "1" || chatBotObj?.chatbot === "1"
      );
    } catch (error) {
      console.error("Error parsing config data:", error);
    }
  };

  useEffect(() => {
    parsedConfigData();
  }, []);

  useEffect(() => {
    setIsMobileNavOpen(false);
  }, [currentPath]);

  const closeMobileNav = () => setIsMobileNavOpen(false);

  return (
    <RealmProvider>
      <div
        className="rp-container flex bg-gray-50 dark:bg-gray-900"
        id="layout-container"
      >
        {isMobileNavOpen && (
          <button
            type="button"
            data-testid="layout-backdrop"
            className="rp-backdrop"
            aria-label="Close navigation"
            onClick={closeMobileNav}
          />
        )}
        <Sidebar
          toolName={toolName || "tbPAM"}
          navigation={navigation || []}
          onNavigate={onNavigate}
          currentPath={currentPath}
          userRole={userRole}
          addTeam={addTeam}
          teams={teams}
          onTeamSelect={onTeamSelect}
          onAddTeam={onAddTeam}
          showVersionsFooter={showVersionsFooter}
          version={version}
          isMobileNavOpen={isMobileNavOpen}
          onCloseMobileNav={closeMobileNav}
        />
        <div className="rp-content flex flex-col overflow-hidden">
          <Header
            onNavigate={onNavigate}
            onLogout={onLogout}
            onMenuClick={() => setIsMobileNavOpen(true)}
            isMobileNavOpen={isMobileNavOpen}
          />
          <main id="scroll-container" className="flex-1 overflow-y-auto overflow-x-hidden min-w-0">
            <div
              className={`${isOverlay ? "" : "rp-main-pad"} min-h-full bg-white dark:bg-gray-900 shadow-sm border-b border-gray-200 dark:border-gray-700`}
            >
              {children}
            </div>
          </main>
        </div>
        {isChatBot && (
          <div className="rp-chatbot-host">
            <React.Suspense fallback={null}>
              <Bot />
            </React.Suspense>
          </div>
        )}
      </div>
    </RealmProvider>
  );
}
