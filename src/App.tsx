import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  RotateCcw,
  Search,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  XCircle,
} from 'lucide-react';
import {
  SPECIES_PROFILES,
  type InterpretationRule,
  type SourceRef,
  type SpeciesId,
} from './animalData';

type FeedbackAction = 'confirm' | 'reject';

interface FeedbackReasonOption {
  id: string;
  label: string;
  delta: number;
}

const FEEDBACK_OPTIONS: Record<FeedbackAction, FeedbackReasonOption[]> = {
  confirm: [
    { id: 'matched-situation', label: 'Совпало с ситуацией', delta: 0.06 },
    { id: 'clear-signal', label: 'Признак выражен чётко', delta: 0.04 },
  ],
  reject: [
    { id: 'wrong-context', label: 'Другой контекст / обстановка', delta: -0.08 },
    { id: 'individual-habit', label: 'Индивидуальная привычка животного', delta: -0.06 },
    { id: 'ambiguous-cue', label: 'Неоднозначный сигнал', delta: -0.05 },
  ],
};

interface AdaptationLogEntry {
  id: string;
  timestamp: string;
  speciesName: string;
  ruleId: string;
  meaning: string;
  reasonLabel: string;
  delta: number;
  newOffset: number;
}

interface PersistedState {
  offsets: Record<string, number>; // ruleId -> [-0.25 .. +0.20]
  logs: AdaptationLogEntry[];
}

const STORAGE_KEY = 'animal_translator_adaptation_v1';
const CONFIDENCE_THRESHOLD = 0.35;

const INITIAL_PERSISTED: PersistedState = {
  offsets: {},
  logs: [],
};

interface AnalyzedCandidate {
  rule: InterpretationRule;
  source: SourceRef;
  matchedKeywords: string[];
  matchedContext: string[];
  keywordRatio: number;
  contextBonus: number;
  offset: number;
  confidence: number; // 0..1
}

function tokenize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.,!?;:()"'«»—–-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function analyzeSignal(
  speciesId: SpeciesId,
  signalInput: string,
  contextInput: string,
  offsets: Record<string, number>
): {
  candidates: AnalyzedCandidate[];
  insufficientData: boolean;
  reasonText: string;
} {
  const profile = SPECIES_PROFILES.find((s) => s.id === speciesId)!;
  const normSignal = tokenize(signalInput);
  const normContext = tokenize(contextInput);

  if (!normSignal) {
    return {
      candidates: [],
      insufficientData: true,
      reasonText: 'Опишите поведение или звук животного (или выберите готовый признак).',
    };
  }

  const evaluated: AnalyzedCandidate[] = profile.rules.map((rule) => {
    const matchedKeywords = rule.keywords.filter((kw) => normSignal.includes(tokenize(kw)));
    const matchedContext = normContext
      ? rule.contextKeywords.filter((ck) => normContext.includes(tokenize(ck)))
      : [];

    const keywordRatio =
      matchedKeywords.length > 0
        ? Math.min(1, matchedKeywords.length / Math.min(2, rule.keywords.length))
        : 0;
    const contextBonus = matchedContext.length > 0 ? 0.1 : normContext ? -0.05 : 0;
    const offset = offsets[rule.id] ?? 0;

    // Формула: базовая достоверность * доля совпавших признаков + поправка контекста + пользовательская адаптация
    const rawScore = rule.baseConfidence * (0.45 + 0.55 * keywordRatio) + contextBonus + offset;
    const confidence = Math.max(0, Math.min(0.96, rawScore));

    const source =
      profile.sources.find((s) => s.id === rule.sourceId) ?? profile.sources[0];

    return {
      rule,
      source,
      matchedKeywords,
      matchedContext,
      keywordRatio,
      contextBonus,
      offset,
      confidence,
    };
  });

  const relevant = evaluated
    .filter((item) => item.matchedKeywords.length > 0 || item.offset > 0)
    .sort((a, b) => b.confidence - a.confidence);

  if (relevant.length === 0 || relevant[0].confidence < CONFIDENCE_THRESHOLD) {
    return {
      candidates: relevant,
      insufficientData: true,
      reasonText:
        relevant.length === 0
          ? `Для вида «${profile.name}» не найдено совпадений с описанными признаками («${signalInput.trim()}»). Система не выдумывает трактовку без опоры на правила и источники.`
          : `Наиболее близкая гипотеза набрала лишь ${Math.round(
              relevant[0].confidence * 100
            )}% (порог надёжности — ${Math.round(
              CONFIDENCE_THRESHOLD * 100
            )}%). Добавьте больше деталей о позе, звуке или обстановке.`,
    };
  }

  return {
    candidates: relevant,
    insufficientData: false,
    reasonText: '',
  };
}

export function App() {
  const [speciesId, setSpeciesId] = useState<SpeciesId>('cat');
  const [signalText, setSignalText] = useState<string>('короткое мяу хвост трубой');
  const [contextText, setContextText] = useState<string>('у двери, вернулся домой');
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [simulateError, setSimulateError] = useState<boolean>(false);

  const [persisted, setPersisted] = useState<PersistedState>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return INITIAL_PERSISTED;
      const parsed = JSON.parse(raw) as PersistedState;
      return {
        offsets: parsed.offsets ?? {},
        logs: parsed.logs ?? [],
      };
    } catch {
      return INITIAL_PERSISTED;
    }
  });

  // Выбранная причина обратной связи по ruleId
  const [selectedFeedback, setSelectedFeedback] = useState<
    Record<string, { action: FeedbackAction; optionId: string }>
  >({});

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    } catch {
      // Игнорируем ошибку квоты хранилища
    }
  }, [persisted]);

  const currentProfile = useMemo(
    () => SPECIES_PROFILES.find((s) => s.id === speciesId)!,
    [speciesId]
  );

  const analysis = useMemo(
    () => analyzeSignal(speciesId, signalText, contextText, persisted.offsets),
    [speciesId, signalText, contextText, persisted.offsets]
  );

  const runAnalysis = () => {
    setStatus('loading');
    setErrorMessage('');
    window.setTimeout(() => {
      if (simulateError) {
        setStatus('error');
        setErrorMessage(
          'Включена имитация сбоя анализа. Проверьте входные данные или повторите попытку.'
        );
        return;
      }
      setStatus('ready');
    }, 250);
  };

  // Первый запуск сразу показывает готовый пример
  useEffect(() => {
    setStatus('ready');
  }, []);

  const handleChipClick = (value: string, category: 'sound' | 'posture' | 'context') => {
    if (category === 'context') {
      setContextText((prev) => (prev ? `${prev}, ${value}` : value));
    } else {
      setSignalText((prev) => (prev ? `${prev}, ${value}` : value));
    }
    setStatus('ready');
  };

  const handleSpeciesChange = (nextId: SpeciesId) => {
    setSpeciesId(nextId);
    const nextProfile = SPECIES_PROFILES.find((s) => s.id === nextId)!;
    const firstTwo = nextProfile.quickChips
      .filter((c) => c.category !== 'context')
      .slice(0, 2)
      .map((c) => c.value)
      .join(', ');
    setSignalText(firstTwo);
    setContextText('');
    setStatus('ready');
  };

  const handleApplyFeedback = (rule: InterpretationRule) => {
    const choice = selectedFeedback[rule.id];
    if (!choice) return;

    const option = FEEDBACK_OPTIONS[choice.action].find((o) => o.id === choice.optionId);
    if (!option) return;

    const prevOffset = persisted.offsets[rule.id] ?? 0;
    const nextOffset = Math.max(-0.25, Math.min(0.2, Number((prevOffset + option.delta).toFixed(2))));

    const entry: AdaptationLogEntry = {
      id: `${Date.now()}-${rule.id}`,
      timestamp: new Date().toLocaleTimeString('ru-RU', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      speciesName: currentProfile.name,
      ruleId: rule.id,
      meaning: rule.meaning,
      reasonLabel: option.label,
      delta: option.delta,
      newOffset: nextOffset,
    };

    setPersisted((prev) => ({
      offsets: {
        ...prev.offsets,
        [rule.id]: nextOffset,
      },
      logs: [entry, ...prev.logs].slice(0, 20),
    }));
    setStatus('ready');
  };

  const handleResetAdaptation = () => {
    setPersisted(INITIAL_PERSISTED);
    setSelectedFeedback({});
    localStorage.removeItem(STORAGE_KEY);
    setStatus('ready');
  };

  const primaryCandidate = !analysis.insufficientData ? analysis.candidates[0] : null;
  const alternativeCandidates = !analysis.insufficientData ? analysis.candidates.slice(1) : [];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Шапка */}
        <header className="mb-6 flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-1 inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              Прототип на базе проверенных источников
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Переводчик сигналов животных
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Трактовка поведения, звуков и контекста с опорой на научные публикации, оценкой
              уверенности и адаптацией без выдумок.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleResetAdaptation}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-700"
            >
              <RotateCcw className="h-4 w-4" />
              Сбросить адаптацию
            </button>
          </div>
        </header>

        {/* Выбор вида животного */}
        <section className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {SPECIES_PROFILES.map((profile) => {
            const active = profile.id === speciesId;
            return (
              <button
                key={profile.id}
                type="button"
                onClick={() => handleSpeciesChange(profile.id)}
                className={`rounded-2xl border p-4 text-left transition ${
                  active
                    ? 'border-emerald-400 bg-emerald-500/10 shadow-sm'
                    : 'border-slate-800 bg-slate-900 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{profile.name}</span>
                  <span className="text-xs italic text-slate-400">{profile.latinName}</span>
                </div>
                <p className="mt-1.5 line-clamp-2 text-xs text-slate-400">{profile.summary}</p>
              </button>
            );
          })}
        </section>

        {/* Основная сетка: ввод слева, результат и адаптация справа */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Левая колонка: Ввод сигнала и контекста */}
          <section className="space-y-5 lg:col-span-5">
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="text-base font-semibold text-white">
                1. Ввод сигнала ({currentProfile.name})
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Выберите быстрые признаки или опишите поведение/звук и обстановку.
              </p>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {currentProfile.quickChips.map((chip) => (
                  <button
                    key={`${chip.category}-${chip.label}`}
                    type="button"
                    onClick={() => handleChipClick(chip.value, chip.category)}
                    className="rounded-lg border border-slate-700/80 bg-slate-800/80 px-2.5 py-1 text-xs text-slate-200 transition hover:border-emerald-500/60 hover:text-emerald-200"
                  >
                    + {chip.label}
                  </button>
                ))}
              </div>

              <div className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Поведение / звук
                  </label>
                  <textarea
                    rows={2}
                    value={signalText}
                    onChange={(e) => {
                      setSignalText(e.target.value);
                      setStatus('ready');
                    }}
                    placeholder="Например: короткое мяу, хвост трубой"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Контекст / ситуация (опционально)
                  </label>
                  <input
                    type="text"
                    value={contextText}
                    onChange={(e) => {
                      setContextText(e.target.value);
                      setStatus('ready');
                    }}
                    placeholder="Например: у двери, прогулка, другая собака"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={runAnalysis}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
                >
                  <Search className="h-4 w-4" />
                  Перевести сигнал
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSignalText('странный звук');
                    setContextText('');
                    setSimulateError(false);
                    setStatus('ready');
                  }}
                  className="rounded-xl border border-slate-700 px-3 py-2 text-xs text-slate-300 transition hover:bg-slate-800"
                >
                  Тест «Мало данных»
                </button>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-3 text-xs text-slate-400">
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={simulateError}
                    onChange={(e) => setSimulateError(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-800"
                  />
                  Имитировать ошибку при проверке
                </label>
                <span>Порог уверенности: {Math.round(CONFIDENCE_THRESHOLD * 100)}%</span>
              </div>
            </div>

            {/* Источники выбранного вида */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <div className="mb-3 flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-emerald-400" />
                <h2 className="text-base font-semibold text-white">
                  Источники ({currentProfile.name})
                </h2>
              </div>
              <ul className="space-y-3">
                {currentProfile.sources.map((src) => (
                  <li
                    key={src.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs"
                  >
                    <div className="font-medium text-slate-200">{src.title}</div>
                    <div className="mt-0.5 text-slate-400">
                      {src.authors} ({src.year})
                    </div>
                    <p className="mt-1 text-slate-400">{src.note}</p>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1.5 inline-block text-emerald-400 underline hover:text-emerald-300"
                    >
                      Открыть источник
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Правая колонка: Результат, адаптация и журнал */}
          <section className="space-y-5 lg:col-span-7">
            {/* Состояние загрузки */}
            {status === 'loading' && (
              <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-300">
                Анализируем признаки и сопоставляем с источниками для вида «{currentProfile.name}»...
              </div>
            )}

            {/* Состояние ошибки */}
            {status === 'error' && (
              <div className="rounded-2xl border border-rose-500/40 bg-rose-950/30 p-6">
                <div className="flex items-center gap-2 font-semibold text-rose-300">
                  <XCircle className="h-5 w-5" />
                  Ошибка обработки
                </div>
                <p className="mt-2 text-sm text-rose-200">{errorMessage}</p>
                <button
                  type="button"
                  onClick={() => {
                    setSimulateError(false);
                    runAnalysis();
                  }}
                  className="mt-4 rounded-xl bg-rose-500 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-400"
                >
                  Повторить
                </button>
              </div>
            )}

            {/* Пустое состояние */}
            {status === 'idle' && (
              <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">
                Выберите вид животного и опишите сигнал, чтобы получить трактовку.
              </div>
            )}

            {/* Недостаточно данных */}
            {status !== 'loading' && status !== 'error' && analysis.insufficientData && (
              <div className="rounded-2xl border border-amber-500/40 bg-amber-950/25 p-6">
                <div className="flex items-center gap-2 font-semibold text-amber-300">
                  <AlertTriangle className="h-5 w-5" />
                  Недостаточно данных для надёжной трактовки
                </div>
                <p className="mt-2 text-sm text-amber-100/90">{analysis.reasonText}</p>
                <div className="mt-4 rounded-xl border border-amber-500/20 bg-slate-950/60 p-3 text-xs text-slate-300">
                  <strong>Что влияет на ответ:</strong> вид «{currentProfile.name}», ввод «
                  {signalText || '—'}», контекст «{contextText || 'не указан'}». Пользовательские
                  поправки не превращают неподтверждённый сигнал в научный факт.
                </div>
              </div>
            )}

            {/* Основная трактовка и альтернативы */}
            {status !== 'loading' &&
              status !== 'error' &&
              !analysis.insufficientData &&
              primaryCandidate && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <span className="text-xs font-medium uppercase tracking-wider text-emerald-400">
                          Основная гипотеза
                        </span>
                        <h2 className="mt-1 text-lg font-bold text-white">
                          {primaryCandidate.rule.meaning}
                        </h2>
                      </div>
                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-right">
                        <div className="text-lg font-bold text-emerald-300">
                          {Math.round(primaryCandidate.confidence * 100)}%
                        </div>
                        <div className="text-[11px] text-emerald-200/80">уверенность</div>
                      </div>
                    </div>

                    {/* Разделение ввода, контекста и источника */}
                    <div className="mt-4 grid grid-cols-1 gap-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs sm:grid-cols-3">
                      <div>
                        <div className="text-slate-400">Введённый сигнал</div>
                        <div className="mt-0.5 font-medium text-slate-100">
                          {signalText || '—'}
                        </div>
                        <div className="mt-1 text-[11px] text-emerald-300">
                          Признаки:{' '}
                          {primaryCandidate.matchedKeywords.length > 0
                            ? primaryCandidate.matchedKeywords.join(', ')
                            : 'по весу адаптации'}
                        </div>
                      </div>

                      <div>
                        <div className="text-slate-400">Контекст</div>
                        <div className="mt-0.5 font-medium text-slate-100">
                          {contextText || 'не указан'}
                        </div>
                        <div className="mt-1 text-[11px] text-slate-300">
                          Поправка контекста:{' '}
                          {primaryCandidate.contextBonus >= 0
                            ? `+${Math.round(primaryCandidate.contextBonus * 100)}%`
                            : `${Math.round(primaryCandidate.contextBonus * 100)}%`}
                        </div>
                      </div>

                      <div>
                        <div className="text-slate-400">База и адаптация</div>
                        <div className="mt-0.5 font-medium text-slate-100">
                          База: {Math.round(primaryCandidate.rule.baseConfidence * 100)}% ·
                          Адаптация: {primaryCandidate.offset >= 0 ? '+' : ''}
                          {Math.round(primaryCandidate.offset * 100)}%
                        </div>
                        <a
                          href={primaryCandidate.source.url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-block text-[11px] text-emerald-400 underline"
                        >
                          Источник: {primaryCandidate.source.authors} ({primaryCandidate.source.year})
                        </a>
                      </div>
                    </div>

                    <p className="mt-3 text-xs text-slate-400">
                      <strong className="text-slate-300">Ограничение:</strong>{' '}
                      {primaryCandidate.rule.limitations}
                    </p>

                    {/* Обратная связь и адаптация по правилу */}
                    <div className="mt-4 border-t border-slate-800 pt-4">
                      <div className="text-xs font-medium text-slate-300">
                        Обратная связь (меняет только пользовательский вес трактовки, не научный
                        факт):
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        {(['confirm', 'reject'] as FeedbackAction[]).map((act) => {
                          const isConfirm = act === 'confirm';
                          const currentChoice = selectedFeedback[primaryCandidate.rule.id];
                          const activeAction = currentChoice?.action === act;
                          return (
                            <button
                              key={act}
                              type="button"
                              onClick={() => {
                                const firstOpt = FEEDBACK_OPTIONS[act][0];
                                setSelectedFeedback((prev) => ({
                                  ...prev,
                                  [primaryCandidate.rule.id]: {
                                    action: act,
                                    optionId:
                                      prev[primaryCandidate.rule.id]?.action === act
                                        ? prev[primaryCandidate.rule.id].optionId
                                        : firstOpt.id,
                                  },
                                }));
                              }}
                              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                                activeAction
                                  ? isConfirm
                                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                                    : 'border-rose-400 bg-rose-500/20 text-rose-200'
                                  : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                              }`}
                            >
                              {isConfirm ? (
                                <ThumbsUp className="h-3.5 w-3.5" />
                              ) : (
                                <ThumbsDown className="h-3.5 w-3.5" />
                              )}
                              {isConfirm ? 'Подтвердить' : 'Не подходит'}
                            </button>
                          );
                        })}

                        {selectedFeedback[primaryCandidate.rule.id] && (
                          <>
                            <select
                              value={selectedFeedback[primaryCandidate.rule.id].optionId}
                              onChange={(e) =>
                                setSelectedFeedback((prev) => ({
                                  ...prev,
                                  [primaryCandidate.rule.id]: {
                                    ...prev[primaryCandidate.rule.id],
                                    optionId: e.target.value,
                                  },
                                }))
                              }
                              className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
                            >
                              {FEEDBACK_OPTIONS[
                                selectedFeedback[primaryCandidate.rule.id].action
                              ].map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.label} ({opt.delta >= 0 ? '+' : ''}
                                  {Math.round(opt.delta * 100)}%)
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              onClick={() => handleApplyFeedback(primaryCandidate.rule)}
                              className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Применить
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Альтернативные трактовки */}
                  {alternativeCandidates.length > 0 && (
                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
                      <h3 className="text-sm font-semibold text-white">
                        Альтернативные трактовки для сравнения
                      </h3>
                      <div className="mt-3 space-y-2.5">
                        {alternativeCandidates.map((alt) => (
                          <div
                            key={alt.rule.id}
                            className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-slate-200">{alt.rule.meaning}</span>
                              <span className="rounded-md bg-slate-800 px-2 py-0.5 font-semibold text-slate-300">
                                {Math.round(alt.confidence * 100)}%
                              </span>
                            </div>
                            <p className="mt-1 text-slate-400">{alt.rule.limitations}</p>
                            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                              <span>
                                Адаптация: {alt.offset >= 0 ? '+' : ''}
                                {Math.round(alt.offset * 100)}%
                              </span>
                              <a
                                href={alt.source.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-emerald-400 underline"
                              >
                                {alt.source.title} ({alt.source.year})
                              </a>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

            {/* Журнал адаптации */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">
                  Журнал адаптации (хранится в localStorage)
                </h3>
                <span className="text-xs text-slate-400">
                  Активных поправок: {Object.keys(persisted.offsets).length}
                </span>
              </div>

              {persisted.logs.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">
                  Изменений пока нет. Оцените трактовку выше, чтобы увидеть, как система
                  адаптируется.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {persisted.logs.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-col justify-between gap-1 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs sm:flex-row sm:items-center"
                    >
                      <div>
                        <span className="text-slate-500">[{item.timestamp}]</span>{' '}
                        <strong className="text-slate-200">{item.speciesName}:</strong>{' '}
                        <span className="text-slate-300">{item.meaning}</span>{' '}
                        <span className="text-slate-400">— {item.reasonLabel}</span>
                      </div>
                      <span className="shrink-0 font-semibold text-emerald-300">
                        {item.delta >= 0 ? '+' : ''}
                        {Math.round(item.delta * 100)}% (итог: {item.newOffset >= 0 ? '+' : ''}
                        {Math.round(item.newOffset * 100)}%)
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default App;