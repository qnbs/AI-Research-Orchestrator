import { useState, useEffect, useCallback, useRef } from 'react';
import type { ChatMessage, ReportStatus, ResearchReport, Settings } from '../types';
import { startChatWithReport, type ReportChatSession } from '../services/geminiService';
import { useUI } from '../contexts/UIContext';
import { isAppError } from '../lib/errors';
import { safeLogError } from '../lib/safeLog';

/** A known error has a translated text; its own message holds the words of the provider. */
function chatErrorText(error: unknown, prefix: string, fallback: string): string {
  if (isAppError(error)) return error.toUserMessage();
  return prefix + (error instanceof Error ? error.message : fallback);
}

/**
 * Report-grounded chat session: initializes when a report reaches `done`,
 * streams model replies into `chatHistory`, and resets when the report clears.
 * Deliberately excludes `'partial'` (a cancelled/incomplete report) - chatting
 * against data the model never finished ranking/synthesizing risks answers
 * that look authoritative but aren't grounded in the full intended corpus.
 *
 * Session lives only in a ref. A monotonic `sessionGenerationRef` invalidates
 * in-flight streams when the report changes so delayed chunks cannot mutate
 * the replacement chat.
 */
export const useChat = (
  report: ResearchReport | null,
  reportStatus: ReportStatus,
  aiSettings: Settings['ai'],
) => {
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [isChatting, setIsChatting] = useState(false);
  const { setNotification } = useUI();
  const isMounted = useRef(true);
  const chatSessionRef = useRef<ReportChatSession | null>(null);
  const sessionGenerationRef = useRef(0);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const invalidateSession = useCallback(() => {
    sessionGenerationRef.current += 1;
    chatSessionRef.current = null;
    setChatHistory([]);
    setIsChatting(false);
  }, []);

  useEffect(() => {
    if (!(report && reportStatus === 'done')) {
      // Covers leaving 'done' for any other status (e.g. a cancelled report
      // becoming 'partial' while its chat history/session is still around) -
      // without this, chatHistory only got cleared on the *next* transition
      // into 'done', not immediately on leaving it.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clears stale chat state in reaction to reportStatus/report changing; not derivable from render.
      invalidateSession();
      return;
    }
    const abort = new AbortController();
    invalidateSession();

    const initChat = async () => {
      try {
        const session = await startChatWithReport(report, aiSettings, abort.signal);
        if (isMounted.current && !abort.signal.aborted) {
          chatSessionRef.current = session;
        }
      } catch (error) {
        if (abort.signal.aborted) return;
        safeLogError('Failed to initialize chat:', error);
        if (isMounted.current) {
          setNotification({
            id: Date.now(),
            message: chatErrorText(error, '', 'Chat could not be initialized.'),
            type: 'error',
          });
        }
      }
    };
    void initChat();
    return () => {
      abort.abort();
      chatSessionRef.current = null;
      sessionGenerationRef.current += 1;
    };
  }, [report, reportStatus, aiSettings, setNotification, invalidateSession]);

  // Also reset when the report disappears (e.g., new search)
  useEffect(() => {
    if (!report) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clears session state in reaction to the report going away; not derivable from render.
      invalidateSession();
    }
  }, [report, invalidateSession]);

  const sendMessage = useCallback(
    async (message: string) => {
      const session = chatSessionRef.current;
      if (!session) return;
      const generation = sessionGenerationRef.current;

      setIsChatting(true);
      setChatHistory((prev) => [
        ...prev,
        { role: 'user', parts: [{ text: message }], timestamp: Date.now() },
      ]);

      try {
        const stream = await session.sendMessageStream({ message });
        if (!isMounted.current || generation !== sessionGenerationRef.current) return;

        let responseText = '';

        // Add a placeholder for the model's response
        setChatHistory((prev) => [
          ...prev,
          { role: 'model', parts: [{ text: '' }], timestamp: Date.now() },
        ]);

        for await (const chunk of stream) {
          if (!isMounted.current || generation !== sessionGenerationRef.current) break;
          responseText += chunk.text;
          setChatHistory((prev) => {
            const newHistory = [...prev];
            const lastMessage = newHistory[newHistory.length - 1];
            if (lastMessage && lastMessage.role === 'model') {
              lastMessage.parts[0].text = responseText;
            }
            return newHistory;
          });
        }
      } catch (err) {
        if (isMounted.current && generation === sessionGenerationRef.current) {
          setNotification({
            id: Date.now(),
            message: chatErrorText(err, 'Chat error: ', 'Unknown issue'),
            type: 'error',
          });
        }
      } finally {
        if (isMounted.current && generation === sessionGenerationRef.current) {
          setIsChatting(false);
        }
      }
    },
    [setNotification],
  );

  return { chatHistory, isChatting, sendMessage };
};
