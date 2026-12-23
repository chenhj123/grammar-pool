import { describe, expect, it } from 'vitest';
import { PROMPT_VERSION, withAnswerShape } from './ai.prompts.js';
import {
  answerCheckSchema,
  exerciseSuggestionSchema,
  grammarSuggestionSchema,
} from './ai.schemas.js';

describe('withAnswerShape', () => {
  it('names every key the answer has to use', () => {
    const instructions = withAnswerShape(
      'Instructions.',
      grammarSuggestionSchema,
    );

    // The model has no other way to learn the shape: the provider ignores
    // `response_format`, so the prompt is the only place it can see.
    expect(instructions).toContain('"pitfalls"');
    expect(instructions).toContain('"wrong"');
    expect(instructions).toContain('"correct"');
    expect(instructions).toContain('"examples"');
    expect(instructions).toContain('"sentence"');
    expect(instructions).toContain('"translation"');
    expect(instructions).toContain('"usageNotes"');
    expect(instructions).toContain('"difficulty"');
  });

  it('renders the shape of every answer the model gives', () => {
    for (const schema of [
      grammarSuggestionSchema,
      exerciseSuggestionSchema,
      answerCheckSchema,
    ]) {
      const instructions = withAnswerShape('Instructions.', schema);

      expect(instructions).toContain('JSON schema:');
      expect(instructions).toContain('"type":"object"');
      expect(instructions).not.toContain('"$schema"');
    }
  });

  it('keeps the instructions of the task', () => {
    expect(withAnswerShape('Instructions.', grammarSuggestionSchema)).toContain(
      'Instructions.',
    );
  });
});

describe('PROMPT_VERSION', () => {
  it('is a date and a number, so a change can be traced', () => {
    expect(PROMPT_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}\.\d+$/);
  });
});
