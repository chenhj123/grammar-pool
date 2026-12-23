import { pathToFileURL } from 'node:url';
import { PasswordHasher } from '@nestjs/authentication';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import type { CardStatus } from '../src/generated/prisma/enums.js';

/** The account `pnpm prisma:seed` fills with sample data. Development only. */
export const DEMO_ACCOUNT = {
  email: 'demo@example.com',
  password: 'grammar-pool-demo',
  displayName: 'Demo learner',
};

interface SeedCard {
  stage: number;
  status: CardStatus;
  intervalMinutes: number;
  /** When the next review comes due, relative to the moment of seeding. */
  dueInMinutes: number;
  reviewCount: number;
  lapseCount?: number;
}

interface SeedExercise {
  type: 'CLOZE' | 'CHOICE' | 'CORRECTION' | 'TRANSLATION';
  prompt: string;
  options?: string[];
  answer: string;
  acceptedAnswers?: string[];
  explanation: string;
}

interface SeedItem {
  title: string;
  category: string;
  tags: string[];
  summary: string;
  explanation: string;
  usageNotes: string;
  difficulty: number;
  examples: { sentence: string; translation: string; note?: string }[];
  pitfalls: { wrong: string; correct: string; explanation?: string }[];
  exercises?: SeedExercise[];
  card?: SeedCard;
}

const ITEMS: SeedItem[] = [
  {
    title: '现在完成时',
    category: '时态',
    tags: ['现在完成时', 'since/for'],
    summary: '表示过去发生、持续到现在，或对现在有影响的动作。',
    explanation: [
      '`have/has + 过去分词`',
      '',
      '- **持续**：动作从过去延续到现在，常与 `for`、`since` 连用。',
      '- **影响**：动作已完成，但结果留在现在，常与 `already`、`yet`、`just` 连用。',
    ].join('\n'),
    usageNotes: [
      '- 与具体过去时间（yesterday、in 2020）连用时用一般过去时。',
      '- `have been to` 表示"去过并已回来"，`have gone to` 表示"去了还没回来"。',
    ].join('\n'),
    difficulty: 3,
    examples: [
      {
        sentence: 'I have lost my keys.',
        translation: '我把钥匙弄丢了。',
        note: '结果留在现在：现在找不到',
      },
      {
        sentence: 'She has lived here for ten years.',
        translation: '她在这儿住了十年了。',
        note: '持续到现在',
      },
      {
        sentence: 'Have you finished the report yet?',
        translation: '报告你写完了吗？',
      },
    ],
    pitfalls: [
      {
        wrong: 'I have seen him yesterday.',
        correct: 'I saw him yesterday.',
        explanation: '与具体过去时间连用，用一般过去时。',
      },
      {
        wrong: 'I have been to Beijing last year.',
        correct: 'I went to Beijing last year.',
      },
    ],
    exercises: [
      {
        type: 'CLOZE',
        prompt: 'I ____ (lose) my keys.',
        answer: 'have lost',
        acceptedAnswers: ["'ve lost"],
        explanation: '现在完成时强调对现在的影响：钥匙现在找不到。',
      },
      {
        type: 'CHOICE',
        prompt: 'She ____ here for ten years.',
        options: ['has lived', 'lived', 'has been living', 'lives'],
        answer: 'has lived',
        explanation: 'for ten years 表示持续到现在，用现在完成时。',
      },
    ],
    card: {
      stage: 4,
      status: 'REVIEW',
      intervalMinutes: 2880,
      dueInMinutes: -30,
      reviewCount: 5,
    },
  },
  {
    title: '一般过去时',
    category: '时态',
    tags: ['一般过去时', '过去时间'],
    summary: '表示过去某个时间发生的动作或状态。',
    explanation: [
      '`动词过去式`（be 动词用 `was/were`）',
      '',
      '否定和疑问借助 `did`，动词还原：`didn’t go`、`Did you go?`',
    ].join('\n'),
    usageNotes: [
      '- 与 yesterday、last week、in 2020 等过去时间连用。',
      '- `did` 之后动词永远用原形。',
    ].join('\n'),
    difficulty: 2,
    examples: [
      { sentence: 'I saw him yesterday.', translation: '我昨天见到他了。' },
      {
        sentence: "We didn't go to the party.",
        translation: '我们没去参加聚会。',
      },
    ],
    pitfalls: [
      {
        wrong: "I didn't went there.",
        correct: "I didn't go there.",
        explanation: 'did 之后动词用原形。',
      },
      { wrong: 'Did she called you?', correct: 'Did she call you?' },
    ],
    exercises: [
      {
        type: 'CORRECTION',
        prompt: "I didn't went there.",
        answer: "I didn't go there.",
        explanation: 'did 之后动词用原形。',
      },
    ],
    card: {
      stage: 0,
      status: 'NEW',
      intervalMinutes: 0,
      dueInMinutes: 0,
      reviewCount: 0,
    },
  },
  {
    title: '定语从句',
    category: '从句',
    tags: ['定语从句', 'who/which/that'],
    summary: '用从句修饰名词，说明"哪一个"或"什么样的人或物"。',
    explanation: [
      '`关系词 + 从句`',
      '',
      '- 指人：`who`、`that`',
      '- 指物：`which`、`that`',
      '- 作状语：`where`（地点）、`when`（时间）、`why`（原因）',
    ].join('\n'),
    usageNotes: [
      '- 关系词在从句中作宾语时可以省略。',
      '- 非限制性定语从句（逗号之后）不能用 `that`。',
    ].join('\n'),
    difficulty: 3,
    examples: [
      {
        sentence: 'The man who called you is my teacher.',
        translation: '给你打电话的那个人是我老师。',
      },
      {
        sentence: 'The book I bought yesterday is good.',
        translation: '我昨天买的那本书不错。',
        note: '作宾语的 that 省略了',
      },
    ],
    pitfalls: [
      {
        wrong: 'The man which called you is my teacher.',
        correct: 'The man who called you is my teacher.',
        explanation: '指人用 who 或 that。',
      },
      {
        wrong: 'This is the house where I live in.',
        correct: 'This is the house where I live.',
        explanation: 'where 已经作状语，不再加 in。',
      },
    ],
    card: {
      stage: 1,
      status: 'LEARNING',
      intervalMinutes: 30,
      dueInMinutes: -10,
      reviewCount: 1,
    },
  },
  {
    title: '虚拟语气',
    category: '虚拟语气',
    tags: ['if', '与过去相反'],
    summary: '用动词的特殊形式表示与事实相反的假设、愿望或建议。',
    explanation: [
      '- 与现在相反：`If + 过去式, would + 动词原形`',
      '- 与过去相反：`If + had done, would have done`',
      '- 建议、要求：`suggest / insist / demand + (should) + 动词原形`',
    ].join('\n'),
    usageNotes: [
      '- `wish` 后接过去式，表示现在的愿望。',
      '- if 从句里不用 `would`。',
    ].join('\n'),
    difficulty: 4,
    examples: [
      {
        sentence: 'If I were you, I would take the job.',
        translation: '我要是你，就接这份工作。',
      },
      {
        sentence: 'If he had studied, he would have passed.',
        translation: '他要是学过，就通过了。',
      },
    ],
    pitfalls: [
      {
        wrong: 'If I would be you, I would take the job.',
        correct: 'If I were you, I would take the job.',
        explanation: 'if 从句不用 would。',
      },
      {
        wrong: 'I wish I know the answer.',
        correct: 'I wish I knew the answer.',
        explanation: 'wish 后用过去式。',
      },
    ],
    card: {
      stage: 0,
      status: 'NEW',
      intervalMinutes: 0,
      dueInMinutes: 0,
      reviewCount: 0,
    },
  },
  {
    title: '非谓语动词',
    category: '非谓语动词',
    tags: ['不定式', '动名词', '分词'],
    summary: '不单独作谓语的动词形式：不定式、动名词和分词。',
    explanation: [
      '- `to do`：目的，或尚未发生',
      '- `doing`：主动、进行',
      '- `done`：被动、完成',
    ].join('\n'),
    usageNotes: [
      '- `decide / plan / hope` 后接 `to do`；`enjoy / finish / avoid` 后接 `doing`。',
      '- `remember to do`（记得去做）与 `remember doing`（记得做过）意思不同。',
    ].join('\n'),
    difficulty: 4,
    examples: [
      {
        sentence: 'I stopped to rest.',
        translation: '我停下来休息。',
        note: 'to rest 是目的',
      },
      { sentence: 'I stopped resting.', translation: '我不再休息了。' },
    ],
    pitfalls: [
      {
        wrong: 'I enjoy to read.',
        correct: 'I enjoy reading.',
        explanation: 'enjoy 后接动名词。',
      },
      { wrong: 'She suggested to go.', correct: 'She suggested going.' },
    ],
    card: {
      stage: 0,
      status: 'NEW',
      intervalMinutes: 0,
      dueInMinutes: 0,
      reviewCount: 0,
    },
  },
  {
    title: '情态动词',
    category: '情态动词',
    tags: ['must', 'should', 'may'],
    summary: '表示能力、许可、义务、推测等语气，不能单独作谓语。',
    explanation: [
      '`情态动词 + 动词原形`',
      '',
      '- `must`：必须，或肯定推测',
      "- `can't`：否定推测",
      '- `should have done`：本该做而没做',
    ].join('\n'),
    usageNotes: [
      '- 情态动词没有第三人称单数变化。',
      '- `must` 的否定是 `needn’t`（不必）或 `mustn’t`（禁止），不是 `mustn’t not`。',
    ].join('\n'),
    difficulty: 2,
    examples: [
      {
        sentence: 'You must be tired.',
        translation: '你一定累了。',
        note: '肯定推测',
      },
      {
        sentence: 'You should have told me earlier.',
        translation: '你本该早点告诉我。',
      },
    ],
    pitfalls: [
      {
        wrong: 'She musts go.',
        correct: 'She must go.',
        explanation: '情态动词没有第三人称单数变化。',
      },
      {
        wrong: 'I should have went.',
        correct: 'I should have gone.',
        explanation: 'have 后用过去分词。',
      },
    ],
    card: {
      stage: 8,
      status: 'MASTERED',
      intervalMinutes: 43200,
      dueInMinutes: 43200,
      reviewCount: 9,
    },
  },
];

export interface SeedResult {
  email: string;
  /** How many grammar items the account has afterwards. */
  items: number;
  /** Whether this run added the sample items. */
  created: boolean;
}

/**
 * Creates the demo account and, the first time only, its sample grammar
 * items. Safe to run again: an account that already has items is left alone.
 */
export async function seed(prisma: PrismaClient): Promise<SeedResult> {
  const passwordHash = await new PasswordHasher().hash(DEMO_ACCOUNT.password);
  const user = await prisma.user.upsert({
    where: { email: DEMO_ACCOUNT.email },
    update: {},
    create: {
      email: DEMO_ACCOUNT.email,
      passwordHash,
      displayName: DEMO_ACCOUNT.displayName,
      timezone: 'Asia/Shanghai',
      notificationSetting: { create: { email: DEMO_ACCOUNT.email } },
    },
  });

  const existing = await prisma.grammarItem.count({
    where: { userId: user.id },
  });
  if (existing > 0) {
    return { email: user.email, items: existing, created: false };
  }

  const now = Date.now();
  await prisma.$transaction(async (tx) => {
    for (const item of ITEMS) {
      const { examples, pitfalls, exercises = [], card } = item;
      await tx.grammarItem.create({
        data: {
          userId: user.id,
          title: item.title,
          category: item.category,
          tags: item.tags,
          summary: item.summary,
          explanation: item.explanation,
          usageNotes: item.usageNotes,
          difficulty: item.difficulty,
          examples: {
            create: examples.map((example, index) => ({
              ...example,
              sortOrder: index,
            })),
          },
          pitfalls: {
            create: pitfalls.map((pitfall, index) => ({
              ...pitfall,
              sortOrder: index,
            })),
          },
          exercises: {
            create: exercises.map((exercise) => ({
              userId: user.id,
              type: exercise.type,
              prompt: exercise.prompt,
              options: exercise.options ?? [],
              answer: exercise.answer,
              acceptedAnswers: exercise.acceptedAnswers ?? [],
              explanation: exercise.explanation,
            })),
          },
          reviewCard: {
            create: {
              userId: user.id,
              stage: card?.stage ?? 0,
              status: card?.status ?? 'NEW',
              intervalMinutes: card?.intervalMinutes ?? 0,
              nextReviewAt: new Date(now + (card?.dueInMinutes ?? 0) * 60_000),
              startedAt:
                card && card.reviewCount > 0
                  ? new Date(now - 86_400_000)
                  : null,
              lastReviewedAt:
                card && card.reviewCount > 0 ? new Date(now - 3_600_000) : null,
              reviewCount: card?.reviewCount ?? 0,
              lapseCount: card?.lapseCount ?? 0,
            },
          },
        },
      });
    }
  });

  return { email: user.email, items: ITEMS.length, created: true };
}

const isEntryPoint =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntryPoint) {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL is not set. Copy .env.example to .env and fill it in.',
    );
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  try {
    const result = await seed(prisma);
    console.log(
      result.created
        ? `Seeded ${result.items} grammar items for ${result.email} (password: ${DEMO_ACCOUNT.password})`
        : `${result.email} already has ${result.items} grammar items; nothing was added`,
    );
  } finally {
    await prisma.$disconnect();
  }
}
