export type QuestionType =
  | 'mcq'
  | 'listening'
  | 'truefalse'
  | 'short'
  | 'fillblank'
  | 'essay'
  | 'speaking'
  | 'coding';

export interface TextStyle {
  fontFamily?: string;
  fontSize?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

export type PaperKind = 'a4' | 'lined' | 'grid' | 'exam' | 'note';

export interface EssayPaper {
  kind: PaperKind;
  background?: string;
  fontFamily?: string;
  fontSize?: number;
  textColor?: string;
}

export interface ListeningConfig {
  audio?: MediaItem;
  introTitle?: string;
  introContent?: string;
  instructions?: string;
  titleStyle?: TextStyle;
  contentStyle?: TextStyle;
  instructionStyle?: TextStyle;
  /** Số lần nghe tối đa. 0 = không giới hạn. */
  maxPlays?: number;
  initialVolume?: number;
  /** Cho phép tua lại trong bài đang phát. */
  allowSeek?: boolean;
}

export type SectionKind = 'general' | 'reading' | 'listening' | 'writing' | 'speaking';

export interface ExamSection {
  id: string;
  /** Loại phần thi: Reading và Listening là hai phần riêng biệt. */
  kind?: SectionKind;
  title: string;
  description?: string;
  format?: TextStyle;
  /** Đoạn văn bài đọc (hiển thị chia đôi màn hình khi làm bài). */
  passage?: string;
  passageFormat?: TextStyle;
  listening?: ListeningConfig;
  essayPaper?: EssayPaper;
  questionIds: string[];
}

export interface PreExamConfig {
  enabled: boolean;
  requireName: boolean;
  requireId: boolean;
  requireCode: boolean;
  /** Yêu cầu nhập số báo danh. */
  requireSbd?: boolean;
  /** Yêu cầu nhập mã đề. */
  requireExamCode?: boolean;
  /** Mã xác thực (để trống = không kiểm tra). */
  code?: string;
  instructions?: string;
}

export interface ExamAccess {
  /** null hoặc 0 = không giới hạn số lần làm bài. */
  maxAttempts?: number | null;
  leaderboard?: boolean;
  leaderboardMetric?: 'score' | 'time' | 'accuracy';
}

export interface FillBlank {
  id: string;
  accepted: string[];
}

export interface FillBlankQuestion extends BaseQuestion {
  type: 'fillblank';
  /** Nội dung có chỗ trống đánh dấu [[1]], [[2]]... */
  blanks: FillBlank[];
  /** Ngân hàng từ để kéo thả. Rỗng = học viên tự gõ. */
  wordBank?: string[];
}

export type MediaKind = 'image' | 'audio' | 'video';

export interface MediaItem {
  id: string;
  kind: MediaKind;
  name?: string;
  /** Remote URL (https://...) */
  url?: string;
  /** Local data URL (data:image/..., data:audio/..., data:video/...) */
  data?: string;
}

export interface BaseQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  points: number;
  explanation?: string;
  media?: MediaItem[];
}

export interface McqQuestion extends BaseQuestion {
  type: 'mcq' | 'listening';
  options: string[];
  correctIndex: number;
}

export interface TrueFalseStatement {
  id: string;
  text: string;
  correct: boolean;
}

export interface TrueFalseQuestion extends BaseQuestion {
  type: 'truefalse';
  statements: TrueFalseStatement[];
}

export interface ShortQuestion extends BaseQuestion {
  type: 'short';
  acceptedAnswers: string[];
}

export interface EssayQuestion extends BaseQuestion {
  type: 'essay';
  sampleAnswer?: string;
  minWords?: number;
  requireImage?: boolean;
}

export interface SpeakingPart1Topic {
  id: string;
  /** Tên chủ đề, ví dụ: Hometown / Daily routine */
  topic: string;
  /** Các câu hỏi giám khảo hỏi trong chủ đề này */
  questions: string[];
}

export interface SpeakingCueCard {
  topic: string;
  cuePoints: string[];
  prepSeconds: number;
  speakSeconds: number;
  /** Bài nói mẫu / dàn ý của giáo viên */
  sampleTalk?: string;
}

export interface SpeakingDocument {
  id: string;
  name: string;
  text: string;
}

export interface SpeakingConfig {
  /** Bật định dạng thi nói 3 phần (giống IELTS Speaking). */
  enabled: boolean;
  /** Lời mở đầu của giám khảo (chào hỏi, giới thiệu bản thân). */
  intro?: string;
  /** Phần 1: chào hỏi, giới thiệu bản thân và trò chuyện các chủ đề đời sống. */
  part1: SpeakingPart1Topic[];
  /** Phần 2: nói theo chủ đề (cue card). */
  part2: SpeakingCueCard;
  /** Phần 3: trả lời câu hỏi thảo luận. */
  part3: string[];
  /** Tài liệu giáo viên đính kèm (DOCX/PDF/TXT) để AI làm ngữ cảnh. */
  documents?: SpeakingDocument[];
  /** Lời kết của giám khảo. */
  closing?: string;
  /** 'ai' = AI trong ứng dụng đóng vai giám khảo; 'offline' = hệ thống tự dẫn dắt. */
  examinerMode: 'ai' | 'offline';
  /** Giọng đọc câu hỏi (en-US / en-GB / vi-VN). */
  voice?: string;
}

export interface SpeakingTurnRecord {
  id: string;
  part: 1 | 2 | 3;
  /** Câu hỏi / đề bài của giám khảo. */
  question: string;
  /** Lời giám khảo (phản hồi + câu hỏi). */
  examinerSay: string;
  /** Câu trả lời của học viên (bản chép lời). */
  answer: string;
  durationSec: number;
}

export interface SpeakingQuestion extends BaseQuestion {
  type: 'speaking';
  topic: string;
  cuePoints: string[];
  prepSeconds: number;
  speakSeconds: number;
  followUps: string[];
  greetingId?: string;
  sampleAnswer?: string;
  /** Cấu hình thi nói 3 phần (tùy chọn; nếu không có sẽ dùng giao diện cũ). */
  speakingConfig?: SpeakingConfig;
}

export interface CodingQuestion extends BaseQuestion {
  type: 'coding';
  language: string;
  starterCode: string;
  expectedOutput?: string;
}

export type Question =
  | McqQuestion
  | TrueFalseQuestion
  | ShortQuestion
  | FillBlankQuestion
  | EssayQuestion
  | SpeakingQuestion
  | CodingQuestion;

export type ExamLanguage = 'vi' | 'en' | 'other';

export interface Exam {
  id: string;
  title: string;
  subject: string;
  description: string;
  language: ExamLanguage;
  durationMinutes: number;
  timeMode: 'duration' | 'deadline';
  deadline?: string;
  questions: Question[];
  tags: string[];
  format?: TextStyle;
  sections?: ExamSection[];
  preExam?: PreExamConfig;
  access?: ExamAccess;
  /** ID đề trên kho đề cộng đồng (nếu đề được làm từ kho cộng đồng). */
  communityId?: string;
  /** Thư mục chứa đề. */
  folderId?: string;
  /** Mã đề thi cố định. Để trống = tự động tạo mã cho mỗi lượt làm bài. */
  examCode?: string;
  /** Xáo trộn thứ tự câu hỏi khi làm bài. */
  shuffleQuestions?: boolean;
  /** Xáo trộn thứ tự phương án trả lời (A, B, C, D). */
  shuffleOptions?: boolean;
  /** Giới hạn số câu hỏi mỗi lượt làm bài (1–100). Trống/0 = làm toàn bộ đề. */
  questionLimit?: number;
  createdAt: string;
  updatedAt: string;
}

export interface EssayAnswer {
  text: string;
  /** Nội dung định dạng HTML từ trình soạn thảo giấy viết. */
  html?: string;
  images: string[];
  paper?: EssayPaper;
}

export interface SpeakingAnswer {
  transcript: string;
  liveTranscript?: string;
  audioDataUrl?: string;
  durationSec: number;
  followUpNotes?: string;
  stoppedAt?: string;
  transcriptDownloaded?: boolean;
  /** Các lượt hỏi–đáp trong phòng thi nói 3 phần. */
  turns?: SpeakingTurnRecord[];
  /** Nhận xét của giám khảo AI sau khi kết thúc. */
  feedback?: string;
  /** Đã hoàn thành đủ 3 phần. */
  completed?: boolean;
}

export interface CodingAnswer {
  code: string;
}

export type AnswerValue =
  | number
  | string
  | Record<string, boolean | null>
  | EssayAnswer
  | SpeakingAnswer
  | CodingAnswer
  | null;

export type AnswerMap = Record<string, AnswerValue>;

export interface Attempt {
  id: string;
  examId: string;
  examTitle: string;
  examSnapshot: Exam;
  startedAt: string;
  submittedAt: string;
  timeSpentSec: number;
  answers: AnswerMap;
  autoScore: number;
  autoScores?: Record<string, number>;
  manualScores: Record<string, number>;
  aiFeedback: Record<string, string>;
  overallFeedback?: string;
  maxScore: number;
  status: 'submitted' | 'graded';
  candidate?: { name?: string; id?: string; sbd?: string; examCode?: string };
  /** Phân tích & sửa lỗi bài làm bằng AI (dạng markdown). */
  aiAnalysis?: string;
}

export interface CommunityExamSummary {
  id: string;
  title: string;
  subject: string;
  description: string;
  language: ExamLanguage;
  durationMinutes: number;
  questionCount: number;
  author: string;
  maxAttempts: number | null;
  leaderboard: boolean;
  leaderboardMetric: 'score' | 'time' | 'accuracy';
  createdAt: string;
  attemptCount?: number;
}

export interface CommunityExamDetail extends CommunityExamSummary {
  exam: Exam;
}

export interface LeaderboardEntry {
  id: string;
  candidateName: string;
  score: number;
  maxScore: number;
  timeSpentSec: number;
  submittedAt: string;
}

export type AIProviderKind = 'openai' | 'gemini' | 'anthropic';

export interface AIProvider {
  id: string;
  name: string;
  kind: AIProviderKind;
  baseUrl: string;
  apiKey: string;
  model: string;
  transcriptionModel?: string;
  temperature?: number;
  createdAt: string;
}

export interface Greeting {
  id: string;
  label: string;
  text: string;
}

export interface GradingSettings {
  defaultPoints: Record<QuestionType, number>;
  negativeMarking: number;
  passPercent: number;
  scoreScale: 10 | 100;
  autoDownloadOnSubmit: boolean;
}

export interface ProfileLink {
  id: string;
  label: string;
  url: string;
}

export type AvatarStyle =
  | { type: 'preset'; preset: string }
  | { type: 'image'; dataUrl: string; rawDataUrl?: string; zoom?: number; rotation?: number; offsetX?: number; offsetY?: number };

export interface ProfileCover {
  /** 'color' dùng color + color2 (gradient nếu có), 'image' dùng dataUrl. */
  type: 'color' | 'image';
  color?: string;
  color2?: string;
  dataUrl?: string;
}

export interface UserProfile {
  displayName: string;
  /** Mô tả ngắn, tối đa 300 kí tự. */
  bio: string;
  /** Vai trò / giới thiệu ngắn dưới tên. */
  tagline?: string;
  links: ProfileLink[];
  avatar: AvatarStyle;
  cover: ProfileCover;
  updatedAt?: string;
}

export interface AnnouncementLink {
  id: string;
  url: string;
}

export interface AnnouncementStyle {
  fontFamily?: string;
  fontSize?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
}

export interface Announcement {
  id: string;
  title: string;
  category: 'update' | 'tournament' | 'bugfix' | 'announcement';
  summary?: string;
  /** Nội dung dạng văn bản có **đậm**, *nghiêng*, `code`, bảng markdown, $LaTeX$. */
  body: string;
  author?: string;
  published: boolean;
  pinned: boolean;
  accentColor?: string;
  backgroundColor?: string;
  backgroundImage?: string;
  logoUrl?: string;
  imageUrl?: string;
  videoUrl?: string;
  links: AnnouncementLink[];
  titleStyle?: AnnouncementStyle;
  bodyStyle?: AnnouncementStyle;
  createdAt: string;
  updatedAt: string;
}

export interface ChatAttachment {
  id: string;
  name: string;
  mime: string;
  size: number;
  kind: 'image' | 'file';
  /** Với ảnh: data URL đã nén. */
  dataUrl?: string;
  /** Với tệp văn bản: nội dung đã trích xuất. */
  text?: string;
}

export type AppTheme = 'dark' | 'light' | 'matcha' | 'mono' | 'glass';

export type VocabStatus = 'new' | 'learning' | 'known';

export interface VocabEntry {
  id: string;
  word: string;
  /** Từ loại: noun, verb, adjective... */
  partOfSpeech?: string;
  phonetic?: string;
  /** Trình độ ước lượng CEFR: A1, A2, B1, B2, C1, C2. */
  level?: string;
  meaningVi?: string;
  explanation?: string;
  examples?: string[];
  status: VocabStatus;
  savedAt: string;
}

export interface VocabSettings {
  /** Hiển thị trình độ tiếng Anh của từ. */
  showLevel: boolean;
  /** Hiển thị phiên âm IPA. */
  showIpa: boolean;
  /** Tự phát âm khi tra từ. */
  autoSpeak: boolean;
  /** Giọng đọc (tên voice trình duyệt/hệ thống; rỗng = mặc định). */
  voice: string;
  /** Tốc độ đọc 0.6 - 1.4. */
  rate: number;
  /** Tự động gạch chân từ đã lưu (mới/đang học) khi luyện tập. Không áp dụng trong phòng thi. */
  underlineWords: boolean;
  /** Bật công cụ web (Google / YouTube) trong ứng dụng. */
  webTools: boolean;
}

export interface StudyEvent {
  id: string;
  title: string;
  date: string;
  note?: string;
  createdAt: string;
}

export interface IntegrationSettings {
  /** Google OAuth Client ID cho bản web (Web application). */
  googleWebClientId: string;
  /** Google OAuth Client ID cho bản desktop (Desktop app, PKCE loopback). */
  googleDesktopClientId: string;
  /** Site key công khai của Cloudflare Turnstile (CAPTCHA miễn phí). */
  turnstileSiteKey: string;
  /** API key YouTube Data API v3 (tùy chọn; không bắt buộc vì app có tìm kiếm dự phòng). */
  youtubeApiKey: string;
}

export interface ExamPrepPlan {
  hasExam: boolean;
  examName: string;
  examDate: string;
}

export interface LearnerProfile {
  /** thcs | thpt | university | college | adult | other */
  role: string;
  schoolName: string;
  schoolAddress: string;
  schoolMapUrl: string;
  /** cong-lap | chuyen | tu-thuc | quoc-te | bo-tuc | nghe | khac */
  schoolType: string;
  grade: string;
  year: string;
  favoriteSubjects: string[];
  examPrep: ExamPrepPlan;
  completedAt?: string;
}

export interface AppSettings {
  displayName: string;
  theme: AppTheme;
  accent: 'violet' | 'cyan' | 'rose' | 'amber';
  grading: GradingSettings;
  notificationsEnabled: boolean;
  autoCheckUpdates: boolean;
  updateFeedUrl: string;
  greetings: Greeting[];
  /** Bật phân tích & sửa lỗi bài làm bằng AI. */
  aiCorrection: boolean;
  vocab: VocabSettings;
  integrations: IntegrationSettings;
}

export interface Milestone {
  id: string;
  title: string;
  description?: string;
  dueDate?: string;
  done: boolean;
}

export interface Roadmap {
  id: string;
  title: string;
  description: string;
  color: string;
  targetDate?: string;
  milestones: Milestone[];
  createdAt: string;
}

export interface MindmapNode {
  id: string;
  parentId: string | null;
  text: string;
  note?: string;
  color?: string;
  image?: string;
}

export interface Mindmap {
  id: string;
  title: string;
  nodes: MindmapNode[];
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  title: string;
  notes?: string;
  dueDate?: string;
  priority: 'low' | 'medium' | 'high';
  done: boolean;
  createdAt: string;
}

export interface Goal {
  id: string;
  title: string;
  description?: string;
  targetDate?: string;
  progress: number;
  done: boolean;
  createdAt: string;
}

export interface DocumentItem {
  id: string;
  name: string;
  type: string;
  size: number;
  text?: string;
  dataUrl?: string;
  addedAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  kind: 'info' | 'success' | 'warning' | 'update';
  createdAt: string;
  read: boolean;
  link?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  attachments?: ChatAttachment[];
}

export interface Toast {
  id: string;
  message: string;
  kind: 'success' | 'error' | 'info';
}

export type PageName =
  | 'dashboard'
  | 'exams'
  | 'practice'
  | 'study'
  | 'announcements'
  | 'profile'
  | 'community'
  | 'exam-builder'
  | 'exam-runner'
  | 'result'
  | 'history'
  | 'roadmaps'
  | 'mindmaps'
  | 'tasks'
  | 'goals'
  | 'documents'
  | 'assistant'
  | 'settings';

export interface PageState {
  name: PageName;
  examId?: string;
  attemptId?: string;
  mindmapId?: string;
  /** Làm đề ngẫu nhiên: tự xáo trộn và cấp mã đề tự động. */
  random?: boolean;
  /** Môn học cần mở sẵn (từ trang chủ / onboarding). */
  subject?: string;
  /** Câu hỏi gợi ý điền sẵn vào Gia sư AI. */
  prompt?: string;
}

export interface ExamFolder {
  id: string;
  name: string;
  createdAt: string;
}

export interface UpdateState {
  status: 'idle' | 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error' | 'dev';
  version?: string;
  percent?: number;
  message?: string;
}

export interface AppData {
  settings: AppSettings;
  profile: UserProfile;
  providers: AIProvider[];
  activeProviderId: string | null;
  exams: Exam[];
  attempts: Attempt[];
  roadmaps: Roadmap[];
  mindmaps: Mindmap[];
  tasks: Task[];
  goals: Goal[];
  documents: DocumentItem[];
  notifications: AppNotification[];
  chat: ChatMessage[];
  vocabulary: VocabEntry[];
  events: StudyEvent[];
  examFolders: ExamFolder[];
  learner: LearnerProfile;
  onboardingDone: boolean;
}

export interface ExamGenerationOptions {
  title?: string;
  subject?: string;
  language: ExamLanguage;
  questionCount: number;
  durationMinutes: number;
  types: QuestionType[];
  difficulty: 'easy' | 'medium' | 'hard' | 'mixed';
  instructions?: string;
  /** Tự động để AI nhận diện dạng đề và chọn loại câu phù hợp. */
  autoDetect?: boolean;
  /** Số câu mong muốn cho từng dạng (tùy chọn). */
  typeCounts?: Partial<Record<QuestionType, number>>;
}

export interface ExamSourceAnalysis {
  title: string;
  subject: string;
  examType: string;
  language: ExamLanguage;
  difficulty: 'easy' | 'medium' | 'hard' | 'mixed';
  durationMinutes: number;
  questionCount: number;
  typeCounts: Partial<Record<QuestionType, number>>;
  summary: string;
  notes: string[];
}
