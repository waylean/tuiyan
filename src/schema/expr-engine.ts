/**
 * Safe recursive-descent mathematical & boolean expression compiler/evaluator.
 * Zero eval() / new Function() usage. Safe for AI-generated WorldPack formulas.
 */

export type ExprNode =
  | { type: 'number'; value: number }
  | { type: 'ident'; name: string }
  | { type: 'unary'; op: '-' | '+' | '!'; operand: ExprNode }
  | {
      type: 'binary';
      op: '+' | '-' | '*' | '/' | '%' | '^' | '<' | '<=' | '>' | '>=' | '==' | '!=' | '&&' | '||';
      left: ExprNode;
      right: ExprNode;
    }
  | { type: 'ternary'; test: ExprNode; consequent: ExprNode; alternate: ExprNode }
  | { type: 'call'; fn: string; args: ExprNode[] };

export interface CompiledExpr {
  source: string;
  ast: ExprNode;
  variables: Set<string>;
}

export class ExprSyntaxError extends Error {
  readonly pos: number;
  constructor(message: string, pos: number) {
    super(`${message} (at col ${pos + 1})`);
    this.name = 'ExprSyntaxError';
    this.pos = pos;
  }
}

type TokenType = 'number' | 'ident' | 'op' | 'lparen' | 'rparen' | 'comma' | 'qmark' | 'colon' | 'eof';

interface Token {
  type: TokenType;
  value: string;
  pos: number;
}

const ALLOWED_FUNCTIONS: Record<string, { minArgs: number; maxArgs: number; fn: (...args: number[]) => number }> = {
  min: { minArgs: 2, maxArgs: 8, fn: (...a) => Math.min(...a) },
  max: { minArgs: 2, maxArgs: 8, fn: (...a) => Math.max(...a) },
  clamp: { minArgs: 3, maxArgs: 3, fn: (v, lo, hi) => Math.min(Math.max(v, lo), hi) },
  abs: { minArgs: 1, maxArgs: 1, fn: (v) => Math.abs(v) },
  floor: { minArgs: 1, maxArgs: 1, fn: (v) => Math.floor(v) },
  ceil: { minArgs: 1, maxArgs: 1, fn: (v) => Math.ceil(v) },
  round: { minArgs: 1, maxArgs: 1, fn: (v) => Math.round(v) },
  sqrt: { minArgs: 1, maxArgs: 1, fn: (v) => (v <= 0 ? 0 : Math.sqrt(v)) },
  pow: { minArgs: 2, maxArgs: 2, fn: (a, b) => Math.pow(a, b) },
  if: { minArgs: 3, maxArgs: 3, fn: (cond, a, b) => (cond !== 0 ? a : b) },
};

const TWO_CHAR_OPS = new Set(['<=', '>=', '==', '!=', '&&', '||']);
const ONE_CHAR_OPS = new Set(['+', '-', '*', '/', '%', '^', '<', '>', '!']);

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < source.length) {
    const ch = source[i];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i++;
      continue;
    }

    if ((ch >= '0' && ch <= '9') || (ch === '.' && i + 1 < source.length && source[i + 1] >= '0' && source[i + 1] <= '9')) {
      const start = i;
      let hasDot = false;
      while (i < source.length) {
        const c = source[i];
        if (c >= '0' && c <= '9') {
          i++;
        } else if (c === '.' && !hasDot) {
          hasDot = true;
          i++;
        } else {
          break;
        }
      }
      tokens.push({ type: 'number', value: source.slice(start, i), pos: start });
      continue;
    }

    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_') {
      const start = i;
      while (i < source.length) {
        const c = source[i];
        if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c === '_') {
          i++;
        } else {
          break;
        }
      }
      tokens.push({ type: 'ident', value: source.slice(start, i), pos: start });
      continue;
    }

    const two = source.slice(i, i + 2);
    if (TWO_CHAR_OPS.has(two)) {
      tokens.push({ type: 'op', value: two, pos: i });
      i += 2;
      continue;
    }

    if (ONE_CHAR_OPS.has(ch)) {
      tokens.push({ type: 'op', value: ch, pos: i });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen', value: ch, pos: i++ });
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ch, pos: i++ });
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma', value: ch, pos: i++ });
      continue;
    }
    if (ch === '?') {
      tokens.push({ type: 'qmark', value: ch, pos: i++ });
      continue;
    }
    if (ch === ':') {
      tokens.push({ type: 'colon', value: ch, pos: i++ });
      continue;
    }

    throw new ExprSyntaxError(`Unexpected character "${ch}"`, i);
  }

  tokens.push({ type: 'eof', value: '', pos: source.length });
  return tokens;
}

class Parser {
  private readonly tokens: Token[];
  private idx = 0;
  readonly variables = new Set<string>();

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token {
    return this.tokens[this.idx];
  }

  private consume(): Token {
    return this.tokens[this.idx++];
  }

  parse(): ExprNode {
    const node = this.parseTernary();
    if (this.peek().type !== 'eof') {
      throw new ExprSyntaxError(`Unexpected token "${this.peek().value}"`, this.peek().pos);
    }
    return node;
  }

  private parseTernary(): ExprNode {
    const test = this.parseOr();
    if (this.peek().type === 'qmark') {
      this.consume();
      const consequent = this.parseTernary();
      if (this.peek().type !== 'colon') {
        throw new ExprSyntaxError('Expected ":" in ternary expression', this.peek().pos);
      }
      this.consume();
      const alternate = this.parseTernary();
      return { type: 'ternary', test, consequent, alternate };
    }
    return test;
  }

  private parseOr(): ExprNode {
    let left = this.parseAnd();
    while (this.peek().type === 'op' && this.peek().value === '||') {
      this.consume();
      const right = this.parseAnd();
      left = { type: 'binary', op: '||', left, right };
    }
    return left;
  }

  private parseAnd(): ExprNode {
    let left = this.parseEquality();
    while (this.peek().type === 'op' && this.peek().value === '&&') {
      this.consume();
      const right = this.parseEquality();
      left = { type: 'binary', op: '&&', left, right };
    }
    return left;
  }

  private parseEquality(): ExprNode {
    let left = this.parseComparison();
    while (this.peek().type === 'op' && (this.peek().value === '==' || this.peek().value === '!=')) {
      const op = this.consume().value as '==' | '!=';
      const right = this.parseComparison();
      left = { type: 'binary', op, left, right };
    }
    return left;
  }

  private parseComparison(): ExprNode {
    let left = this.parseAdditive();
    while (
      this.peek().type === 'op' &&
      (this.peek().value === '<' || this.peek().value === '<=' || this.peek().value === '>' || this.peek().value === '>=')
    ) {
      const op = this.consume().value as '<' | '<=' | '>' | '>=';
      const right = this.parseAdditive();
      left = { type: 'binary', op, left, right };
    }
    return left;
  }

  private parseAdditive(): ExprNode {
    let left = this.parseMultiplicative();
    while (this.peek().type === 'op' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume().value as '+' | '-';
      const right = this.parseMultiplicative();
      left = { type: 'binary', op, left, right };
    }
    return left;
  }

  private parseMultiplicative(): ExprNode {
    let left = this.parsePower();
    while (
      this.peek().type === 'op' &&
      (this.peek().value === '*' || this.peek().value === '/' || this.peek().value === '%')
    ) {
      const op = this.consume().value as '*' | '/' | '%';
      const right = this.parsePower();
      left = { type: 'binary', op, left, right };
    }
    return left;
  }

  private parsePower(): ExprNode {
    const left = this.parseUnary();
    if (this.peek().type === 'op' && this.peek().value === '^') {
      this.consume();
      const right = this.parsePower();
      return { type: 'binary', op: '^', left, right };
    }
    return left;
  }

  private parseUnary(): ExprNode {
    if (this.peek().type === 'op' && (this.peek().value === '-' || this.peek().value === '+' || this.peek().value === '!')) {
      const op = this.consume().value as '-' | '+' | '!';
      const operand = this.parseUnary();
      return { type: 'unary', op, operand };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): ExprNode {
    const tok = this.peek();

    if (tok.type === 'number') {
      this.consume();
      return { type: 'number', value: Number(tok.value) };
    }

    if (tok.type === 'ident') {
      this.consume();
      if (tok.value === 'true') return { type: 'number', value: 1 };
      if (tok.value === 'false') return { type: 'number', value: 0 };

      if (this.peek().type === 'lparen') {
        const spec = ALLOWED_FUNCTIONS[tok.value];
        if (!spec) {
          throw new ExprSyntaxError(`Unknown function "${tok.value}"`, tok.pos);
        }
        this.consume(); // '('
        const args: ExprNode[] = [];
        if (this.peek().type !== 'rparen') {
          args.push(this.parseTernary());
          while (this.peek().type === 'comma') {
            this.consume();
            args.push(this.parseTernary());
          }
        }
        if (this.peek().type !== 'rparen') {
          throw new ExprSyntaxError('Expected ")" after function arguments', this.peek().pos);
        }
        this.consume(); // ')'
        if (args.length < spec.minArgs || args.length > spec.maxArgs) {
          throw new ExprSyntaxError(
            `Function "${tok.value}" expects ${spec.minArgs}-${spec.maxArgs} args, got ${args.length}`,
            tok.pos
          );
        }
        return { type: 'call', fn: tok.value, args };
      }

      this.variables.add(tok.value);
      return { type: 'ident', name: tok.value };
    }

    if (tok.type === 'lparen') {
      this.consume();
      const expr = this.parseTernary();
      if (this.peek().type !== 'rparen') {
        throw new ExprSyntaxError('Expected ")"', this.peek().pos);
      }
      this.consume();
      return expr;
    }

    throw new ExprSyntaxError(`Unexpected token "${tok.value || 'EOF'}"`, tok.pos);
  }
}

export function compileExpression(source: string): CompiledExpr {
  const trimmed = source.trim();
  if (!trimmed) {
    throw new ExprSyntaxError('Empty expression', 0);
  }
  const tokens = tokenize(trimmed);
  const parser = new Parser(tokens);
  const ast = parser.parse();
  return { source: trimmed, ast, variables: parser.variables };
}

function evalNode(node: ExprNode, env: Record<string, number>): number {
  switch (node.type) {
    case 'number':
      return node.value;
    case 'ident':
      return env[node.name] ?? 0;
    case 'unary': {
      const v = evalNode(node.operand, env);
      if (node.op === '-') return -v;
      if (node.op === '+') return +v;
      return v === 0 ? 1 : 0;
    }
    case 'ternary': {
      return evalNode(node.test, env) !== 0
        ? evalNode(node.consequent, env)
        : evalNode(node.alternate, env);
    }
    case 'call': {
      const spec = ALLOWED_FUNCTIONS[node.fn];
      const args = node.args.map((a) => evalNode(a, env));
      return spec.fn(...args);
    }
    case 'binary': {
      if (node.op === '&&') {
        return evalNode(node.left, env) !== 0 && evalNode(node.right, env) !== 0 ? 1 : 0;
      }
      if (node.op === '||') {
        return evalNode(node.left, env) !== 0 || evalNode(node.right, env) !== 0 ? 1 : 0;
      }
      const l = evalNode(node.left, env);
      const r = evalNode(node.right, env);
      switch (node.op) {
        case '+':
          return l + r;
        case '-':
          return l - r;
        case '*':
          return l * r;
        case '/':
          return Math.abs(r) < 1e-9 ? 0 : l / r;
        case '%':
          return Math.abs(r) < 1e-9 ? 0 : l % r;
        case '^':
          return Math.pow(l, r);
        case '<':
          return l < r ? 1 : 0;
        case '<=':
          return l <= r ? 1 : 0;
        case '>':
          return l > r ? 1 : 0;
        case '>=':
          return l >= r ? 1 : 0;
        case '==':
          return Math.abs(l - r) < 1e-6 ? 1 : 0;
        case '!=':
          return Math.abs(l - r) >= 1e-6 ? 1 : 0;
      }
    }
  }
}

export function evaluateExpression(compiled: CompiledExpr, env: Record<string, number>): number {
  const result = evalNode(compiled.ast, env);
  return Number.isFinite(result) ? result : 0;
}
