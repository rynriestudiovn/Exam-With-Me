import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Atom,
  BookOpen,
  Code2,
  Compass,
  Cpu,
  Dna,
  Dumbbell,
  FilePlus2,
  FlaskConical,
  Globe2,
  GraduationCap,
  Landmark,
  Languages,
  Map as MapIcon,
  Microscope,
  Music,
  Palette,
  Scale,
  Search,
  Shield,
  Sigma,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import type { Question } from '../types';
import { useActiveProvider, useAppStore } from '../store';
import { SUBJECT_OPTIONS, findSubject, type SubjectOption } from '../lib/subjects';
import { generateExamFromText } from '../lib/ai';
import { createEmptyExam } from '../lib/utils';
import { Badge, Button, Input, Modal } from './ui';
import { PracticeQuestions } from './PracticeQuestions';
import { AiNote } from './Vocab';

const ICONS: Record<string, React.ReactNode> = {
  sigma: <Sigma />,
  book: <BookOpen />,
  languages: <Languages />,
  atom: <Atom />,
  flask: <FlaskConical />,
  dna: <Dna />,
  landmark: <Landmark />,
  globe: <Globe2 />,
  scale: <Scale />,
  code: <Code2 />,
  cpu: <Cpu />,
  music: <Music />,
  palette: <Palette />,
  dumbbell: <Dumbbell />,
  shield: <Shield />,
  microscope: <Microscope />,
  users: <Users />,
  compass: <Compass />,
  map: <MapIcon />,
};

export function SubjectHub({ initialSubject }: { initialSubject?: string }) {
  const activeProvider = useActiveProvider();
  const learner = useAppStore((state) => state.learner);
  const updateLearner = useAppStore((state) => state.updateLearner);
  const saveExam = useAppStore((state) => state.saveExam);
  const navigate = useAppStore((state) => state.navigate);
  const toast = useAppStore((state) => state.toast);

  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<SubjectOption | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!initialSubject) return;
    const found = findSubject(initialSubject);
    if (found) setSelected(found);
  }, [initialSubject]);

  const favorite = learner?.favoriteSubjects || [];
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SUBJECT_OPTIONS;
    return SUBJECT_OPTIONS.filter((subject) =>
      [subject.name, subject.shortName, subject.description, subject.keywords, ...subject.topics]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [query]);

  const openSubject = (subject: SubjectOption) => {
    setSelected(subject);
    setQuestions([]);
    setError('');
  };

  const toggleFavorite = (subject: SubjectOption) => {
    const exists = favorite.includes(subject.name);
    updateLearner({
      favoriteSubjects: exists ? favorite.filter((item) => item !== subject.name) : [...favorite, subject.name],
    });
    toast(exists ? `Đã bỏ ${subject.name} khỏi môn yêu thích.` : `Đã thêm ${subject.name} vào môn yêu thích.`, 'success');
  };

  const createExamForSubject = (subject: SubjectOption) => {
    const exam = createEmptyExam('vi');
    exam.title = `Đề ${subject.name}`;
    exam.subject = subject.name;
    exam.description = `Đề luyện tập môn ${subject.name}: ${subject.topics.join(', ')}.`;
    exam.tags = [subject.name];
    saveExam(exam);
    setSelected(null);
    navigate({ name: 'exam-builder', examId: exam.id });
  };

  const askTutor = (subject: SubjectOption) => {
    const prompt = `Hãy là gia sư môn ${subject.name}. Mình đang ôn tập các chủ đề: ${subject.topics.join(', ')}. Hãy tóm tắt kiến thức trọng tâm, các công thức/khái niệm quan trọng và cho mình 3 câu hỏi luyện tập kèm đáp án, giải thích chi tiết.`;
    setSelected(null);
    navigate({ name: 'assistant', prompt });
  };

  const practiceWithAI = async (subject: SubjectOption) => {
    if (loading) return;
    if (!activeProvider) {
      toast('Hãy cấu hình nhà cung cấp AI trong Cài đặt để luyện câu hỏi tự động. Bạn vẫn có thể tạo đề thủ công.', 'info');
      return;
    }
    setLoading(true);
    setError('');
    setQuestions([]);
    try {
      const exam = await generateExamFromText(
        activeProvider,
        `Môn học: ${subject.name}. Chủ đề trọng tâm: ${subject.topics.join('; ')}. Đối tượng: học sinh Việt Nam (${learner?.grade || learner?.year || learner?.role || 'phổ thông'}).`,
        {
          title: `Luyện tập ${subject.name}`,
          subject: subject.name,
          language: 'vi',
          questionCount: 5,
          durationMinutes: 15,
          types: ['mcq', 'truefalse', 'short'],
          difficulty: 'medium',
          instructions: `Tạo 5 câu hỏi luyện tập môn ${subject.name}, bám sát các chủ đề: ${subject.topics.join(', ')}. Câu hỏi rõ ràng, có giải thích đáp án. Với môn Tiếng Anh/Ngoại ngữ có thể dùng câu hỏi song ngữ.`,
        }
      );
      const list = exam.questions.slice(0, 5);
      setQuestions(list);
      toast(`AI đã tạo ${list.length} câu luyện tập môn ${subject.name}.`, 'success');
    } catch (err) {
      const message = String((err as Error).message || err);
      setError(message);
      toast(message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="stack">
      <div className="card card-pad stack">
        <div className="between wrap" style={{ gap: 12 }}>
          <div>
            <div className="eyebrow">Box môn học</div>
            <h3 style={{ fontSize: 19, marginTop: 3 }}>Chọn môn bạn muốn luyện tập</h3>
            <p className="small muted" style={{ marginTop: 4 }}>
              Đủ các môn phổ thông: Toán, Ngữ văn, Tiếng Anh, Vật lí, Hóa học, Sinh học, Lịch sử, Địa lí, GDCD, Tin học,
              Công nghệ, Âm nhạc, Mĩ thuật, Thể chất, Quốc phòng, Ngoại ngữ, KHTN, KHXH, Hướng nghiệp, Giáo dục địa phương...
            </p>
          </div>
          <div className="row wrap" style={{ gap: 8 }}>
            <Badge tone="violet">{SUBJECT_OPTIONS.length} môn học</Badge>
            {favorite.length > 0 && <Badge tone="amber" icon={<Star />}>{favorite.length} môn yêu thích</Badge>}
          </div>
        </div>
        <div className="input-icon" style={{ maxWidth: 460 }}>
          <Search size={16} />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm môn học hoặc chủ đề, ví dụ: Lịch sử, Âm nhạc, Tin học..."
          />
        </div>
        {filtered.length === 0 ? (
          <div className="pill-note">
            <span>Không tìm thấy môn phù hợp với “{query}”. Hãy thử từ khóa khác.</span>
          </div>
        ) : (
          <div className="subject-grid">
            {filtered.map((subject) => {
              const isFav = favorite.includes(subject.name);
              return (
                <article
                  key={subject.id}
                  className="subject-card"
                  role="button"
                  tabIndex={0}
                  onClick={() => openSubject(subject)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') openSubject(subject);
                  }}
                >
                  <div className="subject-card-top">
                    <span
                      className="subject-card-icon"
                      style={{ background: `linear-gradient(135deg, ${subject.color}, ${subject.color2})` }}
                    >
                      {ICONS[subject.icon] || <GraduationCap />}
                    </span>
                    <button
                      type="button"
                      className={`subject-fav ${isFav ? 'active' : ''}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        toggleFavorite(subject);
                      }}
                      title={isFav ? 'Bỏ khỏi môn yêu thích' : 'Thêm vào môn yêu thích'}
                      aria-label={isFav ? 'Bỏ khỏi môn yêu thích' : 'Thêm vào môn yêu thích'}
                    >
                      <Star size={15} fill={isFav ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                  <div className="strong" style={{ fontSize: 15.5 }}>{subject.name}</div>
                  <p className="tiny muted" style={{ lineHeight: 1.55 }}>{subject.description}</p>
                  <div className="subject-card-topics">
                    {subject.topics.slice(0, 3).map((topic) => (
                      <span key={topic} className="subject-topic-tag">{topic}</span>
                    ))}
                    {subject.topics.length > 3 && <span className="subject-topic-tag">+{subject.topics.length - 3}</span>}
                  </div>
                  <div className="subject-card-foot">
                    <span className="tiny muted">Mở môn</span>
                    <ArrowRight size={14} />
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Môn ${selected.name}` : ''}
        subtitle={selected?.description}
        size="xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>Đóng</Button>
            {selected && (
              <>
                <Button variant="secondary" icon={<Sparkles />} onClick={() => askTutor(selected)}>
                  Hỏi Gia sư AI
                </Button>
                <Button variant="secondary" icon={<FilePlus2 />} onClick={() => createExamForSubject(selected)}>
                  Tạo đề môn này
                </Button>
                <Button variant="primary" icon={loading ? undefined : <GraduationCap />} onClick={() => void practiceWithAI(selected)} disabled={loading}>
                  {loading ? <><span className="spinner" /> AI đang tạo câu hỏi...</> : 'Luyện 5 câu bằng AI'}
                </Button>
              </>
            )}
          </>
        }
      >
        {selected && (
          <div className="stack">
            <div className="subject-detail-head">
              <span className="subject-card-icon" style={{ width: 54, height: 54, background: `linear-gradient(135deg, ${selected.color}, ${selected.color2})` }}>
                {ICONS[selected.icon] || <GraduationCap />}
              </span>
              <div className="grow">
                <div className="row wrap" style={{ gap: 6 }}>
                  <Badge tone="violet">{selected.name}</Badge>
                  {favorite.includes(selected.name) && <Badge tone="amber" icon={<Star />}>Môn yêu thích</Badge>}
                </div>
                <p className="small muted" style={{ marginTop: 6 }}>{selected.description}</p>
              </div>
              <Button
                size="sm"
                variant={favorite.includes(selected.name) ? 'primary' : 'secondary'}
                icon={<Star />}
                onClick={() => toggleFavorite(selected)}
              >
                {favorite.includes(selected.name) ? 'Đang yêu thích' : 'Yêu thích'}
              </Button>
            </div>

            <div>
              <div className="eyebrow" style={{ marginBottom: 8 }}>Chủ đề / tính năng trong môn</div>
              <div className="row wrap" style={{ gap: 6 }}>
                {selected.topics.map((topic) => (
                  <span key={topic} className="subject-topic-tag" style={{ fontSize: 12.5, padding: '6px 10px' }}>{topic}</span>
                ))}
              </div>
            </div>

            <div className="grid grid-3" style={{ gap: 8 }}>
              <div className="quick-action" style={{ cursor: 'default' }}>
                <span className="qi"><Sparkles /></span>
                <span><strong>Luyện câu hỏi AI</strong><span>5 câu trắc nghiệm / đúng sai / ngắn</span></span>
              </div>
              <div className="quick-action" style={{ cursor: 'default' }}>
                <span className="qi"><FilePlus2 /></span>
                <span><strong>Tạo đề thi</strong><span>Mở trình tạo đề với môn đã chọn</span></span>
              </div>
              <div className="quick-action" style={{ cursor: 'default' }}>
                <span className="qi"><GraduationCap /></span>
                <span><strong>Gia sư AI</strong><span>Giải thích, công thức, bài tập</span></span>
              </div>
            </div>

            {!activeProvider && (
              <div className="pill-note">
                <Sparkles size={14} />
                <span>
                  Chưa có nhà cung cấp AI. Bạn vẫn tạo đề thủ công được; muốn luyện câu hỏi tự động hãy cấu hình AI trong Cài đặt.
                </span>
              </div>
            )}
            {error && <div className="pill-note danger"><span>{error}</span></div>}
            {loading && (
              <div className="pill-note">
                <span className="spinner" /> <span>AI đang soạn 5 câu hỏi cho môn {selected.name}...</span>
              </div>
            )}
            {questions.length > 0 && (
              <div className="card card-pad stack" style={{ background: 'var(--surface)' }}>
                <div className="between wrap">
                  <div>
                    <div className="eyebrow">Luyện tập cùng AI</div>
                    <h3 style={{ fontSize: 17, marginTop: 2 }}>Câu hỏi môn {selected.name}</h3>
                  </div>
                  <Button size="sm" variant="secondary" icon={<Sparkles />} onClick={() => void practiceWithAI(selected)} disabled={loading}>
                    Tạo bộ câu khác
                  </Button>
                </div>
                <PracticeQuestions key={questions.map((q) => q.id).join(',')} questions={questions} />
              </div>
            )}
            <AiNote />
          </div>
        )}
      </Modal>
    </div>
  );
}
