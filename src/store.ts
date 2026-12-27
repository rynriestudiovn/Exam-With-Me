import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { del, get, set } from 'idb-keyval';
import type {
  AIProvider,
  AppData,
  AppNotification,
  AppSettings,
  Attempt,
  ChatMessage,
  DocumentItem,
  Exam,
  ExamFolder,
  Goal,
  GradingSettings,
  Mindmap,
  PageName,
  PageState,
  Roadmap,
  StudyEvent,
  Task,
  Toast,
  UpdateState,
  UserProfile,
  VocabEntry,
  LearnerProfile,
} from './types';
import { defaultLearner, defaultVocabSettings, emptyAppData, uid } from './lib/utils';

const idbStorage = {
  getItem: async (name: string) => {
    const value = await get<string>(name);
    return value ?? null;
  },
  setItem: async (name: string, value: string) => {
    await set(name, value);
  },
  removeItem: async (name: string) => {
    await del(name);
  },
};

interface AppActions {
  setHydrated: (value: boolean) => void;
  navigate: (page: PageState | PageName) => void;
  setSidebarOpen: (open: boolean) => void;
  toast: (message: string, kind?: Toast['kind']) => void;
  removeToast: (id: string) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  updateLearner: (patch: Partial<LearnerProfile>) => void;
  completeOnboarding: (learner: LearnerProfile) => void;
  setOnboardingDone: (value: boolean) => void;
  updateGrading: (patch: Partial<GradingSettings>) => void;
  addProvider: (provider: AIProvider) => void;
  updateProvider: (id: string, patch: Partial<AIProvider>) => void;
  removeProvider: (id: string) => void;
  setActiveProvider: (id: string | null) => void;
  saveExam: (exam: Exam) => void;
  deleteExam: (id: string) => void;
  duplicateExam: (id: string) => Exam | null;
  addAttempt: (attempt: Attempt) => void;
  updateAttempt: (id: string, patch: Partial<Attempt>) => void;
  deleteAttempt: (id: string) => void;
  addRoadmap: (roadmap: Roadmap) => void;
  updateRoadmap: (id: string, patch: Partial<Roadmap>) => void;
  deleteRoadmap: (id: string) => void;
  addMindmap: (mindmap: Mindmap) => void;
  updateMindmap: (id: string, patch: Partial<Mindmap>) => void;
  deleteMindmap: (id: string) => void;
  addTask: (task: Task) => void;
  updateTask: (id: string, patch: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  addGoal: (goal: Goal) => void;
  updateGoal: (id: string, patch: Partial<Goal>) => void;
  deleteGoal: (id: string) => void;
  addDocument: (doc: DocumentItem) => void;
  deleteDocument: (id: string) => void;
  addVocabEntry: (entry: VocabEntry) => void;
  updateVocabEntry: (id: string, patch: Partial<VocabEntry>) => void;
  deleteVocabEntry: (id: string) => void;
  addEvent: (event: StudyEvent) => void;
  deleteEvent: (id: string) => void;
  addFolder: (name: string) => ExamFolder;
  renameFolder: (id: string, name: string) => void;
  deleteFolder: (id: string) => void;
  pushNotification: (notification: Omit<AppNotification, 'id' | 'createdAt' | 'read'> & { id?: string; createdAt?: string; read?: boolean }) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  clearNotifications: () => void;
  addChatMessage: (message: ChatMessage) => void;
  clearChat: () => void;
  setUpdateState: (state: UpdateState) => void;
  importData: (data: Partial<AppData>) => void;
  resetData: () => void;
}

export type AppStore = AppData & {
  page: PageState;
  sidebarOpen: boolean;
  toasts: Toast[];
  updateState: UpdateState;
  hydrated: boolean;
} & AppActions;

const initialData = emptyAppData();

export const useAppStore = create<AppStore>()(
  persist(
    (setState, getState) => ({
      ...initialData,
      page: { name: 'dashboard' },
      sidebarOpen: false,
      toasts: [],
      updateState: { status: 'idle' },
      hydrated: false,

      setHydrated: (value) => setState({ hydrated: value }),

      navigate: (page) => {
        const next: PageState = typeof page === 'string' ? { name: page } : page;
        setState({ page: next, sidebarOpen: false });
      },

      setSidebarOpen: (open) => setState({ sidebarOpen: open }),

      toast: (message, kind = 'info') => {
        const id = uid('toast');
        setState((state) => ({ toasts: [...state.toasts, { id, message, kind }] }));
        setTimeout(() => {
          setState((state) => ({ toasts: state.toasts.filter((item) => item.id !== id) }));
        }, 4200);
      },

      removeToast: (id) => setState((state) => ({ toasts: state.toasts.filter((item) => item.id !== id) })),

      updateSettings: (patch) =>
        setState((state) => ({
          settings: { ...state.settings, ...patch },
          profile: patch.displayName !== undefined ? { ...state.profile, displayName: patch.displayName } : state.profile,
        })),

      updateProfile: (patch) =>
        setState((state) => {
          const profile = { ...state.profile, ...patch, updatedAt: new Date().toISOString() };
          return {
            profile,
            settings: patch.displayName !== undefined ? { ...state.settings, displayName: patch.displayName } : state.settings,
          };
        }),

      updateLearner: (patch) =>
        setState((state) => ({ learner: { ...state.learner, ...patch } })),

      completeOnboarding: (learner) =>
        setState({ learner: { ...learner, completedAt: new Date().toISOString() }, onboardingDone: true }),

      setOnboardingDone: (value) => setState({ onboardingDone: value }),

      updateGrading: (patch) =>
        setState((state) => ({
          settings: {
            ...state.settings,
            grading: {
              ...state.settings.grading,
              ...patch,
              defaultPoints: {
                ...state.settings.grading.defaultPoints,
                ...(patch.defaultPoints || {}),
              },
            },
          },
        })),

      addProvider: (provider) =>
        setState((state) => ({
          providers: [...state.providers, provider],
          activeProviderId: state.activeProviderId || provider.id,
        })),

      updateProvider: (id, patch) =>
        setState((state) => ({
          providers: state.providers.map((item) => (item.id === id ? { ...item, ...patch } : item)),
        })),

      removeProvider: (id) =>
        setState((state) => {
          const providers = state.providers.filter((item) => item.id !== id);
          return {
            providers,
            activeProviderId: state.activeProviderId === id ? providers[0]?.id || null : state.activeProviderId,
          };
        }),

      setActiveProvider: (id) => setState({ activeProviderId: id }),

      saveExam: (exam) =>
        setState((state) => {
          const exists = state.exams.some((item) => item.id === exam.id);
          const next = { ...exam, updatedAt: new Date().toISOString() };
          return {
            exams: exists ? state.exams.map((item) => (item.id === exam.id ? next : item)) : [next, ...state.exams],
          };
        }),

      deleteExam: (id) => setState((state) => ({ exams: state.exams.filter((item) => item.id !== id) })),

      duplicateExam: (id) => {
        const state = getState();
        const source = state.exams.find((item) => item.id === id);
        if (!source) return null;
        const now = new Date().toISOString();
        const copy: Exam = {
          ...source,
          id: uid('exam'),
          title: `${source.title} (bản sao)`,
          questions: source.questions.map((q) => ({ ...q, id: uid('q') })),
          createdAt: now,
          updatedAt: now,
        };
        setState({ exams: [copy, ...state.exams] });
        return copy;
      },

      addAttempt: (attempt) => setState((state) => ({ attempts: [attempt, ...state.attempts] })),

      updateAttempt: (id, patch) =>
        setState((state) => ({
          attempts: state.attempts.map((item) => (item.id === id ? { ...item, ...patch } : item)),
        })),

      deleteAttempt: (id) => setState((state) => ({ attempts: state.attempts.filter((item) => item.id !== id) })),

      addRoadmap: (roadmap) => setState((state) => ({ roadmaps: [roadmap, ...state.roadmaps] })),

      updateRoadmap: (id, patch) =>
        setState((state) => ({
          roadmaps: state.roadmaps.map((item) => (item.id === id ? { ...item, ...patch } : item)),
        })),

      deleteRoadmap: (id) => setState((state) => ({ roadmaps: state.roadmaps.filter((item) => item.id !== id) })),

      addMindmap: (mindmap) => setState((state) => ({ mindmaps: [mindmap, ...state.mindmaps] })),

      updateMindmap: (id, patch) =>
        setState((state) => ({
          mindmaps: state.mindmaps.map((item) =>
            item.id === id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item
          ),
        })),

      deleteMindmap: (id) => setState((state) => ({ mindmaps: state.mindmaps.filter((item) => item.id !== id) })),

      addTask: (task) => setState((state) => ({ tasks: [task, ...state.tasks] })),

      updateTask: (id, patch) =>
        setState((state) => ({
          tasks: state.tasks.map((item) => (item.id === id ? { ...item, ...patch } : item)),
        })),

      deleteTask: (id) => setState((state) => ({ tasks: state.tasks.filter((item) => item.id !== id) })),

      addGoal: (goal) => setState((state) => ({ goals: [goal, ...state.goals] })),

      updateGoal: (id, patch) =>
        setState((state) => ({
          goals: state.goals.map((item) => (item.id === id ? { ...item, ...patch } : item)),
        })),

      deleteGoal: (id) => setState((state) => ({ goals: state.goals.filter((item) => item.id !== id) })),

      addDocument: (doc) => setState((state) => ({ documents: [doc, ...state.documents] })),

      deleteDocument: (id) => setState((state) => ({ documents: state.documents.filter((item) => item.id !== id) })),

      addVocabEntry: (entry) =>
        setState((state) => {
          const exists = state.vocabulary.some((item) => item.word.toLowerCase() === entry.word.toLowerCase());
          return {
            vocabulary: exists
              ? state.vocabulary.map((item) => (item.word.toLowerCase() === entry.word.toLowerCase() ? { ...item, ...entry, id: item.id } : item))
              : [entry, ...state.vocabulary],
          };
        }),

      updateVocabEntry: (id, patch) =>
        setState((state) => ({
          vocabulary: state.vocabulary.map((item) => (item.id === id ? { ...item, ...patch } : item)),
        })),

      deleteVocabEntry: (id) => setState((state) => ({ vocabulary: state.vocabulary.filter((item) => item.id !== id) })),

      addEvent: (event) => setState((state) => ({ events: [...state.events, event] })),

      deleteEvent: (id) => setState((state) => ({ events: state.events.filter((item) => item.id !== id) })),

      addFolder: (name) => {
        const folder: ExamFolder = { id: uid('folder'), name: name.trim() || 'Thư mục mới', createdAt: new Date().toISOString() };
        setState((state) => ({ examFolders: [...(state.examFolders || []), folder] }));
        return folder;
      },

      renameFolder: (id, name) =>
        setState((state) => ({
          examFolders: (state.examFolders || []).map((folder) =>
            folder.id === id ? { ...folder, name: name.trim() || folder.name } : folder
          ),
        })),

      deleteFolder: (id) =>
        setState((state) => ({
          examFolders: (state.examFolders || []).filter((folder) => folder.id !== id),
          // Đề trong thư mục bị xóa được chuyển về "Chưa phân loại", không xóa đề.
          exams: state.exams.map((exam) => (exam.folderId === id ? { ...exam, folderId: undefined } : exam)),
        })),

      pushNotification: (notification) => {
        const state = getState();
        const item: AppNotification = {
          id: notification.id || uid('notif'),
          title: notification.title,
          body: notification.body,
          kind: notification.kind || 'info',
          link: notification.link,
          createdAt: notification.createdAt || new Date().toISOString(),
          read: notification.read ?? false,
        };
        setState({ notifications: [item, ...state.notifications].slice(0, 80) });
        if (state.settings.notificationsEnabled) {
          try {
            if (window.desktop?.notify) {
              void window.desktop.notify(item.title, item.body);
            } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
              new Notification(item.title, { body: item.body });
            }
          } catch {
            // System notification is optional.
          }
        }
      },

      markNotificationRead: (id) =>
        setState((state) => ({
          notifications: state.notifications.map((item) => (item.id === id ? { ...item, read: true } : item)),
        })),

      markAllNotificationsRead: () =>
        setState((state) => ({ notifications: state.notifications.map((item) => ({ ...item, read: true })) })),

      clearNotifications: () => setState({ notifications: [] }),

      addChatMessage: (message) => setState((state) => ({ chat: [...state.chat, message].slice(-80) })),

      clearChat: () => setState({ chat: [] }),

      setUpdateState: (updateState) => setState({ updateState }),

      importData: (data) => {
        const current = getState();
        const base = emptyAppData();
        const settings = data.settings
          ? {
              ...base.settings,
              ...data.settings,
              grading: {
                ...base.settings.grading,
                ...(data.settings.grading || {}),
                defaultPoints: {
                  ...base.settings.grading.defaultPoints,
                  ...(data.settings.grading?.defaultPoints || {}),
                },
              },
              greetings: data.settings.greetings?.length ? data.settings.greetings : base.settings.greetings,
              integrations: { ...base.settings.integrations, ...(data.settings.integrations || {}) },
            }
          : current.settings;
        setState({
          settings,
          profile: data.profile ? { ...base.profile, ...current.profile, ...data.profile } : current.profile,
          providers: Array.isArray(data.providers) ? data.providers : current.providers,
          activeProviderId: data.activeProviderId !== undefined ? data.activeProviderId : current.activeProviderId,
          exams: Array.isArray(data.exams) ? data.exams : current.exams,
          attempts: Array.isArray(data.attempts) ? data.attempts : current.attempts,
          roadmaps: Array.isArray(data.roadmaps) ? data.roadmaps : current.roadmaps,
          mindmaps: Array.isArray(data.mindmaps) ? data.mindmaps : current.mindmaps,
          tasks: Array.isArray(data.tasks) ? data.tasks : current.tasks,
          goals: Array.isArray(data.goals) ? data.goals : current.goals,
          documents: Array.isArray(data.documents) ? data.documents : current.documents,
          notifications: Array.isArray(data.notifications) ? data.notifications : current.notifications,
          chat: Array.isArray(data.chat) ? data.chat : current.chat,
          vocabulary: Array.isArray(data.vocabulary) ? data.vocabulary : current.vocabulary,
          events: Array.isArray(data.events) ? data.events : current.events,
          examFolders: Array.isArray(data.examFolders) ? data.examFolders : current.examFolders,
          learner: data.learner ? { ...base.learner, ...data.learner, examPrep: { ...base.learner.examPrep, ...(data.learner.examPrep || {}) } } : current.learner,
          onboardingDone: data.onboardingDone !== undefined ? Boolean(data.onboardingDone) : current.onboardingDone,
        });
      },

      resetData: () => {
        const fresh = emptyAppData();
        setState({
          ...fresh,
          page: { name: 'dashboard' },
          toasts: [],
          updateState: getState().updateState,
        });
      },
    }),
    {
      name: 'exam-with-me-state-v1',
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      partialize: (state) => ({
        settings: state.settings,
        profile: state.profile,
        providers: state.providers,
        activeProviderId: state.activeProviderId,
        exams: state.exams,
        attempts: state.attempts,
        roadmaps: state.roadmaps,
        mindmaps: state.mindmaps,
        tasks: state.tasks,
        goals: state.goals,
        documents: state.documents,
        notifications: state.notifications,
        chat: state.chat,
        vocabulary: state.vocabulary,
        events: state.events,
        examFolders: state.examFolders,
        learner: state.learner,
        onboardingDone: state.onboardingDone,
      }),
      merge: (persisted, current) => {
        const p = (persisted || {}) as Partial<AppStore>;
        const base = emptyAppData();
        return {
          ...current,
          ...p,
          profile: {
            ...base.profile,
            ...(p.profile || {}),
            displayName: p.settings?.displayName || p.profile?.displayName || base.profile.displayName,
            links: Array.isArray(p.profile?.links) ? p.profile.links : [],
            avatar: p.profile?.avatar || base.profile.avatar,
            cover: p.profile?.cover || base.profile.cover,
          },
          settings: {
            ...base.settings,
            ...(p.settings || {}),
            grading: {
              ...base.settings.grading,
              ...(p.settings?.grading || {}),
              defaultPoints: {
                ...base.settings.grading.defaultPoints,
                ...(p.settings?.grading?.defaultPoints || {}),
              },
            },
            greetings: p.settings?.greetings?.length ? p.settings.greetings : base.settings.greetings,
            vocab: { ...defaultVocabSettings(), ...(p.settings?.vocab || {}) },
            integrations: { ...base.settings.integrations, ...(p.settings?.integrations || {}) },
          },
          vocabulary: Array.isArray(p.vocabulary) ? p.vocabulary : [],
          events: Array.isArray(p.events) ? p.events : [],
          examFolders: Array.isArray(p.examFolders) ? p.examFolders : [],
          learner: {
            ...defaultLearner(),
            ...(p.learner || {}),
            favoriteSubjects: Array.isArray(p.learner?.favoriteSubjects) ? p.learner.favoriteSubjects : [],
            examPrep: { ...defaultLearner().examPrep, ...(p.learner?.examPrep || {}) },
          },
          onboardingDone: Boolean(p.onboardingDone),
        };
      },
      onRehydrateStorage: () => (state, error) => {
        if (error) console.error('Không thể đọc dữ liệu đã lưu:', error);
        // Đừng mở lại phòng thi khi khởi động app: trang đang dở dang không được khôi phục.
        if (state && state.page?.name === 'exam-runner') {
          const inExamRoom = typeof window !== 'undefined' && /^#exam-room=/.test(window.location.hash);
          if (!inExamRoom) useAppStore.setState({ page: { name: 'exams' } });
        }
        state?.setHydrated(true);
      },
    }
  )
);

export function useActiveProvider(): AIProvider | null {
  return useAppStore((state) => state.providers.find((p) => p.id === state.activeProviderId) || null);
}
