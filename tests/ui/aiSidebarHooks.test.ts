import fs from 'node:fs';
import path from 'node:path';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {parseAst, transformWithOxc} from 'vite';
import {describe, expect, it} from 'vitest';
import {AiAssistantSidebar} from '../../src/components/AiAssistantSidebar.tsx';
import {SAMPLE_SCRIPT} from './aiTestFixtures.ts';

const REACT_HOOK_NAME_RE = /^use[A-Z]/;

interface EstreeNode {
  type: string;
  [key: string]: unknown;
}

function isEstreeNode(value: unknown): value is EstreeNode {
  return Boolean(value && typeof value === 'object' && 'type' in value);
}

function visitEstreeChildren(node: EstreeNode, fn: (child: EstreeNode) => void): void {
  for (const [key, value] of Object.entries(node)) {
    if (key === 'type' || key === 'start' || key === 'end' || key === 'loc') continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        if (isEstreeNode(item)) fn(item);
      }
    } else if (isEstreeNode(value)) {
      fn(value);
    }
  }
}

function findExportedFunctionBody(program: EstreeNode, fnName: string): EstreeNode | null {
  const body = Array.isArray(program.body) ? program.body : [];
  for (const rawStmt of body) {
    if (!isEstreeNode(rawStmt)) continue;
    const decl =
      rawStmt.type === 'ExportNamedDeclaration' && isEstreeNode(rawStmt.declaration)
        ? rawStmt.declaration
        : rawStmt;
    if (
      decl.type === 'FunctionDeclaration' &&
      isEstreeNode(decl.id) &&
      decl.id.name === fnName &&
      isEstreeNode(decl.body)
    ) {
      return decl.body;
    }
  }
  return null;
}

function statementContainsTopLevelReturn(node: EstreeNode): boolean {
  if (node.type === 'ReturnStatement') return true;
  if (
    node.type === 'ArrowFunctionExpression' ||
    node.type === 'FunctionExpression' ||
    node.type === 'FunctionDeclaration'
  ) {
    return false;
  }
  let found = false;
  visitEstreeChildren(node, (child) => {
    if (!found && statementContainsTopLevelReturn(child)) {
      found = true;
    }
  });
  return found;
}

function collectHookViolations(fnBody: EstreeNode): string[] {
  const violations: string[] = [];
  const statements = Array.isArray(fnBody.body) ? fnBody.body : [];
  let sawEarlyReturn = false;

  const inspectNode = (
    node: EstreeNode,
    ctx: {inNestedFn: boolean; inBranch: boolean; afterReturn: boolean}
  ) => {
    if (
      node.type === 'CallExpression' &&
      isEstreeNode(node.callee) &&
      node.callee.type === 'Identifier' &&
      typeof node.callee.name === 'string' &&
      REACT_HOOK_NAME_RE.test(node.callee.name)
    ) {
      if (ctx.inNestedFn) {
        violations.push(`${node.callee.name}() called inside nested function/callback`);
      } else if (ctx.inBranch) {
        violations.push(`${node.callee.name}() called inside conditional/loop/logical branch`);
      } else if (ctx.afterReturn) {
        violations.push(`${node.callee.name}() called after early return`);
      }
    }

    const nextNestedFn =
      ctx.inNestedFn ||
      node.type === 'ArrowFunctionExpression' ||
      node.type === 'FunctionExpression' ||
      node.type === 'FunctionDeclaration';

    const nextBranch =
      ctx.inBranch ||
      node.type === 'IfStatement' ||
      node.type === 'ConditionalExpression' ||
      node.type === 'LogicalExpression' ||
      node.type === 'ForStatement' ||
      node.type === 'ForOfStatement' ||
      node.type === 'ForInStatement' ||
      node.type === 'WhileStatement' ||
      node.type === 'DoWhileStatement' ||
      node.type === 'SwitchStatement';

    visitEstreeChildren(node, (child) => {
      inspectNode(child, {
        inNestedFn: nextNestedFn,
        inBranch: nextBranch,
        afterReturn: ctx.afterReturn,
      });
    });
  };

  for (const rawStmt of statements) {
    if (!isEstreeNode(rawStmt)) continue;
    inspectNode(rawStmt, {
      inNestedFn: false,
      inBranch: false,
      afterReturn: sawEarlyReturn,
    });
    if (statementContainsTopLevelReturn(rawStmt)) {
      sawEarlyReturn = true;
    }
  }

  return violations;
}

describe('AiAssistantSidebar React Rules-of-Hooks & SSR regression', () => {
  it('calls every React hook unconditionally at top level before any early return', async () => {
    const filePath = path.resolve(import.meta.dirname, '../../src/components/AiAssistantSidebar.tsx');
    const sourceText = fs.readFileSync(filePath, 'utf8');
    const transformed = await transformWithOxc(sourceText, 'AiAssistantSidebar.tsx');
    const ast = parseAst(transformed.code) as unknown as EstreeNode;

    const fnBody = findExportedFunctionBody(ast, 'AiAssistantSidebar');
    expect(fnBody).not.toBeNull();
    expect(collectHookViolations(fnBody!)).toEqual([]);
  });

  it('renders cleanly in SSR both closed and open without throwing', () => {
    const noop = () => {};
    const noopBool = () => true;

    const closedHtml = renderToStaticMarkup(
      createElement(AiAssistantSidebar, {
        isOpen: false,
        scriptSessionKey: 'custom:test-1',
        rawText: SAMPLE_SCRIPT,
        sceneTitle: 'Test Scene',
        readOnly: false,
        customScripts: [],
        examples: [],
        onOpenHistoryModal: noop,
        onSwitchToScript: noop,
        onClose: noop,
        onApplyPatchSuggestion: noopBool,
        onApplyDraftSuggestion: noopBool,
        onApplyTitleSuggestion: noopBool,
        onJumpToTarget: noop,
      })
    );
    expect(closedHtml).toBe('');

    const openHtml = renderToStaticMarkup(
      createElement(AiAssistantSidebar, {
        isOpen: true,
        scriptSessionKey: 'custom:test-1',
        rawText: SAMPLE_SCRIPT,
        sceneTitle: 'Test Scene',
        readOnly: false,
        customScripts: [],
        examples: [],
        onOpenHistoryModal: noop,
        onSwitchToScript: noop,
        onClose: noop,
        onApplyPatchSuggestion: noopBool,
        onApplyDraftSuggestion: noopBool,
        onApplyTitleSuggestion: noopBool,
        onJumpToTarget: noop,
      })
    );
    expect(openHtml).toContain('data-ai-sidebar="true"');
  });
});
