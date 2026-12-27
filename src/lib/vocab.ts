import type { AIProvider, VocabEntry, VocabSettings } from '../types';
import { AI_DISCLAIMER, callAI } from './ai';
import { parseAIJson, uid } from './utils';

export interface DictInfo {
  phonetic?: string;
  partOfSpeech?: string;
  definitions: string[];
  examples: string[];
}

const CACHE_KEY = 'ewm-vocab-cache-v1';

function loadCache(): Record<string, Partial<VocabEntry>> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveCache(cache: Record<string, Partial<VocabEntry>>) {
  try {
    const entries = Object.entries(cache).slice(-200);
    localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore quota errors
  }
}

/** Tra từ điển tiếng Anh mở (dictionaryapi.dev, có CORS). */
export async function fetchDictionary(word: string): Promise<DictInfo | null> {
  try {
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.trim())}`);
    if (!res.ok) return null;
    const data = (await res.json()) as any[];
    if (!Array.isArray(data) || !data.length) return null;
    let phonetic = '';
    for (const entry of data) {
      if (entry?.phonetic) {
        phonetic = entry.phonetic;
        break;
      }
      const found = (entry?.phonetics || []).find((p: any) => p?.text);
      if (found) {
        phonetic = found.text;
        break;
      }
    }
    const partOfSpeech: string[] = [];
    const definitions: string[] = [];
    const examples: string[] = [];
    data.forEach((entry) => {
      (entry?.meanings || []).forEach((meaning: any) => {
        if (meaning?.partOfSpeech && !partOfSpeech.includes(meaning.partOfSpeech)) partOfSpeech.push(meaning.partOfSpeech);
        (meaning?.definitions || []).forEach((def: any) => {
          if (def?.definition && definitions.length < 4) definitions.push(def.definition);
          if (def?.example && examples.length < 4) examples.push(def.example);
        });
      });
    });
    return {
      phonetic: phonetic || undefined,
      partOfSpeech: partOfSpeech.slice(0, 3).join(', ') || undefined,
      definitions,
      examples,
    };
  } catch {
    return null;
  }
}

async function translateViaMyMemory(text: string): Promise<string> {
  try {
    const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|vi`);
    const data = (await res.json()) as any;
    const translated = String(data?.responseData?.translatedText || '').trim();
    if (!translated || /MYMEMORY WARNING/i.test(translated)) return '';
    return translated;
  } catch {
    return '';
  }
}

function guessLevel(word: string): string {
  const length = word.replace(/[^a-zA-Z]/g, '').length;
  if (length <= 3) return 'A1';
  if (length <= 5) return 'A2';
  if (length <= 7) return 'B1';
  if (length <= 9) return 'B2';
  return 'C1';
}

async function enrichWithAI(word: string, dictionary: DictInfo | null, provider: AIProvider): Promise<Partial<VocabEntry> | null> {
  try {
    const raw = await callAI(
      provider,
      [
        {
          role: 'system',
          content:
            'Bạn là từ điển Anh–Việt dành cho học sinh Việt Nam. CHỈ trả về JSON hợp lệ, không markdown: {"meaningVi":"nghĩa tiếng Việt ngắn gọn","level":"A1|A2|B1|B2|C1|C2","explanation":"giải thích cách dùng bằng tiếng Việt, 1-2 câu","examples":["câu ví dụ tiếng Anh có nghĩa tiếng Việt trong ngoặc"],"partOfSpeech":"từ loại tiếng Anh"}. Nếu là cụm từ, vẫn làm tương tự.',
        },
        {
          role: 'user',
          content: `Từ/cụm từ: "${word}"${dictionary?.definitions?.length ? `\nĐịnh nghĩa tiếng Anh tham khảo: ${dictionary.definitions.join('; ')}` : ''}`,
        },
      ],
      { temperature: 0.2, maxTokens: 600 }
    );
    const parsed = parseAIJson<any>(raw);
    const result: Partial<VocabEntry> = {};
    if (typeof parsed?.meaningVi === 'string') result.meaningVi = parsed.meaningVi.trim();
    if (typeof parsed?.level === 'string' && /^[ABC][12]$/i.test(parsed.level.trim())) result.level = parsed.level.trim().toUpperCase();
    if (typeof parsed?.explanation === 'string') result.explanation = parsed.explanation.trim();
    if (Array.isArray(parsed?.examples)) result.examples = parsed.examples.map((item: unknown) => String(item || '').trim()).filter(Boolean).slice(0, 4);
    if (typeof parsed?.partOfSpeech === 'string' && parsed.partOfSpeech.trim()) result.partOfSpeech = parsed.partOfSpeech.trim();
    return result;
  } catch {
    return null;
  }
}

/** Tra nghĩa từ/cụm từ: từ điển mở + dịch tiếng Việt + (nếu có) AI bổ sung trình độ, giải thích, ví dụ. */
export async function lookupVocabulary(word: string, provider?: AIProvider | null): Promise<Partial<VocabEntry>> {
  const key = word.trim().toLowerCase();
  const cache = loadCache();
  const cached = cache[key];
  if (cached && cached.meaningVi && (!provider || cached.explanation)) return { word: word.trim(), ...cached };

  const isSingleWord = /^[a-zA-Z'-]+$/.test(word.trim());
  const dictionary = isSingleWord ? await fetchDictionary(word) : null;
  const base: Partial<VocabEntry> = {
    word: word.trim(),
    phonetic: dictionary?.phonetic,
    partOfSpeech: dictionary?.partOfSpeech,
    examples: dictionary?.examples?.length ? dictionary.examples.slice(0, 3) : [],
    explanation: dictionary?.definitions?.length ? dictionary.definitions.slice(0, 2).join(' · ') : '',
    level: isSingleWord ? guessLevel(word.trim()) : undefined,
  };

  let merged: Partial<VocabEntry> = base;
  if (provider) {
    const ai = await enrichWithAI(word, dictionary, provider);
    if (ai) {
      merged = {
        ...base,
        ...ai,
        phonetic: base.phonetic || ai.phonetic,
        partOfSpeech: ai.partOfSpeech || base.partOfSpeech,
        examples: ai.examples?.length ? ai.examples : base.examples,
        explanation: ai.explanation || base.explanation,
      };
    }
  }
  if (!merged.meaningVi) {
    const sourceText = word.trim();
    const vi = await translateViaMyMemory(sourceText);
    if (vi) merged.meaningVi = vi;
    else if (dictionary?.definitions?.length) merged.meaningVi = dictionary.definitions[0];
    else merged.meaningVi = 'Chưa có nghĩa tiếng Việt. Hãy cấu hình AI trong Cài đặt để dịch chi tiết.';
  }
  if (merged.meaningVi) {
    cache[key] = { ...cache[key], ...merged };
    saveCache(cache);
  }
  return { word: word.trim(), ...merged };
}

export function vocabEntryFromLookup(word: string, info: Partial<VocabEntry>, status: VocabEntry['status'] = 'new'): VocabEntry {
  return {
    id: uid('vocab'),
    word: word.trim(),
    partOfSpeech: info.partOfSpeech,
    phonetic: info.phonetic,
    level: info.level,
    meaningVi: info.meaningVi,
    explanation: info.explanation,
    examples: info.examples,
    status,
    savedAt: new Date().toISOString(),
  };
}

/** Đọc to từ/cụm từ/câu bằng giọng hệ thống. */
export function speakText(text: string, vocab?: Partial<VocabSettings>, lang = 'en-US'): boolean {
  if (!text.trim() || typeof window === 'undefined' || !window.speechSynthesis) return false;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang;
    utter.rate = Math.min(1.4, Math.max(0.6, vocab?.rate || 1));
    const voices = window.speechSynthesis.getVoices();
    if (vocab?.voice) {
      const found = voices.find((voice) => voice.name === vocab.voice || voice.voiceURI === vocab.voice);
      if (found) {
        utter.voice = found;
        utter.lang = found.lang;
      }
    } else {
      const preferred = voices.find((voice) => voice.lang === lang) || voices.find((voice) => voice.lang?.startsWith(lang.slice(0, 2)));
      if (preferred) utter.voice = preferred;
    }
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}

export function englishVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !window.speechSynthesis) return [];
  try {
    return window.speechSynthesis.getVoices().filter((voice) => voice.lang?.toLowerCase().startsWith('en'));
  } catch {
    return [];
  }
}

export const VOCAB_DISCLAIMER = AI_DISCLAIMER;
