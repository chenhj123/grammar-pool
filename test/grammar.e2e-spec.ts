import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  api,
  createTestApp,
  multipart,
  signUp,
  type TestApp,
  type Tokens,
} from './helpers/test-app.js';

const presentPerfect = {
  title: '现在完成时',
  category: '时态',
  tags: ['现在完成时', 'since/for'],
  summary: '表示过去发生并持续到现在，或对现在有影响的动作。',
  explanation: '`have/has + 过去分词`',
  usageNotes: '- 强调对现在的影响\n- 常与 already、yet、just 连用',
  difficulty: 3,
  examples: [
    {
      sentence: 'I have lost my keys.',
      translation: '我把钥匙弄丢了。',
      note: '强调现在找不到',
    },
  ],
  pitfalls: [
    {
      wrong: 'I have seen him yesterday.',
      correct: 'I saw him yesterday.',
      explanation: '与具体过去时间连用时用一般过去时。',
    },
  ],
};

interface GrammarItem {
  id: string;
  title: string;
  examples: { sentence: string }[];
  pitfalls: { wrong: string }[];
  reviewCard: { id: string; status: string; stage: number } | null;
}

interface Queue {
  items: {
    card: { id: string; stage: number };
    isNew: boolean;
    grammarItem: { title: string };
  }[];
  meta: { dueCount: number; newCount: number; newCardsDeferred: number };
}

describe('Grammar and review (e2e)', () => {
  let ctx: TestApp;
  let ada: Tokens;
  let bob: Tokens;

  beforeAll(async () => {
    ctx = await createTestApp();
    ada = await signUp(ctx.app, 'ada@example.com');
    bob = await signUp(ctx.app, 'bob@example.com');
  });

  afterAll(() => ctx.close());

  const create = async (
    token: Tokens,
    body: Record<string, unknown> = presentPerfect,
  ) => {
    const res = await api(ctx.app, token.accessToken).post(
      '/grammar-items',
      body,
    );
    expect(res.statusCode).toBe(201);
    return res.json<GrammarItem>();
  };

  it('creates a grammar item with its examples, pitfalls and review card', async () => {
    const item = await create(ada);

    expect(item).toMatchObject({
      title: '现在完成时',
      category: '时态',
      tags: ['现在完成时', 'since/for'],
      difficulty: 3,
      source: 'MANUAL',
      reviewCard: { status: 'NEW', stage: 0 },
    });
    expect(item.examples).toHaveLength(1);
    expect(item.pitfalls).toHaveLength(1);
  });

  it('fills in the optional fields and rejects an invalid item', async () => {
    const minimal = await create(ada, {
      title: '定语从句',
      category: '从句',
      summary: '修饰名词的从句。',
      explanation: '由关系代词或关系副词引导。',
    });
    expect(minimal).toMatchObject({
      tags: [],
      usageNotes: '',
      difficulty: 3,
      source: 'MANUAL',
    });

    const invalid = await api(ctx.app, ada.accessToken).post('/grammar-items', {
      title: '',
      category: '时态',
      summary: 'x',
      explanation: 'y',
      difficulty: 9,
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json().details.join(' ')).toContain('difficulty');
  });

  it('lists, filters and pages items', async () => {
    // A learner of their own, so the counts do not depend on the other tests.
    const carol = await signUp(ctx.app, 'carol@example.com');
    await create(carol, { ...presentPerfect, title: '现在完成时' });
    await create(carol, { ...presentPerfect, title: '一般过去时' });
    await create(carol, {
      ...presentPerfect,
      title: '虚拟语气',
      category: '虚拟语气',
      tags: ['if'],
    });

    const firstPage = await api(ctx.app, carol.accessToken).get(
      '/grammar-items?pageSize=2',
    );
    expect(firstPage.statusCode).toBe(200);
    expect(firstPage.json()).toMatchObject({
      total: 3,
      page: 1,
      pageSize: 2,
      totalPages: 2,
    });
    expect(firstPage.json().items).toHaveLength(2);

    const secondPage = await api(ctx.app, carol.accessToken).get(
      '/grammar-items?pageSize=2&page=2',
    );
    expect(secondPage.json().items).toHaveLength(1);

    const byKeyword = await api(ctx.app, carol.accessToken).get(
      '/grammar-items?keyword=虚拟',
    );
    expect(byKeyword.json()).toMatchObject({ total: 1 });
    expect(byKeyword.json().items[0].title).toBe('虚拟语气');

    const byTag = await api(ctx.app, carol.accessToken).get(
      '/grammar-items?tag=since%2Ffor',
    );
    expect(byTag.json()).toMatchObject({ total: 2 });

    const byCategory = await api(ctx.app, carol.accessToken).get(
      '/grammar-items?category=虚拟语气',
    );
    expect(byCategory.json()).toMatchObject({ total: 1 });

    const facets = await api(ctx.app, carol.accessToken).get(
      '/grammar-items/facets',
    );
    expect(facets.json()).toMatchObject({
      categories: [
        { name: '时态', count: 2 },
        { name: '虚拟语气', count: 1 },
      ],
      tags: expect.arrayContaining([{ name: 'since/for', count: 2 }]),
    });
  });

  it('hides an item from other learners', async () => {
    const item = await create(ada);

    expect(
      (await api(ctx.app, bob.accessToken).get(`/grammar-items/${item.id}`))
        .statusCode,
    ).toBe(404);
    expect(
      (await api(ctx.app, bob.accessToken).get('/grammar-items')).json(),
    ).toMatchObject({ total: 0 });
    expect(
      (
        await api(ctx.app, bob.accessToken).patch(`/grammar-items/${item.id}`, {
          title: 'x',
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (await api(ctx.app, bob.accessToken).delete(`/grammar-items/${item.id}`))
        .statusCode,
    ).toBe(404);
  });

  it('updates an item, replacing the examples it is sent', async () => {
    const item = await create(ada);

    const res = await api(ctx.app, ada.accessToken).patch(
      `/grammar-items/${item.id}`,
      {
        title: '现在完成时（持续）',
        examples: [
          {
            sentence: 'She has lived here for ten years.',
            translation: '她在这儿住了十年了。',
          },
        ],
      },
    );
    expect(res.statusCode).toBe(200);
    const updated = res.json<GrammarItem>();
    expect(updated.title).toBe('现在完成时（持续）');
    expect(updated.examples).toHaveLength(1);
    expect(updated.examples[0].sentence).toBe(
      'She has lived here for ten years.',
    );
    // Not sent, so untouched.
    expect(updated.pitfalls).toHaveLength(1);
    expect(updated).toMatchObject({
      tags: ['现在完成时', 'since/for'],
      usageNotes: presentPerfect.usageNotes,
      difficulty: 3,
    });

    const nulled = await api(ctx.app, ada.accessToken).patch(
      `/grammar-items/${item.id}`,
      { title: null },
    );
    expect(nulled.statusCode).toBe(400);

    const unknown = await api(ctx.app, ada.accessToken).get(
      '/grammar-items/not-a-uuid',
    );
    expect(unknown.statusCode).toBe(400);
  });

  it('deletes an item and takes it out of review', async () => {
    const item = await create(ada, {
      ...presentPerfect,
      title: '待删除的条目',
    });

    const deleted = await api(ctx.app, ada.accessToken).delete(
      `/grammar-items/${item.id}`,
    );
    expect(deleted.statusCode).toBe(204);
    expect(
      (await api(ctx.app, ada.accessToken).get(`/grammar-items/${item.id}`))
        .statusCode,
    ).toBe(404);

    const queue = await api(ctx.app, ada.accessToken).get('/review/queue');
    expect(
      queue
        .json<Queue>()
        .items.some((entry) => entry.grammarItem.title === item.title),
    ).toBe(false);
    expect(
      await ctx.prisma.reviewCard.count({ where: { grammarItemId: item.id } }),
    ).toBe(0);
  });

  it('walks a card through the review ladder', async () => {
    const item = await create(ada, { ...presentPerfect, title: '复习阶梯' });
    const client = api(ctx.app, ada.accessToken);

    const queue = await client.get('/review/queue');
    const card = queue
      .json<Queue>()
      .items.find((entry) => entry.grammarItem.title === '复习阶梯');
    expect(card).toMatchObject({ isNew: true });

    const remembered = await client.post(
      `/review/cards/${card!.card.id}/reviews`,
      {
        rating: 'GOOD',
        stage: 0,
        durationMs: 4200,
      },
    );
    expect(remembered.statusCode).toBe(200);
    expect(remembered.json()).toMatchObject({
      card: {
        stage: 1,
        status: 'LEARNING',
        intervalMinutes: 30,
        reviewCount: 1,
      },
      outcome: {
        rating: 'GOOD',
        stageBefore: 0,
        stageAfter: 1,
        lapsed: false,
        mastered: false,
      },
    });

    // The next review is half an hour away, so nothing is due right now.
    const afterReview = await client.get('/review/queue');
    expect(
      afterReview
        .json<Queue>()
        .items.some((entry) => entry.card.id === card!.card.id),
    ).toBe(false);

    // Sending the same review again does not move the card a second time.
    const repeated = await client.post(
      `/review/cards/${card!.card.id}/reviews`,
      { rating: 'GOOD', stage: 0 },
    );
    expect(repeated.statusCode).toBe(409);
    expect(repeated.json()).toMatchObject({ code: 'CARD_STAGE_CHANGED' });

    const forgotten = await client.post(
      `/review/cards/${card!.card.id}/reviews`,
      { rating: 'FORGOT', stage: 1 },
    );
    expect(forgotten.statusCode).toBe(200);
    expect(forgotten.json()).toMatchObject({
      card: {
        stage: 0,
        status: 'LEARNING',
        intervalMinutes: 5,
        lapseCount: 1,
        reviewCount: 2,
      },
      outcome: { lapsed: true },
    });

    // Back on the first step, it is due again in five minutes: not yet.
    const afterForgetting = await client.get('/review/queue');
    expect(
      afterForgetting
        .json<Queue>()
        .items.some((entry) => entry.card.id === card!.card.id),
    ).toBe(false);
    expect(
      await ctx.prisma.reviewLog.count({ where: { cardId: card!.card.id } }),
    ).toBe(2);

    const unknown = await client.post(
      '/review/cards/00000000-0000-4000-8000-000000000000/reviews',
      {
        rating: 'GOOD',
        stage: 0,
      },
    );
    expect(unknown.statusCode).toBe(404);
    expect(item.reviewCard).not.toBeNull();
  });

  it('enrolls an item later, resets a card and removes it', async () => {
    const client = api(ctx.app, ada.accessToken);
    const item = await create(ada, {
      ...presentPerfect,
      title: '稍后加入复习',
      addToReview: false,
    });
    expect(item.reviewCard).toBeNull();

    const enrolled = await client.post('/review/cards', {
      grammarItemId: item.id,
    });
    expect(enrolled.statusCode).toBe(201);
    expect(enrolled.json()).toMatchObject({
      grammarItemId: item.id,
      status: 'NEW',
      stage: 0,
    });

    // Enrolling twice leaves one card.
    const again = await client.post('/review/cards', {
      grammarItemId: item.id,
    });
    expect(again.json<{ id: string }>().id).toBe(
      enrolled.json<{ id: string }>().id,
    );

    await client.post(
      `/review/cards/${enrolled.json<{ id: string }>().id}/reviews`,
      { rating: 'EASY', stage: 0 },
    );
    const reset = await client.post(
      `/review/cards/${enrolled.json<{ id: string }>().id}/reset`,
    );
    expect(reset.statusCode).toBe(200);
    expect(reset.json()).toMatchObject({
      status: 'NEW',
      stage: 0,
      reviewCount: 1,
    });

    expect(
      (
        await client.delete(
          `/review/cards/${enrolled.json<{ id: string }>().id}`,
        )
      ).statusCode,
    ).toBe(204);
    expect(
      (
        await client.delete(
          `/review/cards/${enrolled.json<{ id: string }>().id}`,
        )
      ).statusCode,
    ).toBe(404);
  });

  it('holds new cards back once the daily limit is reached', async () => {
    const items = Array.from({ length: 21 }, (_, index) => ({
      ...presentPerfect,
      title: `批量 ${index + 1}`,
    }));
    const { payload, headers } = multipart(
      { format: 'json' },
      {
        name: 'file',
        filename: 'items.json',
        contentType: 'application/json',
        content: JSON.stringify(items),
      },
    );
    const imported = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/grammar-items/import',
      headers: { ...headers, authorization: `Bearer ${bob.accessToken}` },
      payload,
    });
    expect(imported.statusCode).toBe(201);
    expect(imported.json()).toEqual({ imported: 21, failed: [] });

    const queue = await api(ctx.app, bob.accessToken).get('/review/queue');
    expect(queue.json<Queue>().meta).toMatchObject({
      newCount: 21,
      newCardsDeferred: 1,
      dailyNewLimit: 20,
    });
    expect(queue.json<Queue>().items).toHaveLength(20);
  });

  it('exports items and imports them for another learner', async () => {
    const exported = await api(ctx.app, ada.accessToken).get(
      '/grammar-items/export',
    );
    expect(exported.statusCode).toBe(200);
    expect(exported.headers['content-disposition']).toContain(
      'attachment; filename="grammar-pool-',
    );
    const file = exported.json<{
      version: number;
      items: { title: string }[];
    }>();
    expect(file.version).toBe(1);
    expect(file.items.length).toBeGreaterThan(0);

    const { payload, headers } = multipart(
      { format: 'json' },
      {
        name: 'file',
        filename: 'items.json',
        contentType: 'application/json',
        content: JSON.stringify(file),
      },
    );
    const imported = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/grammar-items/import',
      headers: { ...headers, authorization: `Bearer ${bob.accessToken}` },
      payload,
    });
    expect(imported.statusCode).toBe(201);

    const csv = await api(ctx.app, ada.accessToken).get(
      '/grammar-items/export?format=csv',
    );
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.body.split('\n')[0]).toBe(
      'title,category,tags,summary,explanation,usageNotes,difficulty,examples,pitfalls',
    );
  });

  it('imports the valid rows of a CSV file and reports the rest', async () => {
    const csv = [
      'title,category,tags,summary,explanation,usageNotes,difficulty,examples,pitfalls',
      '被动语态,语态,被动;be,"用 be + 过去分词表示主语是动作承受者","`be + 过去分词`","",2,"[{""sentence"":""The book was written by her."",""translation"":""这本书是她写的。""}]",[]',
      ',时态,,,,'.replace(/,$/, ''),
      '情态动词,情态动词,must,表示必须,`must + 动词原形`,"",3,[],[]',
    ].join('\n');

    const { payload, headers } = multipart(
      { format: 'csv', addToReview: 'false' },
      {
        name: 'file',
        filename: 'items.csv',
        contentType: 'text/csv',
        content: csv,
      },
    );
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/grammar-items/import',
      headers: { ...headers, authorization: `Bearer ${bob.accessToken}` },
      payload,
    });

    expect(res.statusCode).toBe(201);
    const body = res.json<{
      imported: number;
      failed: { row: number; message: string }[];
    }>();
    expect(body.imported).toBe(2);
    expect(body.failed).toHaveLength(1);
    expect(body.failed[0].row).toBe(2);
    expect(body.failed[0].message).toContain('title');

    const passive = await api(ctx.app, bob.accessToken).get(
      '/grammar-items?keyword=被动语态',
    );
    expect(passive.json().items[0]).toMatchObject({
      tags: ['被动', 'be'],
      difficulty: 2,
      reviewCard: null,
    });
    expect(passive.json().items[0].examples[0].sentence).toBe(
      'The book was written by her.',
    );
  });

  it('reports statistics', async () => {
    const client = api(ctx.app, ada.accessToken);
    const before = await client.get('/stats/overview');
    expect(before.statusCode).toBe(200);

    const forecast = await client.get('/stats/forecast?days=7');
    expect(forecast.json()).toHaveLength(7);
    expect(forecast.json()[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const retention = await client.get('/stats/retention?days=7');
    expect(retention.json()).toHaveLength(7);
    const today = retention
      .json<{ reviews: number; remembered: number }[]>()
      .at(-1);
    expect(today!.reviews).toBeGreaterThanOrEqual(2);
    expect(today!.remembered).toBeGreaterThanOrEqual(1);

    const categories = await client.get('/stats/categories');
    expect(
      categories
        .json()
        .find((row: { category: string }) => row.category === '时态'),
    ).toMatchObject({
      total: expect.any(Number),
    });
  });
});
