import React, { useMemo, useState, useRef, useEffect } from "react";
import { Table, DebouncedSearchBox } from "@tb/cybersio-platform-shared";
import { DiscoverAccountHeaderCells } from "./DiscoverAccountHeaderCells";
import { PAM_BACKEND_API, getBackendBaseUrl } from "../../constants/pam_backend_api";
import { COMMAND_ELIGIBLE_DEVICE_PARAMS } from "../../utils/requestAccessUtils";

import { X } from "lucide-react";

const DiscoverAccount = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [streamOpen, setStreamOpen] = useState(false);
  const [streamData, setStreamData] = useState([]);
  const scrollRef = useRef(null);
  const eventSourceRef = useRef(null); // ✅ store SSE instance

  const tableExtraParams = useMemo(
    () => COMMAND_ELIGIBLE_DEVICE_PARAMS,
    []
  );

  // 🔁 auto scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [streamData]);
  // 🔴 cleanup on unmount
  useEffect(() => {
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
    };
  }, []);

  const onExecuteClick = (assetName) => {
    setStreamOpen(true);
    setStreamData([]);

    // 🔴 close previous connection if any
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }
    const url = `${getBackendBaseUrl()}${PAM_BACKEND_API.ASSET_STREAM_EVENTS}?asset_name=${assetName}`;
    const eventSource = new EventSource(url);
    eventSourceRef.current = eventSource;

    // ✅ connection open
    
    eventSource.onopen = () => {
      console.log("SSE connected");
      setStreamData((prev) => [...prev, "🔗 Connected to stream"]);
    };

    // ✅ log events
    eventSource.addEventListener("log", (e) => {
      setStreamData((prev) => [...prev, e.data]);
    });

    // ✅ done event
    eventSource.addEventListener("done", (e) => {
      try {
        const parsed = JSON.parse(e.data);

        setStreamData((prev) => [
          ...prev,
          "✅ Discovery Completed",
          `Hosts Processed: ${parsed.hostsProcessed}`,
          `Accounts Stored: ${parsed.accountsStored}`,
        ]);
      } catch {
        setStreamData((prev) => [...prev, "✅ DONE"]);
      }

      eventSource.close();
    });

    // ✅ backend error event
    eventSource.addEventListener("error", (e) => {
      console.error("SSE backend error:", e);

      setStreamData((prev) => [
        ...prev,
        "❌ Backend error occurred",
      ]);

      eventSource.close();
    });

    // ❗ network / connection error
    eventSource.onerror = (err) => {
      console.error("SSE connection error:", err);

      setStreamData((prev) => [
        ...prev,
        "❌ Connection lost",
      ]);

      eventSource.close();
    };
  };

  // 🔴 close modal + stream
  const handleCloseModal = () => {
    setStreamOpen(false);

    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }
  };

  return (
    <>
      {/* HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between mb-6 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-700 dark:text-white">
            Account Discovery Tasks
          </h1>
          <p className="text-gray-500 dark:text-gray-400">
            Account Discovery Tasks Details
          </p>
        </div>

        <div className="w-80">
          <DebouncedSearchBox
            setSearchQuery={setSearchQuery}
            placeholder="Search..."
          />
        </div>
      </div>

      {/* TABLE */}
      <Table
        apiEndpoint={PAM_BACKEND_API.WORKBENCH}
        responseDataKey="childConnections"
        extraParams={tableExtraParams}
        columns={DiscoverAccountHeaderCells(onExecuteClick)}
        pagination
        max={7}
        searchQuery={searchQuery}
        showColumnSelector={false}
      />

      {/* 🧾 STREAM MODAL */}
      {streamOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-900 w-[700px] h-[450px] rounded-xl p-4 flex flex-col shadow-lg">
            
            {/* HEADER */}
            <div className="flex justify-between items-center mb-2">
              <h2 className="text-lg font-semibold text-gray-800 dark:text-white">
                Streaming Logs
              </h2>
              <button
                onClick={handleCloseModal}
                className="text-red-500"
              >
                <X />
              </button>
            </div>

            {/* LOG BOX */}
            <div
              ref={scrollRef}
              className="flex-1 overflow-y-auto bg-black text-green-400 p-3 text-sm rounded"
            >
              {streamData.length === 0 ? (
                <p>Waiting for logs...</p>
              ) : (
                streamData.map((line, index) => (
                  <div key={index}>{line}</div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default DiscoverAccount;