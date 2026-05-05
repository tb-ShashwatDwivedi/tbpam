import React from 'react';
import Sidebar from './Sidebar';
import Header from './Header';

export default function Layout({children, navigation}) {
  return (
    <div className="flex h-screen bg-gray-50 dark:bg-gray-900">
      <Sidebar toolName={"tbPam"} navigation={navigation || []}/>
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header />
        <main className="flex-1 overflow-y-auto">
          <div className="p-6 ">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}