import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookMarked,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  FileText,
  FolderOpen,
  Globe2,
  Library,
  Play,
  Search,
  Sparkles,
  Youtube,
} from 'lucide-react';
import { useAppStore } from '../store';
import { copyText } from '../lib/utils';
import { parseYouTubeId } from '../lib/practice';
import { youtubeEmbedSrc } from '../lib/youtubeEmbed';
import { readWebPage, searchWeb, searchYouTube, type WebReadResult, type WebSearchResult, type YouTubeSearchItem } from '../lib/studyApi';
import { Badge, Button, Input, Modal, PageHead } from '../components/ui';

type StudyTab = 'browser' | 'library';
type BrowserEngine = 'youtube' | 'web';
type LibraryCategory = 'all' | 'sgk' | 'docs' | 'books';

interface LibraryResource {
  id: string;
  title: string;
  url: string;
  category: Exclude<LibraryCategory, 'all'>;
  note: string;
  description: string;
  tags: string[];
  featured?: boolean;
}

const YOUTUBE_SUGGESTIONS = ['Toán 10', 'Ngữ văn 12', 'Tiếng Anh giao tiếp', 'Vật lí 12', 'Hóa học 11', 'Lịch sử Việt Nam', 'Địa lí 12', 'Tin học Python', 'Âm nhạc cơ bản'];
const WEB_SUGGESTIONS = ['Toán 10 bài tập', 'soạn văn 12', 'ngữ pháp tiếng Anh', 'Lịch sử Việt Nam', 'Địa lí 12', 'Tin học Python', 'SGK Kết nối tri thức'];

const LIBRARY_RESOURCES: LibraryResource[] = [
  {
    id: 'sgkai',
    title: 'SGK AI — Sách Giáo Khoa AI',
    url: 'https://sgkai.app/khoi',
    category: 'sgk',
    note: 'Sách Giáo Khoa',
    description: 'Hỏi đáp và tra cứu sách giáo khoa theo khối lớp bằng AI. Mở trực tiếp trong cửa sổ trình duyệt của app.',
    tags: ['SGK AI', 'Hỏi đáp SGK', 'Theo khối'],
    featured: true,
  },
  {
    id: 'vietjack',
    title: 'VietJack — Giải SGK & đề thi',
    url: 'https://vietjack.com',
    category: 'sgk',
    note: 'Sách Giáo Khoa',
    description: 'Lời giải sách giáo khoa, soạn văn, đề thi và tài liệu ôn tập từ lớp 1 đến lớp 12.',
    tags: ['Giải SGK', 'Soạn văn', 'Đề thi'],
  },
  {
    id: 'loigiaihay',
    title: 'Loigiaihay — Giải bài tập SGK',
    url: 'https://loigiaihay.com',
    category: 'sgk',
    note: 'Sách Giáo Khoa',
    description: 'Tổng hợp lời giải bài tập sách giáo khoa, sách bài tập các môn học phổ thông.',
    tags: ['Giải bài tập', 'Phổ thông'],
  },
  {
    id: 'tech12h',
    title: 'Tech12h — Soạn bài & giải SGK',
    url: 'https://tech12h.com',
    category: 'sgk',
    note: 'Sách Giáo Khoa',
    description: 'Soạn văn, giải bài tập SGK, tài liệu ôn thi theo chương trình mới.',
    tags: ['Soạn văn', 'SGK mới'],
  },
  {
    id: 'hoc10',
    title: 'Hoc10 — Học liệu số',
    url: 'https://hoc10.vn',
    category: 'sgk',
    note: 'Sách Giáo Khoa',
    description: 'Nền tảng học liệu số, bài giảng và sách điện tử hỗ trợ học tập phổ thông.',
    tags: ['Học liệu số', 'Sách điện tử'],
  },
  {
    id: 'vndoc',
    title: 'VnDoc — Tài liệu & đề thi',
    url: 'https://vndoc.com',
    category: 'docs',
    note: 'Tài liệu',
    description: 'Thư viện tài liệu, đề thi, giáo án, bài tập và văn mẫu cho học sinh, giáo viên.',
    tags: ['Tài liệu', 'Đề thi', 'Văn mẫu'],
  },
  {
    id: 'thuvienhoclieu',
    title: 'Thư viện Học liệu',
    url: 'https://thuvienhoclieu.com',
    category: 'docs',
    note: 'Tài liệu',
    description: 'Đề thi, giáo án, chuyên đề và tài liệu ôn thi THCS – THPT miễn phí.',
    tags: ['Chuyên đề', 'Đề thi', 'THPT'],
  },
  {
    id: 'olm',
    title: 'OLM — Học và luyện tập',
    url: 'https://olm.vn',
    category: 'docs',
    note: 'Tài liệu',
    description: 'Kho bài giảng, bài luyện tập và kiểm tra trực tuyến các môn phổ thông.',
    tags: ['Bài giảng', 'Luyện tập'],
  },
  {
    id: 'openstax',
    title: 'OpenStax — Sách giáo khoa mở',
    url: 'https://openstax.org',
    category: 'books',
    note: 'Sách truyện / Sách mở',
    description: 'Sách giáo khoa đại học miễn phí, hợp pháp từ Đại học Rice (Toán, Lý, Hóa, Sinh, Kinh tế...).',
    tags: ['Sách mở', 'Đại học', 'Miễn phí'],
  },
  {
    id: 'gutenberg',
    title: 'Project Gutenberg — Sách văn học miễn phí',
    url: 'https://www.gutenberg.org',
    category: 'books',
    note: 'Sách truyện',
    description: 'Hơn 70.000 sách văn học, truyện, tài liệu hết thời hạn bản quyền, đọc và tải miễn phí.',
    tags: ['Truyện', 'Văn học', 'Song ngữ Anh'],
  },
  {
    id: 'wikisource',
    title: 'Wikisource tiếng Việt',
    url: 'https://vi.wikisource.org',
    category: 'books',
    note: 'Sách truyện / Văn bản',
    description: 'Thư viện văn bản, tác phẩm văn học và tài liệu tham khảo miễn phí bằng tiếng Việt.',
    tags: ['Văn học Việt Nam', 'Văn bản'],
  },
  {
    id: 'openlibrary',
    title: 'Open Library — Thư viện sách mở',
    url: 'https://openlibrary.org',
    category: 'books',
    note: 'Sách truyện / Tài liệu',
    description: 'Thư viện sách trực tuyến miễn phí: mượn sách điện tử, tra cứu sách theo chủ đề.',
    tags: ['Thư viện mở', 'Sách điện tử'],
  },
  {
    id: 'archive',
    title: 'Internet Archive — Sách & tài liệu số',
    url: 'https://archive.org',
    category: 'books',
    note: 'Tài liệu / Sách truyện',
    description: 'Kho sách số, tài liệu, báo chí và tài nguyên học tập phi lợi nhuận.',
    tags: ['Lưu trữ', 'Sách số'],
  },
];

function openInBrowserWindow(url: string, title?: string) {
  if (window.desktop?.openBrowser) {
    void window.desktop.openBrowser({ url, title }).catch(() => window.open(url, '_blank', 'noopener,noreferrer'));
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

function looksLikeUrl(value: string): boolean {
  return /^(https?:\/\/|www\.)/i.test(value.trim());
}

export function Study() {
  const navigate = useAppStore((state) => state.navigate);
  const toast = useAppStore((state) => state.toast);
  const documentsCount = useAppStore((state) => state.documents.length);

  const [tab, setTab] = useState<StudyTab>('browser');

  /* Browser state */
  const [engine, setEngine] = useState<BrowserEngine>('youtube');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [browserError, setBrowserError] = useState('');
  const [ytResults, setYtResults] = useState<YouTubeSearchItem[]>([]);
  const [webResults, setWebResults] = useState<WebSearchResult[]>([]);
  const [activeVideo, setActiveVideo] = useState<{ id: string; title: string } | null>(null);
  const [reader, setReader] = useState<WebReadResult | null>(null);
  const [readerOpen, setReaderOpen] = useState(false);
  const [readerLoading, setReaderLoading] = useState(false);
  const [readerError, setReaderError] = useState('');

  /* Library state */
  const [libraryCategory, setLibraryCategory] = useState<LibraryCategory>('all');
  const [libraryQuery, setLibraryQuery] = useState('');
  const [copied, setCopied] = useState(false);

  const filteredResources = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase();
    return LIBRARY_RESOURCES.filter((item) => {
      if (libraryCategory !== 'all' && item.category !== libraryCategory) return false;
      if (!q) return true;
      return [item.title, item.note, item.description, item.url, ...item.tags].join(' ').toLowerCase().includes(q);
    });
  }, [libraryCategory, libraryQuery]);

  const playYouTube = (id: string, title = 'Video YouTube') => {
    setActiveVideo({ id, title });
    setBrowserError('');
  };

  const runSearch = async (rawQuery?: string) => {
    const value = (rawQuery ?? query).trim();
    if (!value) return;
    setQuery(value);
    setBrowserError('');

    if (engine === 'youtube') {
      const directId = parseYouTubeId(value) || (/^[\w-]{11}$/.test(value) ? value : null);
      if (directId) {
        playYouTube(directId, 'Video YouTube đã dán link');
        return;
      }
      if (looksLikeUrl(value)) {
        openInBrowserWindow(value, 'YouTube');
        return;
      }
      setSearching(true);
      setActiveVideo(null);
      try {
        const results = await searchYouTube(value);
        setYtResults(results);
        if (!results.length) {
          setBrowserError('Không tìm thấy video phù hợp. Bạn có thể mở YouTube trong cửa sổ trình duyệt để tìm thêm.');
        }
      } catch (error) {
        setBrowserError(String((error as Error).message || error));
      } finally {
        setSearching(false);
      }
      return;
    }

    // Web engine
    if (looksLikeUrl(value)) {
      const url = /^https?:\/\//i.test(value) ? value : `https://${value}`;
      void openReader(url);
      return;
    }
    setSearching(true);
    setWebResults([]);
    try {
      const results = await searchWeb(value);
      setWebResults(results);
      if (!results.length) {
        setBrowserError('Không tìm thấy kết quả phù hợp. Hãy thử từ khóa khác hoặc mở trình duyệt.');
      }
    } catch (error) {
      setBrowserError(String((error as Error).message || error));
    } finally {
      setSearching(false);
    }
  };

  const openReader = async (url: string) => {
    setReaderOpen(true);
    setReaderLoading(true);
    setReaderError('');
    setReader(null);
    try {
      const page = await readWebPage(url);
      setReader(page);
    } catch (error) {
      setReaderError(String((error as Error).message || error));
    } finally {
      setReaderLoading(false);
    }
  };

  const openYouTubeSearchInBrowser = () => {
    const q = query.trim() || 'bài giảng';
    openInBrowserWindow(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, 'YouTube');
  };

  const copyReader = async () => {
    if (!reader) return;
    const ok = await copyText(`${reader.title}\n${reader.url}\n\n${reader.text}`);
    setCopied(ok);
    toast(ok ? 'Đã sao chép nội dung trang.' : 'Không sao chép được nội dung.', ok ? 'success' : 'error');
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div>
      <PageHead
        eyebrow="Học tập"
        title="Phòng học tập"
        description="Trình duyệt YouTube/Web hoạt động ngay trong app và Kho tài liệu: Sách Giáo Khoa AI, sách giáo khoa, tài liệu, sách truyện từ các nguồn mở."
        actions={<Badge tone="violet" icon={<Library />}>Học mọi lúc, mọi nơi</Badge>}
      />

      <div className="study-tab-grid">
        <button type="button" className={`study-tab-card ${tab === 'browser' ? 'active' : ''}`} onClick={() => setTab('browser')}>
          <span className="stat-icon"><Globe2 /></span>
          <span>
            <strong>Trình duyệt</strong>
            <span className="tiny muted">YouTube / Web tìm kiếm, nghe video và đọc trang ngay trong app — không bị kẹt CAPTCHA Google.</span>
          </span>
        </button>
        <button type="button" className={`study-tab-card ${tab === 'library' ? 'active' : ''}`} onClick={() => setTab('library')}>
          <span className="stat-icon"><BookMarked /></span>
          <span>
            <strong>Kho tài liệu</strong>
            <span className="tiny muted">Sách Giáo Khoa, SGK AI, Tài liệu, Sách truyện và tài liệu của bạn.</span>
          </span>
        </button>
      </div>

      {tab === 'browser' && (
        <div className="stack" style={{ marginTop: 16 }}>
          <section className="card card-pad stack">
            <div className="between wrap" style={{ gap: 12 }}>
              <div>
                <div className="eyebrow">Box Trình duyệt</div>
                <h3 style={{ fontSize: 19, marginTop: 3 }}>{engine === 'youtube' ? 'YouTube trong ứng dụng' : 'Web trong ứng dụng'}</h3>
                <p className="small muted" style={{ marginTop: 4 }}>
                  {engine === 'youtube'
                    ? 'Tìm video bài giảng, dán link YouTube hoặc ID 11 ký tự để phát ngay trong app. Không dùng khung tìm kiếm cũ (nguyên nhân lỗi 404).'
                    : 'Tìm kiếm bằng máy chủ của ứng dụng, đọc nội dung ngay trong app hoặc mở cửa sổ trình duyệt riêng. Không nhúng Google trong iframe nên không bị CAPTCHA.'}
                </p>
              </div>
              <div className="row wrap" style={{ gap: 8 }}>
                <button type="button" className={`chip-btn ${engine === 'youtube' ? 'active' : ''}`} onClick={() => { setEngine('youtube'); setBrowserError(''); }}>
                  <Youtube size={15} /> YouTube
                </button>
                <button type="button" className={`chip-btn ${engine === 'web' ? 'active' : ''}`} onClick={() => { setEngine('web'); setBrowserError(''); }}>
                  <Globe2 size={15} /> Web
                </button>
              </div>
            </div>

            <div className="row wrap" style={{ gap: 8 }}>
              <div className="input-icon grow" style={{ minWidth: 240 }}>
                <Search size={16} />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void runSearch();
                  }}
                  placeholder={engine === 'youtube' ? 'Tìm video bài giảng hoặc dán link YouTube...' : 'Tìm kiếm web hoặc dán URL trang cần đọc...'}
                />
              </div>
              <Button variant="primary" icon={engine === 'youtube' ? <Youtube /> : <Globe2 />} onClick={() => void runSearch()} disabled={searching || !query.trim()}>
                {searching ? 'Đang tìm...' : 'Tìm trong app'}
              </Button>
              {engine === 'youtube' ? (
                <Button variant="secondary" icon={<ExternalLink />} onClick={openYouTubeSearchInBrowser}>
                  Mở YouTube trong cửa sổ
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  icon={<ExternalLink />}
                  onClick={() => {
                    const value = query.trim();
                    if (!value) return;
                    const url = looksLikeUrl(value) ? (/^https?:\/\//i.test(value) ? value : `https://${value}`) : `https://www.bing.com/search?q=${encodeURIComponent(value)}`;
                    openInBrowserWindow(url, 'Trình duyệt');
                  }}
                >
                  Mở cửa sổ trình duyệt
                </Button>
              )}
            </div>

            <div className="row wrap" style={{ gap: 6 }}>
              <span className="tiny muted" style={{ marginRight: 2 }}>Gợi ý nhanh:</span>
              {(engine === 'youtube' ? YOUTUBE_SUGGESTIONS : WEB_SUGGESTIONS).map((item) => (
                <button key={item} type="button" className="subject-topic-tag" style={{ cursor: 'pointer' }} onClick={() => void runSearch(item)}>
                  {item}
                </button>
              ))}
            </div>

            {browserError && <div className="pill-note warning"><span>{browserError}</span></div>}

            {engine === 'youtube' && activeVideo && (
              <div className="stack" style={{ gap: 10 }}>
                <div className="between wrap" style={{ gap: 8 }}>
                  <div>
                    <div className="eyebrow">Đang phát trong app</div>
                    <div className="strong" style={{ fontSize: 15 }}>{activeVideo.title}</div>
                  </div>
                  <div className="row wrap" style={{ gap: 6 }}>
                    <Button size="sm" variant="secondary" icon={<ExternalLink />} onClick={() => openInBrowserWindow(`https://www.youtube.com/watch?v=${activeVideo.id}`, activeVideo.title)}>
                      Mở cửa sổ YouTube
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setActiveVideo(null)}>Đóng video</Button>
                  </div>
                </div>
                <div className="youtube-embed">
                  <iframe
                    key={activeVideo.id}
                    src={youtubeEmbedSrc(activeVideo.id)}
                    title={activeVideo.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                  />
                </div>
                <div className="hint">
                  Không xem được video? Bấm “Mở cửa sổ YouTube” để phát trong cửa sổ trình duyệt riêng của app.
                </div>
              </div>
            )}

            {engine === 'youtube' && ytResults.length > 0 && (
              <div className="study-result-grid">
                {ytResults.map((item) => (
                  <article key={item.videoId} className="study-video-card">
                    <button type="button" className="study-thumb" onClick={() => playYouTube(item.videoId, item.title)} aria-label={`Phát ${item.title}`}>
                      <img src={item.thumbnail} alt="" loading="lazy" />
                      <span className="study-play"><Play size={18} fill="currentColor" /></span>
                      {item.duration && <span className="study-duration">{item.duration}</span>}
                    </button>
                    <div className="stack-sm" style={{ gap: 4 }}>
                      <button type="button" className="study-video-title" onClick={() => playYouTube(item.videoId, item.title)}>{item.title}</button>
                      <div className="tiny muted">{item.channel}</div>
                      <div className="row wrap" style={{ gap: 6 }}>
                        <Button size="sm" variant="primary" icon={<Play />} onClick={() => playYouTube(item.videoId, item.title)}>Phát trong app</Button>
                        <Button size="sm" variant="ghost" icon={<ExternalLink />} onClick={() => openInBrowserWindow(`https://www.youtube.com/watch?v=${item.videoId}`, item.title)}>YouTube</Button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {engine === 'web' && webResults.length > 0 && (
              <div className="study-web-results">
                {webResults.map((item, index) => (
                  <article key={`${item.url}-${index}`} className="study-web-result">
                    <div className="study-web-result-main">
                      <div className="row wrap" style={{ gap: 6 }}>
                        <Badge tone="slate">{item.site || 'web'}</Badge>
                      </div>
                      <button type="button" className="study-web-title" onClick={() => void openReader(item.url)}>{item.title}</button>
                      <div className="tiny muted line-clamp-1">{item.url}</div>
                      {item.snippet && <p className="small muted" style={{ marginTop: 4, lineHeight: 1.55 }}>{item.snippet}</p>}
                    </div>
                    <div className="row wrap" style={{ gap: 6, flex: '0 0 auto' }}>
                      <Button size="sm" variant="primary" icon={<BookOpen />} onClick={() => void openReader(item.url)}>Đọc tại đây</Button>
                      <Button size="sm" variant="secondary" icon={<ExternalLink />} onClick={() => openInBrowserWindow(item.url, item.title)}>Mở trang</Button>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {engine === 'web' && webResults.length === 0 && !searching && !browserError && (
              <div className="study-empty">
                <Globe2 size={26} />
                <div>
                  <strong>Tìm kiếm hoặc dán đường link</strong>
                  <p className="small muted" style={{ marginTop: 3 }}>
                    Ví dụ: “toán 10 bài tập”, “lịch sử việt nam” hoặc dán link một trang web để đọc nội dung ngay trong app.
                    Nút “Mở trang” mở cửa sổ trình duyệt riêng trên bản .exe (không bị chặn iframe, không bị CAPTCHA).
                  </p>
                </div>
              </div>
            )}
          </section>

          <section className="card card-pad stack" style={{ borderColor: 'rgba(124,92,255,.25)' }}>
            <div className="row" style={{ gap: 10 }}>
              <span className="stat-icon"><Sparkles /></span>
              <div>
                <div className="eyebrow">Mẹo học tập</div>
                <div className="strong">Dùng chung với Gia sư AI</div>
              </div>
            </div>
            <p className="small muted" style={{ lineHeight: 1.7 }}>
              Khi đang đọc một trang web, hãy bấm “Sao chép nội dung” trong cửa sổ đọc, rồi mở Gia sư AI và dán vào để tóm tắt hoặc tạo câu hỏi ôn tập.
              Với YouTube, dán link video hoặc nội dung bài giảng vào Gia sư AI để được giải thích lại theo trình độ của bạn.
            </p>
            <div className="row wrap" style={{ gap: 8 }}>
              <Button variant="secondary" icon={<Sparkles />} onClick={() => navigate('assistant')}>Mở Gia sư AI</Button>
              <Button variant="ghost" icon={<FolderOpen />} onClick={() => navigate('documents')}>Tài liệu của tôi ({documentsCount})</Button>
            </div>
          </section>
        </div>
      )}

      {tab === 'library' && (
        <div className="stack" style={{ marginTop: 16 }}>
          <section className="card card-pad stack">
            <div className="between wrap" style={{ gap: 12 }}>
              <div>
                <div className="eyebrow">Box Kho tài liệu</div>
                <h3 style={{ fontSize: 19, marginTop: 3 }}>Sách Giáo Khoa · Tài liệu · Sách truyện</h3>
                <p className="small muted" style={{ marginTop: 4 }}>
                  Ghi chú nguồn rõ ràng: <strong>Sách Giáo Khoa</strong> (SGK AI, giải SGK), <strong>Tài liệu</strong> (đề thi, chuyên đề, bài giảng),
                  <strong> Sách truyện</strong> (sách mở, văn học, thư viện số miễn phí). Tất cả mở bằng cửa sổ trình duyệt an toàn của app.
                </p>
              </div>
              <div className="input-icon" style={{ minWidth: 240, maxWidth: 360 }}>
                <Search size={16} />
                <Input value={libraryQuery} onChange={(event) => setLibraryQuery(event.target.value)} placeholder="Tìm tài liệu, sách, môn học..." />
              </div>
            </div>

            <div className="row wrap" style={{ gap: 8 }}>
              {([
                { id: 'all' as const, label: 'Tất cả', count: LIBRARY_RESOURCES.length },
                { id: 'sgk' as const, label: 'Sách Giáo Khoa', count: LIBRARY_RESOURCES.filter((item) => item.category === 'sgk').length },
                { id: 'docs' as const, label: 'Tài liệu', count: LIBRARY_RESOURCES.filter((item) => item.category === 'docs').length },
                { id: 'books' as const, label: 'Sách truyện', count: LIBRARY_RESOURCES.filter((item) => item.category === 'books').length },
              ]).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`chip-btn ${libraryCategory === item.id ? 'active' : ''}`}
                  onClick={() => setLibraryCategory(item.id)}
                >
                  {item.label} <span className="tiny">({item.count})</span>
                </button>
              ))}
            </div>

            <div className="library-grid">
              {filteredResources.map((item) => (
                <article key={item.id} className={`library-card ${item.featured ? 'featured' : ''}`}>
                  <div className="between" style={{ alignItems: 'flex-start', gap: 8 }}>
                    <Badge tone={item.category === 'sgk' ? 'violet' : item.category === 'docs' ? 'cyan' : 'amber'} icon={item.category === 'sgk' ? <BookOpen /> : item.category === 'docs' ? <FileText /> : <BookMarked />}>
                      {item.note}
                    </Badge>
                    <span className="stat-icon" style={{ width: 36, height: 36 }}>
                      {item.category === 'sgk' ? <BookOpen /> : item.category === 'docs' ? <FileText /> : <BookMarked />}
                    </span>
                  </div>
                  <h4 style={{ fontSize: 16 }}>{item.title}</h4>
                  <p className="small muted" style={{ lineHeight: 1.6 }}>{item.description}</p>
                  <div className="row wrap" style={{ gap: 6 }}>
                    {item.tags.map((tag) => (
                      <span key={tag} className="subject-topic-tag">{tag}</span>
                    ))}
                  </div>
                  <div className="tiny muted mono line-clamp-1">{item.url}</div>
                  <div className="row wrap" style={{ gap: 8, marginTop: 'auto', paddingTop: 4 }}>
                    <Button size="sm" variant="primary" icon={<Globe2 />} onClick={() => openInBrowserWindow(item.url, item.title)}>
                      Mở trong app
                    </Button>
                    <Button size="sm" variant="secondary" icon={<ArrowUpRight />} onClick={() => window.open(item.url, '_blank', 'noopener,noreferrer')}>
                      Mở tab mới
                    </Button>
                  </div>
                </article>
              ))}

              <article className="library-card">
                <div className="between" style={{ alignItems: 'flex-start', gap: 8 }}>
                  <Badge tone="success" icon={<FolderOpen />}>Tài liệu của tôi</Badge>
                  <span className="stat-icon" style={{ width: 36, height: 36 }}><FolderOpen /></span>
                </div>
                <h4 style={{ fontSize: 16 }}>Tài liệu đã lưu trên thiết bị</h4>
                <p className="small muted" style={{ lineHeight: 1.6 }}>
                  {documentsCount > 0
                    ? `Bạn có ${documentsCount} tài liệu đã tải lên. Mở để đọc, tìm kiếm và dùng AI phân tích.`
                    : 'Chưa có tài liệu nào. Bạn có thể tải lên PDF, DOCX, TXT hoặc ảnh để lưu và đọc trong app.'}
                </p>
                <div className="row wrap" style={{ gap: 8, marginTop: 'auto', paddingTop: 4 }}>
                  <Button size="sm" variant="primary" icon={<FolderOpen />} onClick={() => navigate('documents')}>
                    Mở Tài liệu của tôi
                  </Button>
                </div>
              </article>
            </div>

            {filteredResources.length === 0 && (
              <div className="pill-note"><span>Không tìm thấy tài liệu phù hợp. Hãy thử từ khóa khác.</span></div>
            )}
            <div className="hint">
              Lưu ý: các liên kết trên trỏ tới trang web bên thứ ba. Ứng dụng không sở hữu nội dung và không kiểm soát quảng cáo/điều khoản của các trang đó.
              Hãy ưu tiên nguồn học liệu chính thống hoặc nguồn mở hợp pháp.
            </div>
          </section>
        </div>
      )}

      <Modal
        open={readerOpen}
        onClose={() => setReaderOpen(false)}
        title={reader?.title || 'Đọc trang web'}
        subtitle={reader ? `${reader.siteName} · ${reader.url}` : 'Đang tải nội dung...'}
        size="xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setReaderOpen(false)}>Đóng</Button>
            {reader && (
              <>
                <Button variant="secondary" icon={copied ? <Check /> : <Copy />} onClick={() => void copyReader()}>
                  {copied ? 'Đã chép' : 'Sao chép nội dung'}
                </Button>
                <Button variant="primary" icon={<ExternalLink />} onClick={() => openInBrowserWindow(reader.url, reader.title)}>
                  Mở trong cửa sổ trình duyệt
                </Button>
              </>
            )}
          </>
        }
      >
        <div className="stack">
          {readerLoading && (
            <div className="pill-note"><span className="spinner" /> <span>Đang tải và trích nội dung trang...</span></div>
          )}
          {readerError && (
            <div className="stack">
              <div className="pill-note danger"><span>{readerError}</span></div>
              <div className="row wrap" style={{ gap: 8 }}>
                <Button variant="secondary" icon={<ExternalLink />} onClick={() => openInBrowserWindow(query.trim().startsWith('http') ? query.trim() : reader?.url || query, 'Trình duyệt')}>
                  Mở trong cửa sổ trình duyệt
                </Button>
              </div>
            </div>
          )}
          {reader && (
            <>
              {reader.description && (
                <div className="pill-note"><span>{reader.description}</span></div>
              )}
              <div className="study-reader-text">
                {reader.text
                  .split(/\n{2,}|\n/)
                  .map((line) => line.trim())
                  .filter(Boolean)
                  .map((line, index) => (
                    <p key={index}>{line}</p>
                  ))}
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
