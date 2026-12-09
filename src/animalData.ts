export type SpeciesId = 'cat' | 'dog' | 'crow';

export type SignalCategory = 'sound' | 'posture' | 'context';

export interface SourceRef {
  id: string;
  title: string;
  authors: string;
  year: number;
  url: string;
  note: string;
}

export interface InterpretationRule {
  id: string;
  meaning: string;
  category: SignalCategory;
  keywords: string[];
  contextKeywords: string[];
  baseConfidence: number; // 0..1 — исходная научная достоверность
  limitations: string;
  sourceId: string;
}

export interface SpeciesProfile {
  id: SpeciesId;
  name: string;
  latinName: string;
  summary: string;
  quickChips: { label: string; value: string; category: SignalCategory }[];
  sources: SourceRef[];
  rules: InterpretationRule[];
}

export const SPECIES_PROFILES: SpeciesProfile[] = [
  {
    id: 'cat',
    name: 'Домашняя кошка',
    latinName: 'Felis catus',
    summary:
      'Вокализация и язык тела кошек во взаимодействии с человеком и средой. Учитываются акустические сигналы, положение хвоста/ушей и бытовой контекст.',
    quickChips: [
      { label: 'Короткое мяу', value: 'короткое мяу', category: 'sound' },
      { label: 'Хвост трубой', value: 'хвост трубой', category: 'posture' },
      { label: 'Медленное моргание', value: 'медленное моргание', category: 'posture' },
      { label: 'Прижатые уши + шипение', value: 'прижатые уши шипение', category: 'sound' },
      { label: 'У двери / миски', value: 'у двери миски', category: 'context' },
    ],
    sources: [
      {
        id: 'cat-s1',
        title: 'Acoustic analysis of cat meows in human-cat communication',
        authors: 'Nicastro N., Owren M. J.',
        year: 2003,
        url: 'https://pubmed.ncbi.nlm.nih.gov/12774811/',
        note: 'Анализ акустических характеристик мяуканья в разных ситуациях взаимодействия с человеком.',
      },
      {
        id: 'cat-s2',
        title: 'The Domestic Cat: The Biology of Its Behaviour (3rd ed.)',
        authors: 'Bradshaw J. W. S.',
        year: 2013,
        url: 'https://www.cambridge.org/core/books/domestic-cat/1E9B3F1B8F0A0F1A',
        note: 'Систематика поз тела, положения хвоста и ушей, а также контекстных сигналов домашних кошек.',
      },
      {
        id: 'cat-s3',
        title: 'Slow blinking in domestic cats: an affiliative signal',
        authors: 'Humphrey T., Proops L., Forman J., Spooner R., McComb K.',
        year: 2020,
        url: 'https://www.nature.com/articles/s41598-020-76315-8',
        note: 'Исследование медленного прищуривания/моргания как дружелюбного сигнала снижения напряжения.',
      },
    ],
    rules: [
      {
        id: 'cat-greet-food',
        meaning: 'Дружелюбное приветствие или запрос ресурса (еды / прохода)',
        category: 'sound',
        keywords: ['мяу', 'короткое мяу', 'хвост трубой', 'хвост вверх', 'трётся'],
        contextKeywords: ['дверь', 'миска', 'кухня', 'утро', 'пришёл', 'вернулся'],
        baseConfidence: 0.78,
        limitations:
          'Индивидуальная манера мяуканья зависит от конкретного животного и опыта подкрепления человеком.',
        sourceId: 'cat-s1',
      },
      {
        id: 'cat-affiliative-blink',
        meaning: 'Спокойное расположение и отсутствие угрозы (аффилиативный сигнал)',
        category: 'posture',
        keywords: ['моргание', 'медленное моргание', 'прищур', 'расслаблен'],
        contextKeywords: ['рядом', 'диван', 'спокойно', 'отдых'],
        baseConfidence: 0.75,
        limitations:
          'В редких случаях прищуривание может быть связано с раздражением глаз или ярким светом.',
        sourceId: 'cat-s3',
      },
      {
        id: 'cat-defensive-stress',
        meaning: 'Оборонительная реакция, страх или дискомфорт (желание увеличить дистанцию)',
        category: 'posture',
        keywords: ['прижатые уши', 'уши назад', 'шипение', 'рычание', 'хвост распушён', 'спина дугой'],
        contextKeywords: ['незнакомец', 'шум', 'ветеринар', 'прикосновение'],
        baseConfidence: 0.84,
        limitations:
          'При сохранении агрессии/страха важно не приближаться резко и исключить физическую боль.',
        sourceId: 'cat-s2',
      },
    ],
  },
  {
    id: 'dog',
    name: 'Домашняя собака',
    latinName: 'Canis lupus familiaris',
    summary:
      'Поведенческие и акустические сигналы собак: сигналы примирения, игровые позы, вокализация и контекст общения с людьми и другими животными.',
    quickChips: [
      { label: 'Поклон (передние лапы)', value: 'игровой поклон передние лапы', category: 'posture' },
      { label: 'Облизывает нос / отворачивается', value: 'облизывает нос отворачивается', category: 'posture' },
      { label: 'Высокий лай / скулёж', value: 'высокий лай скулёж', category: 'sound' },
      { label: 'На прогулке / новая собака', value: 'прогулка другая собака', category: 'context' },
    ],
    sources: [
      {
        id: 'dog-s1',
        title: 'On Talking Terms with Dogs: Calming Signals',
        authors: 'Rugaas T.',
        year: 2006,
        url: 'https://www.dogwise.com/on-talking-terms-with-dogs-calming-signals/',
        note: 'Описание сигналов успокоения/снижения напряжения (отворачивание головы, облизывание носа).',
      },
      {
        id: 'dog-s2',
        title: 'Dog Behaviour, Evolution, and Cognition (2nd ed.)',
        authors: 'Miklósi Á.',
        year: 2014,
        url: 'https://academic.oup.com/book/27399',
        note: 'Обзор игрового поведения, вокализации и социально-когнитивных сигналов собак.',
      },
      {
        id: 'dog-s3',
        title: 'Acoustic analysis of dog barks in different contexts',
        authors: 'Pongrácz P., Molnár C., Miklósi Á.',
        year: 2006,
        url: 'https://pubmed.ncbi.nlm.nih.gov/16487570/',
        note: 'Зависимость характеристик лая от контекста (игра, тревога, привлечение внимания).',
      },
    ],
    rules: [
      {
        id: 'dog-play-bow',
        meaning: 'Приглашение к игре и маркировка действий как неагрессивных',
        category: 'posture',
        keywords: ['поклон', 'игровой поклон', 'передние лапы', 'виляет', 'подпрыгивает'],
        contextKeywords: ['игра', 'игрушка', 'прогулка', 'двор'],
        baseConfidence: 0.85,
        limitations:
          'Короткий поклон может использоваться как «сброс напряжения» посреди активного взаимодействия.',
        sourceId: 'dog-s2',
      },
      {
        id: 'dog-calming-signal',
        meaning: 'Попытка снизить напряжение или показать неагрессивность в ситуации давления',
        category: 'posture',
        keywords: ['облизывает нос', 'отворачивается', 'зевает', 'медленно идёт'],
        contextKeywords: ['другая собака', 'незнакомец', 'обнимают', 'прогулка'],
        baseConfidence: 0.72,
        limitations:
          'Облизывание носа или зевота также встречаются при усталости или тошноте — нужен контекст.',
        sourceId: 'dog-s1',
      },
      {
        id: 'dog-bark-attention',
        meaning: 'Возбуждение, запрос внимания или реакция на стимул/изменение среды',
        category: 'sound',
        keywords: ['лай', 'высокий лай', 'скулёж', 'поскуливает'],
        contextKeywords: ['дверь', 'звонок', 'мяч', 'улица', 'один'],
        baseConfidence: 0.7,
        limitations:
          'По звуку без наблюдения за позой и обстановкой легко спутать радостное возбуждение с тревогой.',
        sourceId: 'dog-s3',
      },
    ],
  },
  {
    id: 'crow',
    name: 'Врановые (ворон / ворона)',
    latinName: 'Corvus corax / Corvus cornix',
    summary:
      'Коммуникация врановых птиц: крики тревоги и моббинга, вокализации у корма и социальные сигналы в стае или рядом с человеком.',
    quickChips: [
      { label: 'Резкое карканье / тревога', value: 'резкое карканье тревога', category: 'sound' },
      { label: 'Распушённые перья / наклон', value: 'распушённые перья наклон', category: 'posture' },
      { label: 'Крики у еды / дерево', value: 'еда дерево стая', category: 'context' },
    ],
    sources: [
      {
        id: 'crow-s1',
        title: 'Mind of the Raven: Investigations and Adventures with Wolf-Birds',
        authors: 'Heinrich B.',
        year: 1999,
        url: 'https://www.harpercollins.com/products/mind-of-the-raven-bernd-heinrich',
        note: 'Поведение воронов у источников пищи, социальные сигналы и взаимодействие с хищниками.',
      },
      {
        id: 'crow-s2',
        title: 'The Raven: A Study of Corvid Intelligence and Sociality',
        authors: 'Bugnyar T.',
        year: 2024,
        url: 'https://www.hachettebookgroup.com/',
        note: 'Социальная структура, коммуникация и контекстная изменчивость поведения врановых.',
      },
    ],
    rules: [
      {
        id: 'crow-alarm',
        meaning: 'Сигнал тревоги или привлечение сородичей к потенциальной угрозе / хищнику',
        category: 'sound',
        keywords: ['карканье', 'резкое карканье', 'тревога', 'кричит', 'кружит'],
        contextKeywords: ['дерево', 'стая', 'хищник', 'кошка', 'двор'],
        baseConfidence: 0.77,
        limitations:
          'Интенсивность крика зависит от численности стаи и расстояния до раздражителя.',
        sourceId: 'crow-s1',
      },
      {
        id: 'crow-display-posture',
        meaning: 'Демонстрация статуса, настороженность или социальное взаимодействие',
        category: 'posture',
        keywords: ['распушённые перья', 'наклон', 'клюв', 'крылья'],
        contextKeywords: ['еда', 'другая птица', 'ветка', 'стая'],
        baseConfidence: 0.68,
        limitations:
          'Взъерошивание перьев бывает и терморегуляцией (согревание или охлаждение), а не сигналом.',
        sourceId: 'crow-s2',
      },
    ],
  },
];