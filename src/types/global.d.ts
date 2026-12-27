export {};

declare global {
  interface Window {
    desktop?: {
      isDesktop: boolean;
      platform: string;
      getInfo: () => Promise<{
        version: string;
        platform: string;
        isPackaged: boolean;
        downloads: string;
        name: string;
      }>;
      saveFile: (payload: {
        filename: string;
        data: string;
        encoding?: 'utf8' | 'base64';
      }) => Promise<{ ok: boolean; path?: string; error?: string }>;
      showFile: (filePath: string) => Promise<boolean>;
      aiRequest: (payload: {
        url: string;
        method?: string;
        headers?: Record<string, string>;
        body?: unknown;
        timeoutMs?: number;
      }) => Promise<{ ok: boolean; status: number; text: string; error?: string }>;
      aiTranscribe: (payload: {
        url: string;
        headers?: Record<string, string>;
        base64: string;
        mime?: string;
        fileName?: string;
        model?: string;
        language?: string;
        timeoutMs?: number;
      }) => Promise<{ ok: boolean; status: number; text: string; error?: string }>;
      communityRequest: (payload: {
        url: string;
        method?: string;
        headers?: Record<string, string>;
        body?: unknown;
        timeoutMs?: number;
      }) => Promise<{ ok: boolean; status: number; text: string; contentType?: string; error?: string }>;
      openBrowser: (payload: { url: string; title?: string }) => Promise<{ ok: boolean; error?: string }>;
      googleOAuth: (payload: { clientId: string }) => Promise<{
        ok: boolean;
        profile?: { sub: string; email: string; name?: string; picture?: string };
        error?: string;
      }>;
      checkForUpdates: (options?: { feedUrl?: string }) => Promise<{ status: string; message?: string }>;
      installUpdate: () => Promise<boolean>;
      onUpdateStatus: (callback: (data: UpdateStatusPayload) => void) => () => void;
      openExternal: (url: string) => Promise<boolean>;
      notify: (title: string, body: string) => Promise<boolean>;
      enterExamRoom: (examId: string, random?: boolean) => Promise<{ ok: boolean; error?: string }>;
      finishExamRoom: (attemptId: string) => Promise<boolean>;
      leaveExamRoom: () => Promise<boolean>;
      onExamFinished: (callback: (data: { attemptId?: string }) => void) => () => void;
      onExamLeft: (callback: (data: Record<string, never>) => void) => () => void;
    };
  }
}

export interface UpdateStatusPayload {
  status: 'idle' | 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error' | 'dev';
  version?: string;
  percent?: number;
  message?: string;
  notes?: string;
}
