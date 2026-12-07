import { describe, it, expect } from 'vitest';
import { compileExpression, evaluateExpression, ExprSyntaxError } from '../expr-engine';

describe('Safe Expression Engine (Zero-Eval AST)', () => {
  it('evaluates arithmetic, ternary, boolean ops, and whitelisted functions', () => {
    const c1 = compileExpression('clamp((total_pop * 0.1) + max(2, avg_tech), 0, 100)');
    expect(evaluateExpression(c1, { total_pop: 200, avg_tech: 15 })).toBe(35);
    expect([...c1.variables].sort()).toEqual(['avg_tech', 'total_pop']);

    const c2 = compileExpression('count_god > 0 ? faith / 2 : 0');
    expect(evaluateExpression(c2, { count_god: 1, faith: 80 })).toBe(40);
    expect(evaluateExpression(c2, { count_god: 0, faith: 80 })).toBe(0);

    const c3 = compileExpression('10 / 0');
    expect(evaluateExpression(c3, {})).toBe(0);
  });

  it('rejects unknown functions and dangerous JS injection syntax', () => {
    expect(() => compileExpression('eval("1+1")')).toThrow(ExprSyntaxError);
    expect(() => compileExpression('process.exit(1)')).toThrow(ExprSyntaxError);
    expect(() => compileExpression('alert(1)')).toThrow(ExprSyntaxError);
    expect(() => compileExpression('')).toThrow(ExprSyntaxError);
  });
});
