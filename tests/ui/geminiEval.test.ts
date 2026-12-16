import {describe, expect, it} from 'vitest';
import {
  compileEvalForPreset,
  EVAL_SPEC_GROUNDING_HEADER,
  extractMetadata,
  parseAuteurScript,
  type EvalQuestionSpec,
} from '../../src/core/index.ts';
import type {
  DecisionAnswerLike,
  DecisionsClientLike,
} from '../../src/services/geminiDecisions.ts';
import {runCinemaEval} from '../../src/services/geminiEval.ts';

const SAMPLE_SCRIPT = `
[INTENT]
Short confrontation on a bridge with @char1 as Ada.

[AESTHETIC]
Location: Steel bridge at dawn -> LOC01

[EXECUTION]
[CAM 01] WS along LOC01 -> [ACT] @char1 steps onto the span -> Ada says {We need to leave.} -> <distant foghorn>
[CAM 02] MCU on @char1 -> [ACT] @char1 turns toward shore
`.trim();

function buildCompiled(customPrompt = false) {
  const doc = parseAuteurScript(SAMPLE_SCRIPT);
  const meta = extractMetadata(doc);
  return compileEvalForPreset('cinema_v1', doc, meta, {
    customQuestions: customPrompt
      ? [
          {
            id: 'rail',
            label: 'Bridge railing visible',
            type: 'noul',
            instructions: 'Is the steel bridge railing visible throughout?',
            enabled: true,
          },
        ]
      : [],
  });
}

describe('geminiEval runner service', () => {
  it('uploads video once, evaluates noul/choice/score questions, and returns report + cost telemetry', async () => {
    const compiled = buildCompiled(true);
    let uploadCalls = 0;
    const stages: string[] = [];
    let capturedSpecText = '';

    const fakeClient: DecisionsClientLike<EvalQuestionSpec> = {
      decisions: {
        async create(params) {
          const textPart = Array.isArray(params.input)
            ? (params.input.find(
                (part): part is Record<string, unknown> =>
                  typeof part === 'object' && part !== null && part.type === 'text'
              ) as {text?: string} | undefined)
            : undefined;
          capturedSpecText = textPart?.text ?? '';
          const answers: Record<string, DecisionAnswerLike> = {};
          for (const [k, q] of Object.entries(params.questions)) {
            if (q.type === 'score') {
              answers[k] = {type: 'score', score: 2.6, confidence: 0.9};
            } else if (q.type === 'choice') {
              answers[k] = {type: 'choice', choice: 'no_major_failure', confidence: 0.92};
            } else {
              answers[k] = {type: 'noul', noul: 0.88, confidence: 0.88};
            }
          }
          return {
            answers,
            usage: {total_input_tokens: 15_000, total_output_tokens: 0, total_tokens: 15_000},
          };
        },
      },
    };

    const file = new File([new Uint8Array([1, 2, 3])], 'bridge.mp4', {type: 'video/mp4'});
    const out = await runCinemaEval({
      apiKey: 'AIza-test-123',
      compiled,
      video: {file, resolution: 'medium'},
      onStageChange: (s) => stages.push(s),
      uploadVideo: async () => {
        uploadCalls += 1;
        return {
          name: 'files/bridge123',
          displayName: 'bridge.mp4',
          uri: 'https://generativelanguage.googleapis.com/v1beta/files/bridge123',
          mimeType: 'video/mp4',
          sizeBytes: 3,
          state: 'ACTIVE',
          expirationTime: new Date(Date.now() + 3600_000).toISOString(),
        };
      },
      createClient: () => fakeClient,
      now: () => 1_700_000_000_000,
    });

    expect(uploadCalls).toBe(1);
    expect(stages).toEqual(['uploading', 'evaluating']);
    expect(capturedSpecText).toContain(EVAL_SPEC_GROUNDING_HEADER);
    expect(out.trace.usedCachedFileUri).toBe(false);
    expect(out.report.sceneMatch?.band).toBe('pass');
    expect(out.report.scorecards.length).toBeGreaterThanOrEqual(4);
    expect(out.report.primaryFailureMode?.choice).toBe('no_major_failure');
    expect(out.report.customResults).toHaveLength(1);
    expect(out.estimatedCostUsd).toBeCloseTo(0.0015, 6);
    expect(out.costText).toBe('~$0.0015');
  });

  it('reuses valid cached fileUri for matching API key fingerprint without re-uploading', async () => {
    const compiled = buildCompiled();
    let uploadCalls = 0;

    const fakeClient: DecisionsClientLike<EvalQuestionSpec> = {
      decisions: {
        async create(params) {
          const answers: Record<string, DecisionAnswerLike> = {};
          for (const [k, q] of Object.entries(params.questions)) {
            if (q.type === 'score') answers[k] = {type: 'score', score: 2, confidence: 0.8};
            else if (q.type === 'choice') answers[k] = {type: 'choice', choice: 'no_major_failure', confidence: 0.8};
            else answers[k] = {type: 'noul', noul: 0.8, confidence: 0.8};
          }
          return {answers, usage: {total_input_tokens: 10_000}};
        },
      },
    };

    const nowMs = 1_700_000_000_000;
    const out = await runCinemaEval({
      apiKey: 'AIza-test-123',
      apiKeyFingerprint: 'fp-a',
      compiled,
      video: {
        resolution: 'low',
        cached: {
          uri: 'https://generativelanguage.googleapis.com/v1beta/files/cached1',
          name: 'files/cached1',
          mimeType: 'video/mp4',
          expiresAtMs: nowMs + 10_000_000,
          apiKeyFingerprint: 'fp-a',
        },
      },
      uploadVideo: async () => {
        uploadCalls += 1;
        throw new Error('Should not upload when cache is valid');
      },
      createClient: () => fakeClient,
      now: () => nowMs,
    });

    expect(uploadCalls).toBe(0);
    expect(out.trace.usedCachedFileUri).toBe(true);
    expect(out.videoCache.uri).toContain('cached1');
  });

  it('auto-reuploads once when cached fileUri returns 404 and local file is present', async () => {
    const compiled = buildCompiled();
    let uploadCalls = 0;
    let createCalls = 0;

    const fakeClient: DecisionsClientLike<EvalQuestionSpec> = {
      decisions: {
        async create(params) {
          createCalls += 1;
          if (createCalls === 1) {
            throw {status: 404, message: 'File URI not found or expired'};
          }
          const answers: Record<string, DecisionAnswerLike> = {};
          for (const [k, q] of Object.entries(params.questions)) {
            if (q.type === 'score') answers[k] = {type: 'score', score: 2.2, confidence: 0.8};
            else if (q.type === 'choice') answers[k] = {type: 'choice', choice: 'no_major_failure', confidence: 0.8};
            else answers[k] = {type: 'noul', noul: 0.75, confidence: 0.8};
          }
          return {answers};
        },
      },
    };

    const nowMs = 1_700_000_000_000;
    const file = new File([new Uint8Array([9, 8])], 'retry.mp4', {type: 'video/mp4'});
    const out = await runCinemaEval({
      apiKey: 'AIza-test-123',
      apiKeyFingerprint: 'fp-a',
      compiled,
      video: {
        file,
        resolution: 'medium',
        cached: {
          uri: 'https://generativelanguage.googleapis.com/v1beta/files/stale1',
          name: 'files/stale1',
          mimeType: 'video/mp4',
          expiresAtMs: nowMs + 10_000_000,
          apiKeyFingerprint: 'fp-a',
        },
      },
      uploadVideo: async () => {
        uploadCalls += 1;
        return {
          name: 'files/fresh2',
          displayName: 'retry.mp4',
          uri: 'https://generativelanguage.googleapis.com/v1beta/files/fresh2',
          mimeType: 'video/mp4',
          sizeBytes: 2,
          state: 'ACTIVE',
          expirationTime: new Date(nowMs + 7_200_000).toISOString(),
        };
      },
      createClient: () => fakeClient,
      now: () => nowMs,
    });

    expect(createCalls).toBe(2);
    expect(uploadCalls).toBe(1);
    expect(out.trace.usedCachedFileUri).toBe(false);
    expect(out.videoCache.uri).toContain('fresh2');
  });

  it('rejects cleanly when aborted before evaluation', async () => {
    const compiled = buildCompiled();
    const controller = new AbortController();
    controller.abort();
    const file = new File([new Uint8Array([1])], 'clip.mp4', {type: 'video/mp4'});

    await expect(
      runCinemaEval({
        apiKey: 'AIza-test',
        compiled,
        video: {file, resolution: 'medium'},
        signal: controller.signal,
      })
    ).rejects.toMatchObject({code: 'aborted'});
  });

  it('includes text-only Eval Brief context without changing 2-block input shape', async () => {
    const compiled = buildCompiled();
    let capturedInput: unknown;

    const fakeClient: DecisionsClientLike<EvalQuestionSpec> = {
      decisions: {
        async create(params) {
          capturedInput = params.input;
          const answers: Record<string, DecisionAnswerLike> = {};
          for (const [k, q] of Object.entries(params.questions)) {
            if (q.type === 'score') answers[k] = {type: 'score', score: 2.5, confidence: 0.9};
            else if (q.type === 'choice') {
              answers[k] = {type: 'choice', choice: 'no_major_failure', confidence: 0.9};
            } else {
              answers[k] = {type: 'noul', noul: 0.85, confidence: 0.9};
            }
          }
          return {answers};
        },
      },
    };

    const nowMs = 1_700_000_000_000;
    const out = await runCinemaEval({
      apiKey: 'AIza-test-brief',
      apiKeyFingerprint: 'fp-a',
      compiled,
      briefContext: '### Cast & References\n- Maya is wearing the weathered brown coat.',
      video: {
        resolution: 'medium',
        cached: {
          uri: 'https://generativelanguage.googleapis.com/v1beta/files/cached-text',
          name: 'files/cached-text',
          mimeType: 'video/mp4',
          expiresAtMs: nowMs + 10_000_000,
          apiKeyFingerprint: 'fp-a',
        },
      },
      createClient: () => fakeClient,
      now: () => nowMs,
    });

    const inputArr = capturedInput as Array<Record<string, unknown>>;
    expect(inputArr).toHaveLength(2);
    expect(inputArr[0]).toMatchObject({type: 'video'});
    expect(String(inputArr[1]?.text)).toContain('EVALUATION BRIEF & REFERENCE CONTEXT');
    expect(String(inputArr[1]?.text)).toContain('weathered brown coat');
    expect(out.trace.hasBriefContext).toBe(true);
    expect(out.trace.briefMediaCount).toBeUndefined();
  });

  it('fences candidate video vs reference media and skips expired, key-mismatched, or YouTube refs', async () => {
    const compiled = buildCompiled();
    let capturedInput: unknown;

    const fakeClient: DecisionsClientLike<EvalQuestionSpec> = {
      decisions: {
        async create(params) {
          capturedInput = params.input;
          const answers: Record<string, DecisionAnswerLike> = {};
          for (const [k, q] of Object.entries(params.questions)) {
            if (q.type === 'score') answers[k] = {type: 'score', score: 2.6, confidence: 0.9};
            else if (q.type === 'choice') {
              answers[k] = {type: 'choice', choice: 'no_major_failure', confidence: 0.9};
            } else {
              answers[k] = {type: 'noul', noul: 0.9, confidence: 0.9};
            }
          }
          return {answers};
        },
      },
    };

    const nowMs = 1_700_000_000_000;
    const out = await runCinemaEval({
      apiKey: 'AIza-test-media',
      apiKeyFingerprint: 'fp-a',
      compiled,
      briefContext: '### Cast\n- @image1 as Mark',
      briefMediaResolution: 'high',
      briefAttachments: [
        {
          handle: '@image1',
          label: 'Mark',
          kind: 'image',
          source: 'inline',
          mimeType: 'image/jpeg',
          inlineBase64: 'YWJj',
          fingerprint: 'f1',
        },
        {
          handle: '@image2',
          label: 'Pier Night',
          kind: 'image',
          source: 'files_api',
          mimeType: 'image/png',
          uri: 'https://generativelanguage.googleapis.com/v1beta/files/pier1',
          expirationTime: new Date(nowMs + 3_600_000).toISOString(),
          uploadedByKeyFingerprint: 'fp-a',
          fingerprint: 'f2',
        },
        {
          handle: '@video1',
          label: 'Expired Clip',
          kind: 'video',
          source: 'files_api',
          mimeType: 'video/mp4',
          uri: 'https://generativelanguage.googleapis.com/v1beta/files/old1',
          expirationTime: new Date(nowMs - 10_000).toISOString(),
          uploadedByKeyFingerprint: 'fp-a',
          fingerprint: 'f3',
        },
        {
          handle: '@image3',
          label: 'Other Key Frame',
          kind: 'image',
          source: 'files_api',
          mimeType: 'image/png',
          uri: 'https://generativelanguage.googleapis.com/v1beta/files/other1',
          expirationTime: new Date(nowMs + 3_600_000).toISOString(),
          uploadedByKeyFingerprint: 'fp-other',
          fingerprint: 'f4',
        },
        {
          handle: '@video2',
          label: 'YT Clip',
          kind: 'video',
          source: 'youtube',
          mimeType: 'video/youtube',
          uri: 'https://www.youtube.com/watch?v=123',
          fingerprint: 'f5',
        },
      ],
      video: {
        resolution: 'medium',
        cached: {
          uri: 'https://generativelanguage.googleapis.com/v1beta/files/candidate-clip',
          name: 'files/candidate-clip',
          mimeType: 'video/mp4',
          expiresAtMs: nowMs + 10_000_000,
          apiKeyFingerprint: 'fp-a',
        },
      },
      createClient: () => fakeClient,
      now: () => nowMs,
    });

    const inputArr = capturedInput as Array<Record<string, unknown>>;
    expect(String(inputArr[0]?.text)).toContain('CANDIDATE GENERATED VIDEO TO EVALUATE');
    expect(inputArr[1]).toMatchObject({
      type: 'video',
      uri: 'https://generativelanguage.googleapis.com/v1beta/files/candidate-clip',
    });
    expect(String(inputArr[2]?.text)).toContain('EVALUATION BRIEF & REFERENCE CONTEXT');
    expect(String(inputArr[3]?.text)).toContain('REFERENCE MEDIA ATTACHMENTS');
    expect(inputArr.some((b) => b.type === 'image' && b.data === 'YWJj' && b.resolution === 'high')).toBe(true);
    expect(
      inputArr.some(
        (b) =>
          b.type === 'image' &&
          b.uri === 'https://generativelanguage.googleapis.com/v1beta/files/pier1'
      )
    ).toBe(true);
    expect(out.trace.hasBriefContext).toBe(true);
    expect(out.trace.briefMediaCount).toBe(2);
    expect(out.trace.skippedBriefAttachments).toEqual([
      {handle: '@video1', label: 'Expired Clip', reason: 'expired'},
      {handle: '@image3', label: 'Other Key Frame', reason: 'different_key'},
      {handle: '@video2', label: 'YT Clip', reason: 'youtube'},
    ]);
    expect(out.skippedBriefAttachments).toHaveLength(3);
  });
});
