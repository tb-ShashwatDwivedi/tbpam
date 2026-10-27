import { useCallback, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { postApiData } from '../../utils/api_new';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';

const isAbortError = (err) =>
  err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError' || err?.name === 'AbortError';

/**
 * The browser stopped waiting — the server-side pull did not stop. Pulling auth.log over SSH
 * from every asset legitimately takes minutes, so this is a wait-limit, not a failure.
 */
const isTimeoutError = (err) =>
  err?.code === 'ECONNABORTED' || err?.code === 'ETIMEDOUT' || /timeout/i.test(err?.message || '');

/**
 * Single-flight collect: one pull at a time; abort client wait on unmount.
 *
 * `sourceOs` scopes the all-assets collect to one family, so the Windows page never reports
 * Linux event counts while filtering its table to Windows rows.
 */
export const useDirectAccessCollect = ({ onAfterCollect, sourceOs }) => {
  const [collecting, setCollecting] = useState(false);
  const inFlightRef = useRef(false);
  const abortRef = useRef(null);
  const afterRef = useRef(onAfterCollect);
  afterRef.current = onAfterCollect;

  const runCollect = useCallback(async (connectionId) => {
    if (inFlightRef.current) {
      toast.error('A collect is already running — wait for it to finish', { duration: 3000 });
      return;
    }

    inFlightRef.current = true;
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setCollecting(true);

    try {
      let collectRes;
      if (connectionId) {
        collectRes = await postApiData(
          PAM_BACKEND_API.DIRECT_ACCESS_COLLECT_TARGET(connectionId),
          {},
          { timeoutMs: 180000, signal: ac.signal },
        );
      } else {
        collectRes = await postApiData(
          PAM_BACKEND_API.DIRECT_ACCESS_RUN(sourceOs ? { sourceOs } : {}),
          {},
          { timeoutMs: 600000, signal: ac.signal },
        );
      }

      const d = collectRes?.data;
      if (collectRes?.success === false && d?.error) {
        toast.error(d.hint || d.error || collectRes.message || 'Collect failed', { duration: 8000 });
        return;
      }
      if (d?.busy) {
        toast.error('Collect already in progress on the server', { duration: 4000 });
        return;
      }
      if (d?.skipped) {
        // 'advisory_lock' means another node's collect holds the cross-process lock — a real
        // answer, not an error, so explain it instead of printing the raw reason.
        if (d.reason === 'advisory_lock') {
          toast('A collect is already running on another server node. Try again once it finishes.', { duration: 5000, icon: '⏳' });
        } else if (d.reason === 'already_running_in_process') {
          toast('A collect is already running on this server. Try again once it finishes.', { duration: 5000, icon: '⏳' });
        } else {
          toast.error(`Collector skipped: ${d.reason}`, { duration: 4000 });
        }
        return;
      }

      if (connectionId) {
        const isWindows = sourceOs === 'windows';
        // The Windows collector reports a WinRM/parse problem as invalid_json; without this the
        // page would claim "+0 new events" and look like the host simply had no logons.
        if (isWindows && (d?.warning === 'invalid_json' || d?.warning === 'empty_message')) {
          const port = d?.winrmPort ? ` (port ${d.winrmPort})` : '';
          toast.error(
            d?.hint ||
              `Could not read the Security log over WinRM${port}. RDP uses 3389; WinRM uses 5985 (HTTP) or 5986 (HTTPS). Set connection parameter winrm_port if needed.`,
            { duration: 10000 },
          );
        } else if (isWindows && d?.warning === 'no_lines') {
          toast.error('No Security log events in this window on this host', { duration: 5000 });
        } else if (d?.warning === 'no_lines') {
          toast.error('No readable auth.log on this host', { duration: 5000 });
        } else {
          toast.success(
            isWindows
              ? `Collect done: +${d?.inserted ?? 0} logons`
              : `Collect done: +${d?.inserted ?? 0} new lines`,
            { duration: 4000 },
          );
        }
      } else {
        toast.success(
          `Collect done: +${d?.eventsInserted ?? 0} events (${Math.round((d?.durationMs ?? 0) / 1000)}s)`,
          { duration: 4000 },
        );
      }

      await afterRef.current?.();
    } catch (err) {
      if (isAbortError(err)) return;
      if (isTimeoutError(err)) {
        // Do not reload here: the collect is still running server-side, so a reload would just
        // show the pre-collect rows and imply nothing happened.
        toast(
          connectionId
            ? 'Still reading logs from this host. Close and reopen the page in a moment to see the result.'
            : 'Still collecting from all assets. This can take several minutes — reopen the page to see the result.',
          { duration: 6000, icon: '⏳' },
        );
        return;
      }
      const msg = err?.response?.data?.message || err?.message || 'Collect failed';
      if (err?.response?.status === 409) {
        toast.error('Collect already in progress', { duration: 4000 });
      } else {
        toast.error(msg);
      }
    } finally {
      inFlightRef.current = false;
      setCollecting(false);
      if (abortRef.current === ac) abortRef.current = null;
    }
  }, [onAfterCollect, sourceOs]);

  const cancelCollect = useCallback(() => {
    abortRef.current?.abort();
    inFlightRef.current = false;
    setCollecting(false);
  }, []);

  return { collecting, runCollect, cancelCollect };
};
