import React from "react";
import Sidebar from "./Sidebar";
import Header from "./Header";
import { RealmProvider } from "../../../context/RealmContext";
import Bot from "./Bot/Bot";
import { fetchConfig } from "../../../config";
import { useEffect } from "react";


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
}) {
  const [isChatBot, setIsChatBot] = React.useState(false);
  const parsedConfigData = async () => {
    try {
      let configData;
      configData = await fetchConfig();
      configData = JSON.parse(configData.Configuration);
      const chatBotObj = configData.find(item => item.chatBot !== undefined);
      setIsChatBot(chatBotObj?.chatBot === '1');
    } catch (error) {
      console.error("Error parsing config data:", error);
    }

  }

  useEffect(() => {
    parsedConfigData();
  }, [])



  return (
    <RealmProvider>
      <div className="flex h-screen bg-gray-50 dark:bg-gray-900 min-h-screen">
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
        />
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header onNavigate={onNavigate} onLogout={onLogout} />
          <main id="scroll-container" className="flex-1 overflow-y-auto  ">
            <div
              className={`p-3 h-min-screen bg-white dark:bg-gray-900 shadow-sm border-b border-gray-200 dark:border-gray-700`}
            >
              {children}
            </div>
          </main>
        </div>
      </div>
      {
        isChatBot && <div className="">
          <Bot />
        </div>
      }

    </RealmProvider>
  );
}
