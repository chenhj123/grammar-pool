import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ReminderService } from '../src/modules/notifications/reminder.service.js';
import {
  api,
  createTestApp,
  signUp,
  type ApiClient,
  type TestApp,
  type Tokens,
} from './helpers/test-app.js';

/** What the model answers when asked to describe a grammar point. */
const suggestion = {
  category: '时态',
  tags: ['现在完成时', 'since/for'],
  summary: '表示过去发生并持续到现在，或对现在有影响的动作。',
  explanation: '`have/has + 过去分词`',
  usageNotes: '- 强调对现在的影响',
  difficulty: 3,
  examples: [
    {
      sentence: 'I have lost my keys.',
      translation: '我把钥匙弄丢了。',
      note: null,
    },
  ],
  pitfalls: [
    {
      wrong: 'I have seen him yesterday.',
      correct: 'I saw him yesterday.',
      explanation: null,
    },
  ],
};

const cloze = {
  type: 'CLOZE',
  prompt: 'I ____ (lose) my keys.',
  options: [],
  answer: 'have lost',
  acceptedAnswers: ["'ve lost"],
  explanation: '现在完成时强调对现在的影响。',
};

const choice = {
  type: 'CHOICE',
  prompt: 'She ____ here for ten years.',
  options: ['has lived', 'lived', 'has been living', 'lives'],
  answer: 'has lived',
  acceptedAnswers: [],
  explanation: '持续到现在的动作用现在完成时。',
};

const translation = {
  type: 'TRANSLATION',
  prompt: '我把钥匙弄丢了。',
  options: [],
  answer: 'I have lost my keys.',
  acceptedAnswers: [],
  explanation: '用现在完成时表示对现在的影响。',
};

interface Mistake {
  id: string;
  grammarItemTitle: string;
  wrongAnswer: string;
  note: string | null;
  resolvedAt: string | null;
  exercise: { prompt: string; answer: string };
}

describe('Practice, mistakes and reminders (e2e)', () => {
  let ctx: TestApp;
  let ada: Tokens;
  let client: ApiClient;
  let itemId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    ada = await signUp(ctx.app, 'ada@example.com');
    client = api(ctx.app, ada.accessToken);

    const item = await client.post('/grammar-items', {
      title: '现在完成时',
      category: '时态',
      summary: '表示过去发生并持续到现在，或对现在有影响的动作。',
      explanation: '`have/has + 过去分词`',
      usageNotes: '',
    });
    expect(item.statusCode).toBe(201);
    itemId = item.json<{ id: string }>().id;
  });

  afterAll(() => ctx.close());

  it('drafts a grammar item, and the draft can be saved as it is', async () => {
    ctx.model.reply({ object: suggestion });

    const res = await client.post('/ai/grammar-suggestions', {
      title: '现在完成时',
      notes: '总是和一般过去时混',
    });

    expect(res.statusCode).toBe(200);
    const draft = res.json<typeof suggestion>();
    expect(draft).toMatchObject({
      category: '时态',
      summary: suggestion.summary,
      difficulty: 3,
    });
    // The model's nulls become absent fields, which is what `POST /grammar-items` accepts.
    expect(draft.examples[0]).not.toHaveProperty('note');
    expect(ctx.model.lastCall?.lastUserMessage).toContain('现在完成时');
    expect(ctx.model.lastCall?.lastUserMessage).toContain('总是和一般过去时混');
    expect(ctx.model.lastCall?.instructions).toContain(
      'English grammar teacher',
    );

    const saved = await client.post('/grammar-items', {
      title: '现在完成时（AI 草稿）',
      ...draft,
      source: 'AI_ASSISTED',
    });
    expect(saved.statusCode).toBe(201);
    expect(saved.json()).toMatchObject({
      title: '现在完成时（AI 草稿）',
      source: 'AI_ASSISTED',
      examples: [{ sentence: 'I have lost my keys.' }],
      pitfalls: [{ wrong: 'I have seen him yesterday.' }],
    });
  });

  it('logs what each model call was asked and what it used', async () => {
    const logs = await ctx.prisma.aiGeneration.findMany({
      where: { userId: ada.user.id, task: 'GRAMMAR_SUGGESTION' },
    });

    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      status: 'SUCCESS',
      model: expect.any(String),
      promptVersion: expect.any(String),
      inputTokens: 10,
      outputTokens: 10,
      durationMs: expect.any(Number),
    });
    expect(logs[0].input).toMatchObject({ title: '现在完成时' });
    expect(logs[0].output).toMatchObject({ category: '时态' });
  });

  it('asks the model once more when its answer does not fit, and gives up after that', async () => {
    // The fake model is shared by the tests of this file, so count from here.
    const callsBefore = ctx.model.calls.length;
    ctx.model.reply(
      { object: { category: '时态' } },
      { object: { category: '时态' } },
    );

    const res = await client.post('/ai/grammar-suggestions', {
      title: '一般过去时',
    });

    expect(res.statusCode).toBe(502);
    expect(res.json()).toMatchObject({ code: 'AI_INVALID_OUTPUT' });
    expect(ctx.model.calls).toHaveLength(callsBefore + 2);
    // The second try tells the model what was wrong with the first.
    expect(ctx.model.calls.at(-1)?.lastUserMessage).toContain(
      'previous answer was rejected',
    );
    expect(ctx.model.calls.at(-1)?.lastUserMessage).toContain('tags');

    const failed = await ctx.prisma.aiGeneration.findFirst({
      where: { userId: ada.user.id, status: 'FAILED' },
    });
    expect(failed?.error).toBeTruthy();
  });

  it('drafts exercises, keeping the ones that hold together', async () => {
    ctx.model.reply({
      object: {
        exercises: [
          cloze,
          // A multiple-choice question with one option is no question: dropped.
          { ...choice, options: ['has lived'], answer: 'has lived' },
          choice,
        ],
      },
    });

    const res = await client.post('/ai/exercise-suggestions', {
      grammarItemId: itemId,
      count: 3,
      types: ['CLOZE', 'CHOICE'],
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toHaveLength(2);
    expect(ctx.model.lastCall?.lastUserMessage).toContain('CLOZE');

    const saved = await client.post('/exercises', {
      grammarItemId: itemId,
      exercises: res.json(),
    });
    expect(saved.statusCode).toBe(201);
    expect(saved.json()).toHaveLength(2);
  });

  it('grades exact-match answers and files the wrong ones in the mistake book', async () => {
    const exercises = (
      await client.get(`/exercises?grammarItemId=${itemId}`)
    ).json<{ id: string; type: string }[]>();
    const clozeId = exercises.find((exercise) => exercise.type === 'CLOZE')!.id;
    const choiceId = exercises.find(
      (exercise) => exercise.type === 'CHOICE',
    )!.id;

    const right = await client.post(`/exercises/${clozeId}/attempts`, {
      answer: 'have lost',
    });
    expect(right.statusCode).toBe(200);
    expect(right.json()).toMatchObject({
      isCorrect: true,
      feedback: null,
      correctAnswer: 'have lost',
      explanation: cloze.explanation,
    });

    // The same answer whatever its capitalisation, spacing and final punctuation.
    const alternative = await client.post(`/exercises/${clozeId}/attempts`, {
      answer: ' HAVE  LOST. ',
    });
    expect(alternative.json()).toMatchObject({ isCorrect: true });

    const wrong = await client.post(`/exercises/${choiceId}/attempts`, {
      answer: 'lived',
    });
    expect(wrong.json()).toMatchObject({
      isCorrect: false,
      correctAnswer: 'has lived',
    });

    const mistakes = await client.get('/mistakes');
    expect(mistakes.json()).toMatchObject({ total: 1 });
    const mistake = mistakes.json<{ items: Mistake[] }>().items[0];
    expect(mistake).toMatchObject({
      grammarItemTitle: '现在完成时',
      wrongAnswer: 'lived',
      note: null,
      resolvedAt: null,
    });
    expect(mistake.exercise.prompt).toBe(choice.prompt);
  });

  it('has the model grade an open-ended answer', async () => {
    const created = await client.post('/exercises', {
      grammarItemId: itemId,
      exercises: [translation],
    });
    const exerciseId = created.json<{ id: string }[]>()[0].id;

    ctx.model.reply({
      object: {
        isCorrect: true,
        feedback: '翻译正确，用了现在完成时。',
        correctedAnswer: null,
      },
    });
    const right = await client.post(`/exercises/${exerciseId}/attempts`, {
      answer: 'I have lost my keys',
    });
    expect(right.json()).toMatchObject({
      isCorrect: true,
      feedback: '翻译正确，用了现在完成时。',
    });
    expect(ctx.model.lastCall?.lastUserMessage).toContain('TRANSLATION');
    expect(ctx.model.lastCall?.lastUserMessage).toContain(
      'I have lost my keys',
    );

    ctx.model.reply({
      object: {
        isCorrect: false,
        feedback: '这里要用现在完成时。',
        correctedAnswer: 'I have lost my keys.',
      },
    });
    const wrong = await client.post(`/exercises/${exerciseId}/attempts`, {
      answer: 'I lost my keys.',
    });
    expect(wrong.json()).toMatchObject({
      isCorrect: false,
      feedback: '这里要用现在完成时。',
    });

    // Missed again: the mistake is filed once, with the latest wrong answer.
    expect((await client.get('/mistakes')).json()).toMatchObject({ total: 2 });
    expect(
      (await client.get('/mistakes?status=resolved')).json(),
    ).toMatchObject({ total: 0 });
  });

  it('judges a sentence the learner wrote', async () => {
    ctx.model.reply({
      object: {
        isCorrect: false,
        feedback: '缺少 have。',
        correctedAnswer: 'I have lost my keys.',
      },
    });

    const res = await client.post('/ai/sentence-check', {
      grammarItemId: itemId,
      sentence: 'I lost my keys.',
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      isCorrect: false,
      feedback: '缺少 have。',
      correctedAnswer: 'I have lost my keys.',
    });
  });

  it('shows the questions in the review queue without their answers', async () => {
    const queue = await client.get('/review/queue');
    const entry = queue
      .json<{
        items: {
          grammarItem: { id: string };
          exercises: Record<string, unknown>[];
        }[];
      }>()
      .items.find((candidate) => candidate.grammarItem.id === itemId);

    expect(entry?.exercises).toHaveLength(3);
    for (const exercise of entry!.exercises) {
      expect(Object.keys(exercise).sort()).toEqual([
        'id',
        'options',
        'prompt',
        'type',
      ]);
    }
  });

  it('annotates and resolves mistakes', async () => {
    const mistakes = (await client.get('/mistakes')).json<{
      items: Mistake[];
    }>().items;
    const mistake = mistakes.find((entry) => entry.wrongAnswer === 'lived')!;

    const noted = await client.patch(`/mistakes/${mistake.id}`, {
      note: 'yesterday 要用一般过去时',
    });
    expect(noted.statusCode).toBe(200);
    expect(noted.json()).toMatchObject({ note: 'yesterday 要用一般过去时' });

    const resolved = await client.post(`/mistakes/${mistake.id}/resolve`);
    expect(resolved.statusCode).toBe(200);
    expect(resolved.json<Mistake>().resolvedAt).not.toBeNull();

    // Already resolved: nothing to resolve.
    expect(
      (await client.post(`/mistakes/${mistake.id}/resolve`)).statusCode,
    ).toBe(404);
    expect((await client.get('/mistakes')).json()).toMatchObject({ total: 1 });
    expect(
      (await client.get('/mistakes?status=resolved')).json(),
    ).toMatchObject({ total: 1 });
    expect((await client.get('/mistakes?status=all')).json()).toMatchObject({
      total: 2,
    });

    expect((await client.delete(`/mistakes/${mistake.id}`)).statusCode).toBe(
      204,
    );
    expect((await client.delete(`/mistakes/${mistake.id}`)).statusCode).toBe(
      404,
    );
  });

  it('sends a test message, then one reminder a day at the chosen time', async () => {
    const reminders = ctx.app.get(ReminderService);

    const before = await client.get('/notification-settings');
    expect(before.json()).toMatchObject({
      enabled: false,
      email: 'ada@example.com',
      notifyAt: '20:00',
    });

    const updated = await client.patch('/notification-settings', {
      enabled: true,
      notifyAt: '20:00',
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toMatchObject({ enabled: true, notifyAt: '20:00' });

    const invalid = await client.patch('/notification-settings', {
      notifyAt: '25:00',
    });
    expect(invalid.statusCode).toBe(400);

    const test = await client.post('/notification-settings/test');
    expect(test.statusCode).toBe(200);
    expect(ctx.mailbox.mails).toHaveLength(1);
    expect(ctx.mailbox.mails[0].subject).toContain('测试');
    expect(ctx.mailbox.mails[0].to[0].address).toBe('ada@example.com');

    // 19:00 in Shanghai: too early.
    await reminders.sendDueReminders(new Date('2026-01-01T11:00:00Z'));
    expect(ctx.mailbox.mails).toHaveLength(1);

    // 20:05: one reminder goes out.
    await reminders.sendDueReminders(new Date('2026-01-01T12:05:00Z'));
    expect(ctx.mailbox.mails).toHaveLength(2);
    expect(ctx.mailbox.mails[1].subject).toContain('待复习');
    expect(ctx.mailbox.mails[1].html).toContain('开始复习');

    // Later the same day: no second mail.
    await reminders.sendDueReminders(new Date('2026-01-01T14:00:00Z'));
    expect(ctx.mailbox.mails).toHaveLength(2);

    // The next day, after the chosen time again.
    await reminders.sendDueReminders(new Date('2026-01-02T12:05:00Z'));
    expect(ctx.mailbox.mails).toHaveLength(3);

    const setting = await client.get('/notification-settings');
    expect(
      setting.json<{ lastSentAt: string | null }>().lastSentAt,
    ).not.toBeNull();
  });
});
