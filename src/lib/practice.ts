/** Nguồn luyện đọc và luyện nghe theo chủ đề, tự đổi mỗi ngày. */

export interface ReadingTopic {
  id: string;
  label: string;
  kind: string;
  query: string;
}

export const READING_TOPICS: ReadingTopic[] = [
  { id: 'science', label: 'Khoa học', kind: 'bài báo khoa học', query: 'science discovery' },
  { id: 'space', label: 'Vũ trụ', kind: 'bài báo', query: 'astronomy space exploration' },
  { id: 'nature', label: 'Thiên nhiên', kind: 'bài báo', query: 'wildlife nature conservation' },
  { id: 'story', label: 'Truyện ngắn', kind: 'truyện ngắn', query: 'short story classic literature' },
  { id: 'culture', label: 'Văn hóa', kind: 'bài báo', query: 'culture tradition festival' },
  { id: 'technology', label: 'Công nghệ', kind: 'bài báo', query: 'technology innovation artificial intelligence' },
  { id: 'health', label: 'Sức khỏe', kind: 'bài báo', query: 'health medicine research' },
  { id: 'history', label: 'Lịch sử', kind: 'bài báo', query: 'history ancient civilization' },
  { id: 'travel', label: 'Du lịch', kind: 'bài báo', query: 'travel city tourism' },
  { id: 'sport', label: 'Thể thao', kind: 'bài báo', query: 'sport olympic athlete' },
  { id: 'environment', label: 'Môi trường', kind: 'bài báo', query: 'climate change environment' },
  { id: 'education', label: 'Giáo dục', kind: 'bài báo', query: 'education school learning' },
];

export interface ListeningTopic {
  id: string;
  label: string;
  query: string;
  description: string;
  /** Kênh nguồn chính thống gợi ý. */
  source: string;
}

export const LISTENING_TOPICS: ListeningTopic[] = [
  { id: 'podcast', label: 'Podcast', query: 'English learning podcast intermediate', description: 'Hội thoại podcast tiếng Anh để luyện nghe tự nhiên.', source: 'BBC Learning English · TED' },
  { id: 'news', label: 'Tin tức', query: 'BBC Learning English news report', description: 'Bản tin ngắn giúp làm quen giọng đọc tin tức.', source: 'BBC Learning English · VOA' },
  { id: 'science', label: 'Khoa học', query: 'TED-Ed science explained', description: 'Video giải thích khoa học ngắn gọn, dễ nghe.', source: 'TED-Ed · NASA' },
  { id: 'story', label: 'Kể chuyện', query: 'English story listening practice', description: 'Truyện kể tiếng Anh chậm, rõ ràng.', source: 'British Council · VOA' },
  { id: 'ielts', label: 'IELTS Listening', query: 'IELTS listening practice test', description: 'Bài luyện nghe theo dạng đề IELTS.', source: 'British Council · IELTS' },
  { id: 'daily', label: 'Giao tiếp hằng ngày', query: 'English conversation daily life listening', description: 'Hội thoại đời sống hằng ngày.', source: 'VOA Learning English' },
  { id: 'travel', label: 'Du lịch', query: 'English travel vocabulary listening', description: 'Nghe hội thoại và từ vựng chủ đề du lịch.', source: 'BBC · British Council' },
  { id: 'business', label: 'Công việc', query: 'Business English listening conversation', description: 'Tiếng Anh công sở, phỏng vấn, họp.', source: 'BBC Learning English' },
];

export function dayOfYear(date = new Date()): number {
  const start = new Date(date.getFullYear(), 0, 0);
  return Math.floor((date.getTime() - start.getTime()) / 86400000);
}

export function dailyReadingTopic(date = new Date()): ReadingTopic {
  return READING_TOPICS[dayOfYear(date) % READING_TOPICS.length];
}

export function dailyListeningTopic(date = new Date()): ListeningTopic {
  return LISTENING_TOPICS[(dayOfYear(date) + 3) % LISTENING_TOPICS.length];
}

export interface ReadingPassage {
  title: string;
  passage: string;
  url: string;
  source: string;
  topic: string;
  kind: string;
  image?: string;
  wordCount: number;
}

const FALLBACK_PASSAGES: Record<string, { title: string; passage: string; url: string }> = {
  science: {
    title: 'Why the ocean is still a mystery',
    passage:
      'The ocean covers more than seventy percent of our planet, yet people have explored only a small part of it. Scientists estimate that millions of species live in the deep sea, and many of them have never been seen. New technology now lets researchers send small robots to the bottom of the ocean to take photos and collect samples. These robots can work in total darkness and at extreme pressure. Each expedition brings new discoveries: glowing fish, strange bacteria and even mountains taller than any on land. Studying the ocean helps us understand the climate, protect marine life and find new medicines. However, deep-sea exploration is expensive and slow, so international teams must work together and share their results.',
    url: 'https://en.wikipedia.org/wiki/Ocean',
  },
  space: {
    title: 'Living and working in space',
    passage:
      'Astronauts on the International Space Station spend months orbiting the Earth. They float inside the station because they are in constant free fall, and they must exercise for about two hours every day to keep their muscles strong. Water and air are carefully recycled. In the morning, crew members check experiments, repair equipment and talk with scientists on the ground. At the end of the day, they watch the Earth pass below the windows. Space research has led to everyday products such as improved water filters, lightweight materials and medical devices. It also teaches us how the human body changes when it leaves the protection of our planet.',
    url: 'https://en.wikipedia.org/wiki/International_Space_Station',
  },
  story: {
    title: 'The lantern maker',
    passage:
      'Every afternoon, old Mr. Minh opened his small workshop on the corner and began to build paper lanterns. He had learned the craft from his father, who told him that each lantern needed patience, steady hands and a little imagination. One rainy evening, a young girl stopped at his door. She had no money, but she wanted a lantern for her mother, who was sick and missed the bright festivals of her home village. Mr. Minh smiled and gave her the prettiest lantern on the shelf. The girl ran home with the warm golden light dancing beside her. The next morning, she returned with a drawing of the lantern and a note that simply said, "Thank you for bringing the festival back." Mr. Minh hung the drawing above his work table and kept it there for the rest of his life.',
    url: 'https://en.wikipedia.org/wiki/Paper_lantern',
  },
  nature: {
    title: 'The journey of the monarch butterfly',
    passage:
      'Each autumn, millions of monarch butterflies travel thousands of kilometres from Canada and the United States to the mountains of Mexico. No single butterfly makes the whole journey alone; it takes several generations to complete the round trip. The insects use the position of the sun and a magnetic sense to find their way. In the forests of Mexico, they cover the trees in orange and black clusters, creating one of the most beautiful sights in the natural world. Local communities now protect these forests and earn income from visitors who come to see the butterflies. Scientists continue to study how climate change affects their migration.',
    url: 'https://en.wikipedia.org/wiki/Monarch_butterfly',
  },
};

function cleanExtract(text: string): string {
  return String(text || '')
    .replace(/\r/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\[\d+\]/g, '')
    .trim();
}

/** Lấy bài đọc hằng ngày từ Wikipedia (nguồn mở, API công khai) theo chủ đề xoay vòng mỗi ngày. */
export async function fetchDailyReading(topic: ReadingTopic = dailyReadingTopic()): Promise<ReadingPassage> {
  const day = dayOfYear();
  try {
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      origin: '*',
      prop: 'extracts|pageimages|info',
      inprop: 'url',
      explaintext: '1',
      piprop: 'thumbnail',
      pithumbsize: '480',
      generator: 'search',
      gsrsearch: `${topic.query}`,
      gsrlimit: '12',
      gsrnamespace: '0',
    });
    const res = await fetch(`https://en.wikipedia.org/w/api.php?${params.toString()}`);
    if (res.ok) {
      const data = (await res.json()) as any;
      const pages = Object.values(data?.query?.pages || {}) as any[];
      const candidates = pages
        .map((page) => ({
          title: String(page.title || ''),
          passage: cleanExtract(page.extract || ''),
          url: String(page.fullurl || `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title || '')}`),
          image: page.thumbnail?.source,
        }))
        .filter((item) => item.passage.split(/\s+/).length >= 130 && !/may refer to|disambiguation/i.test(item.title));
      if (candidates.length) {
        const chosen = candidates[day % candidates.length];
        return {
          ...chosen,
          source: 'Wikipedia (nguồn mở)',
          topic: topic.label,
          kind: topic.kind,
          wordCount: chosen.passage.split(/\s+/).length,
        };
      }
    }
  } catch {
    // dùng bài dự phòng
  }
  const fallback = FALLBACK_PASSAGES[topic.id] || FALLBACK_PASSAGES.science;
  return {
    ...fallback,
    source: 'Bài mẫu trong ứng dụng',
    topic: topic.label,
    kind: topic.kind,
    wordCount: fallback.passage.split(/\s+/).length,
  };
}

export function parseYouTubeId(input: string): string | null {
  const value = String(input || '').trim();
  if (!value) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(value)) return value;
  const patterns = [
    /(?:youtube\.com\/watch\?[^#]*v=)([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(value);
    if (match) return match[1];
  }
  return null;
}

export function youtubeSearchUrl(query: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

export function googleSearchUrl(query: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}
