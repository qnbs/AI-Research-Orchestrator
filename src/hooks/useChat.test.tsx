import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useChat } from './useChat';
import type { ReportStatus, ResearchReport, Settings } from '../types';
import { AppError } from '../lib/errors';
import * as geminiService from '../services/geminiService';

const chatMocks = vi.hoisted(() => ({
  sendMessageStream: vi.fn().mockImplementation(async function* () {
    yield { text: 'Hello' };
    yield { text: ' world' };
  }),
}));

vi.mock('../services/geminiService', () => ({
  startChatWithReport: vi.fn().mockResolvedValue({
    sendMessageStream: chatMocks.sendMessageStream,
  }),
}));

const setNotification = vi.fn();
vi.mock('../contexts/UIContext', () => ({
  useUI: () => ({ setNotification }),
}));

const minimalReport: ResearchReport = {
  synthesis: 'syn',
  rankedArticles: [],
  generatedQueries: [],
  aiGeneratedInsights: [],
  overallKeywords: [],
};

const ai: Settings['ai'] = {
  model: 'gemini-2.5-flash',
  customPreamble: '',
  temperature: 0.5,
  aiLanguage: 'English',
  aiPersona: 'Neutral Scientist',
  researchAssistant: {
    autoFetchSimilar: false,
    autoFetchOnline: false,
    authorSearchLimit: 10,
  },
  enableTldr: true,
  ncbiApiKey: '',
  forceHeuristicMode: false,
};

describe('useChat', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    chatMocks.sendMessageStream.mockImplementation(async function* () {
      yield { text: 'Hello' };
      yield { text: ' world' };
    });
    vi.mocked(geminiService.startChatWithReport).mockResolvedValue({
      sendMessageStream: chatMocks.sendMessageStream,
    } as never);
  });

  it('initializes chat when report is done', async () => {
    type Props = {
      report: ResearchReport | null;
      status: 'idle' | 'generating' | 'streaming' | 'done' | 'error';
    };
    const { rerender } = renderHook(({ report, status }: Props) => useChat(report, status, ai), {
      initialProps: {
        report: null as ResearchReport | null,
        status: 'idle' as Props['status'],
      },
    });

    rerender({ report: minimalReport, status: 'done' });

    await waitFor(() => {
      expect(vi.mocked(geminiService.startChatWithReport)).toHaveBeenCalled();
    });
    expect(vi.mocked(geminiService.startChatWithReport).mock.calls[0][2]).toBeInstanceOf(
      AbortSignal,
    );
  });

  it('aborts chat init on cleanup without notifying', async () => {
    let capturedSignal: AbortSignal | undefined;
    let rejectInit!: (reason?: unknown) => void;
    vi.mocked(geminiService.startChatWithReport).mockImplementationOnce(
      (_report, _ai, signal) =>
        new Promise((_resolve, reject) => {
          capturedSignal = signal;
          rejectInit = reject;
          signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }) as never,
    );

    const { unmount } = renderHook(() => useChat(minimalReport, 'done', ai));

    await waitFor(() => {
      expect(vi.mocked(geminiService.startChatWithReport)).toHaveBeenCalled();
    });

    unmount();
    expect(capturedSignal?.aborted).toBe(true);
    await act(async () => {
      rejectInit?.(new DOMException('Aborted', 'AbortError'));
    });

    expect(setNotification).not.toHaveBeenCalled();
  });

  it('resets session when report is cleared', async () => {
    type Props = {
      report: ResearchReport | null;
      status: 'idle' | 'generating' | 'streaming' | 'done' | 'error';
    };
    const { result, rerender } = renderHook(
      ({ report, status }: Props) => useChat(report, status, ai),
      {
        initialProps: {
          report: minimalReport as ResearchReport | null,
          status: 'done' as Props['status'],
        },
      },
    );

    await waitFor(() => {
      expect(vi.mocked(geminiService.startChatWithReport)).toHaveBeenCalled();
    });

    rerender({ report: null, status: 'idle' });
    await waitFor(() => {
      expect(result.current.chatHistory).toEqual([]);
    });
  });

  it('ignores late init after report is cleared', async () => {
    type Props = {
      report: ResearchReport | null;
      status: 'idle' | 'generating' | 'streaming' | 'done' | 'error';
    };
    let resolveSession!: (value: { sendMessageStream: typeof chatMocks.sendMessageStream }) => void;
    vi.mocked(geminiService.startChatWithReport).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSession = resolve;
        }) as never,
    );

    const { result, rerender } = renderHook(
      ({ report, status }: Props) => useChat(report, status, ai),
      {
        initialProps: {
          report: minimalReport as ResearchReport | null,
          status: 'done' as Props['status'],
        },
      },
    );

    await waitFor(() => {
      expect(vi.mocked(geminiService.startChatWithReport)).toHaveBeenCalled();
    });

    rerender({ report: null, status: 'idle' });

    await act(async () => {
      resolveSession({ sendMessageStream: chatMocks.sendMessageStream });
    });

    await act(async () => {
      await result.current.sendMessage('should-not-send');
    });

    expect(chatMocks.sendMessageStream).not.toHaveBeenCalled();
  });

  it('invalidates prior session while replacement report init is pending', async () => {
    type Props = {
      report: ResearchReport | null;
      status: 'idle' | 'generating' | 'streaming' | 'done' | 'error';
    };
    const sessionA = { sendMessageStream: chatMocks.sendMessageStream };
    let resolveB!: (value: typeof sessionA) => void;

    vi.mocked(geminiService.startChatWithReport)
      .mockResolvedValueOnce(sessionA as never)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveB = resolve;
          }) as never,
      );

    const reportB: ResearchReport = { ...minimalReport, synthesis: 'report-b' };
    const { result, rerender } = renderHook(
      ({ report, status }: Props) => useChat(report, status, ai),
      {
        initialProps: {
          report: minimalReport as ResearchReport | null,
          status: 'done' as Props['status'],
        },
      },
    );

    await waitFor(() => {
      expect(vi.mocked(geminiService.startChatWithReport)).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      await result.current.sendMessage('prime-session-A');
    });
    expect(chatMocks.sendMessageStream).toHaveBeenCalledTimes(1);
    chatMocks.sendMessageStream.mockClear();

    rerender({ report: reportB, status: 'done' });

    await waitFor(() => {
      expect(vi.mocked(geminiService.startChatWithReport)).toHaveBeenCalledTimes(2);
    });

    await act(async () => {
      await result.current.sendMessage('should-not-reach-A');
    });
    expect(chatMocks.sendMessageStream).not.toHaveBeenCalled();

    await act(async () => {
      resolveB(sessionA);
    });
  });

  it('drops in-flight stream chunks after report switch', async () => {
    type Props = {
      report: ResearchReport | null;
      status: 'idle' | 'generating' | 'streaming' | 'done' | 'error';
    };
    let releaseChunk!: () => void;
    const slowStream = vi.fn().mockImplementation(async function* () {
      yield { text: 'partial' };
      await new Promise<void>((resolve) => {
        releaseChunk = resolve;
      });
      yield { text: ' stale-tail' };
    });
    const sessionA = { sendMessageStream: slowStream };
    const sessionB = { sendMessageStream: chatMocks.sendMessageStream };

    vi.mocked(geminiService.startChatWithReport)
      .mockResolvedValueOnce(sessionA as never)
      .mockResolvedValueOnce(sessionB as never);

    const reportB: ResearchReport = { ...minimalReport, synthesis: 'report-b' };
    const { result, rerender } = renderHook(
      ({ report, status }: Props) => useChat(report, status, ai),
      {
        initialProps: {
          report: minimalReport as ResearchReport | null,
          status: 'done' as Props['status'],
        },
      },
    );

    await waitFor(() => {
      expect(vi.mocked(geminiService.startChatWithReport)).toHaveBeenCalledTimes(1);
    });

    let sendPromise: Promise<void>;
    act(() => {
      sendPromise = result.current.sendMessage('streaming');
    });

    await waitFor(() => {
      expect(result.current.chatHistory.some((m) => m.parts[0].text.includes('partial'))).toBe(
        true,
      );
    });

    rerender({ report: reportB, status: 'done' });
    await waitFor(() => {
      expect(vi.mocked(geminiService.startChatWithReport)).toHaveBeenCalledTimes(2);
    });

    await act(async () => {
      releaseChunk();
      await sendPromise!;
    });

    expect(result.current.chatHistory.some((m) => m.parts[0].text.includes('stale-tail'))).toBe(
      false,
    );
  });

  it('streams sendMessage into chat history', async () => {
    const { result } = renderHook(() => useChat(minimalReport, 'done', ai));

    await waitFor(() => {
      expect(vi.mocked(geminiService.startChatWithReport)).toHaveBeenCalled();
    });

    await act(async () => {
      await result.current.sendMessage('Hi');
    });

    await waitFor(() => {
      expect(result.current.chatHistory.length).toBeGreaterThanOrEqual(2);
      expect(result.current.chatHistory[0].role).toBe('user');
      expect(result.current.chatHistory[1].parts[0].text).toBe('Hello world');
    });
    expect(result.current.isChatting).toBe(false);
  });

  it('notifies on init failure', async () => {
    vi.mocked(geminiService.startChatWithReport).mockRejectedValueOnce(new Error('no key'));
    renderHook(() => useChat(minimalReport, 'done', ai));
    await waitFor(() => {
      expect(setNotification).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'error', message: expect.stringContaining('no key') }),
      );
    });
  });

  it('notifies on sendMessage failure', async () => {
    chatMocks.sendMessageStream.mockRejectedValueOnce(new Error('stream fail'));
    const { result } = renderHook(() => useChat(minimalReport, 'done', ai));
    await waitFor(() => {
      expect(vi.mocked(geminiService.startChatWithReport)).toHaveBeenCalled();
    });
    await act(async () => {
      await result.current.sendMessage('boom');
    });
    await waitFor(() => {
      expect(setNotification).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'error', message: expect.stringContaining('stream fail') }),
      );
    });
  });

  it('shows the translated text and not the words of the provider', async () => {
    const error = new AppError({ code: 'PROVIDER_REFUSED', message: 'raw provider text' });
    chatMocks.sendMessageStream.mockRejectedValueOnce(error);
    const { result } = renderHook(() => useChat(minimalReport, 'done', ai));
    await waitFor(() => expect(geminiService.startChatWithReport).toHaveBeenCalled());
    await act(() => result.current.sendMessage('Hi'));
    expect(setNotification).toHaveBeenLastCalledWith(
      expect.objectContaining({ message: error.toUserMessage(), type: 'error' }),
    );
    expect(error.toUserMessage()).not.toContain('raw');

    vi.mocked(geminiService.startChatWithReport).mockRejectedValueOnce(
      new AppError({ code: 'NO_API_KEY', message: '' }),
    );
    // The same object on every render, or the hook starts over each time.
    const nextReport = { ...minimalReport };
    renderHook(() => useChat(nextReport, 'done', ai));
    await waitFor(() =>
      expect(setNotification).toHaveBeenLastCalledWith(
        expect.objectContaining({ message: 'Please configure your API key in Settings.' }),
      ),
    );
  });

  it('does not start a chat session for a partial report', () => {
    const partialReport: ResearchReport = { ...minimalReport, completionStatus: 'partial' };
    renderHook(() => useChat(partialReport, 'partial', ai));
    expect(vi.mocked(geminiService.startChatWithReport)).not.toHaveBeenCalled();
  });

  it('tears down an existing session when status becomes partial', async () => {
    type Props = { report: ResearchReport | null; status: ReportStatus };
    const { result, rerender } = renderHook(
      ({ report, status }: Props) => useChat(report, status, ai),
      {
        initialProps: {
          report: minimalReport as ResearchReport | null,
          status: 'done' as ReportStatus,
        },
      },
    );

    await waitFor(() => {
      expect(vi.mocked(geminiService.startChatWithReport)).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      await result.current.sendMessage('Hi');
    });
    await waitFor(() => {
      expect(result.current.chatHistory.length).toBeGreaterThan(0);
    });

    rerender({
      report: { ...minimalReport, completionStatus: 'partial' },
      status: 'partial',
    });

    await waitFor(() => {
      expect(result.current.chatHistory).toEqual([]);
      expect(result.current.isChatting).toBe(false);
    });
    expect(vi.mocked(geminiService.startChatWithReport)).toHaveBeenCalledTimes(1);
  });

  it('rolls back failed user prompt and partial assistant reply when a stream fails validation (#604)', async () => {
    chatMocks.sendMessageStream
      .mockImplementationOnce(async function* () {
        yield { text: 'Completed answer' };
      })
      .mockImplementationOnce(async function* () {
        yield { text: 'Partial cut-off text' };
        throw new AppError({
          code: 'PROVIDER_CUT_OFF',
          message: 'Answer hit token limit',
          retryable: false,
        });
      });

    const { result } = renderHook(() => useChat(minimalReport, 'done', ai));
    await waitFor(() => expect(geminiService.startChatWithReport).toHaveBeenCalled());

    await act(async () => {
      await result.current.sendMessage('First question');
    });
    expect(result.current.chatHistory).toHaveLength(2);

    await act(async () => {
      await result.current.sendMessage('Cut-off question');
    });

    expect(result.current.chatHistory).toHaveLength(2);
    expect(result.current.chatHistory[0].parts[0].text).toBe('First question');
    expect(result.current.chatHistory[1].parts[0].text).toBe('Completed answer');
    expect(setNotification).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'error' }));
  });
});
