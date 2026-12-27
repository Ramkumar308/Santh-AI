/**
 * SanthAI Lightweight Test Harness (zero external dependencies)
 *
 * Features:
 * - Isolated per-suite execution with try/catch error capture
 * - Sub-millisecond timing via `performance.now()`
 * - CLI flags: `--suite=<name>`, `--filter=<text>`, `--compact`, `--json`
 * - Crisp expected-vs-actual diagnostics on failure
 * - Seeded deterministic PRNG (`createRng`) for reproducible invariant fuzzing
 */

export interface TestCaseResult {
  suite: string;
  name: string;
  passed: boolean;
  durationMs: number;
  details?: string;
}

export interface SuiteSummary {
  name: string;
  passed: number;
  failed: number;
  durationMs: number;
  notes: string[];
  tests: TestCaseResult[];
}

export interface HarnessOptions {
  suiteFilter?: string;
  nameFilter?: string;
  compact: boolean;
  json: boolean;
}

export function parseHarnessArgs(argv: string[] = process.argv.slice(2)): HarnessOptions {
  let suiteFilter: string | undefined;
  let nameFilter: string | undefined;
  let compact = false;
  let json = false;

  for (const arg of argv) {
    if (arg.startsWith('--suite=')) {
      suiteFilter = arg.slice('--suite='.length).trim().toLowerCase();
    } else if (arg.startsWith('--filter=')) {
      nameFilter = arg.slice('--filter='.length).trim().toLowerCase();
    } else if (arg === '--compact') {
      compact = true;
    } else if (arg === '--json') {
      json = true;
    }
  }

  return { suiteFilter, nameFilter, compact, json };
}

/**
 * Deterministic seeded PRNG (Mulberry32) so property-based fuzz tests
 * never flake across machines or CI runs.
 */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomInt(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export interface SuiteContext {
  assert(condition: boolean, name: string, details?: string): void;
  eq<T>(actual: T, expected: T, name: string): void;
  inRange(value: number, min: number, max: number, name: string): void;
  note(line: string): void;
}

export class TestRunner {
  private readonly options: HarnessOptions;
  private readonly suites: SuiteSummary[] = [];

  constructor(options: HarnessOptions = parseHarnessArgs()) {
    this.options = options;
  }

  public async suite(
    suiteName: string,
    fn: (ctx: SuiteContext) => void | Promise<void>
  ): Promise<void> {
    if (
      this.options.suiteFilter &&
      !suiteName.toLowerCase().includes(this.options.suiteFilter)
    ) {
      return;
    }

    const summary: SuiteSummary = {
      name: suiteName,
      passed: 0,
      failed: 0,
      durationMs: 0,
      notes: [],
      tests: []
    };

    const suiteStart = performance.now();

    const record = (condition: boolean, name: string, details?: string) => {
      if (
        this.options.nameFilter &&
        !name.toLowerCase().includes(this.options.nameFilter)
      ) {
        return;
      }

      const testResult: TestCaseResult = {
        suite: suiteName,
        name,
        passed: condition,
        durationMs: 0,
        details: condition ? undefined : details
      };

      summary.tests.push(testResult);
      if (condition) summary.passed += 1;
      else summary.failed += 1;
    };

    const ctx: SuiteContext = {
      assert: (condition, name, details) => record(condition, name, details),
      eq: (actual, expected, name) => {
        const match = Object.is(actual, expected);
        record(
          match,
          name,
          match ? undefined : `Expected ${String(expected)}, received ${String(actual)}`
        );
      },
      inRange: (value, min, max, name) => {
        const match = typeof value === 'number' && !Number.isNaN(value) && value >= min && value <= max;
        record(
          match,
          name,
          match ? undefined : `Expected ${value} to be in [${min}, ${max}]`
        );
      },
      note: (line) => {
        summary.notes.push(line);
      }
    };

    try {
      await fn(ctx);
    } catch (err: any) {
      record(
        false,
        `Unhandled exception inside "${suiteName}"`,
        err?.stack || err?.message || String(err)
      );
    }

    summary.durationMs = Math.round((performance.now() - suiteStart) * 100) / 100;
    this.suites.push(summary);
  }

  public reportAndGetExitCode(): number {
    const totalPassed = this.suites.reduce((acc, s) => acc + s.passed, 0);
    const totalFailed = this.suites.reduce((acc, s) => acc + s.failed, 0);
    const totalTests = totalPassed + totalFailed;
    const totalMs = Math.round(this.suites.reduce((acc, s) => acc + s.durationMs, 0) * 100) / 100;
    const successRate = totalTests === 0 ? 100 : Math.round((totalPassed / totalTests) * 100);

    if (this.options.json) {
      console.log(
        JSON.stringify(
          {
            runner: 'SanthAI Mandi Lab',
            total: totalTests,
            passed: totalPassed,
            failed: totalFailed,
            successRate,
            durationMs: totalMs,
            suites: this.suites
          },
          null,
          2
        )
      );
      return totalFailed > 0 ? 1 : 0;
    }

    console.log('======================================================================');
    console.log('  SanthAI Mandi Lab — Fast Deterministic & Scenario Test Runner       ');
    console.log('======================================================================');

    for (const suite of this.suites) {
      const icon = suite.failed === 0 ? '✅' : '❌';
      console.log(
        `\n${icon} [${suite.name}] — ${suite.passed}/${suite.passed + suite.failed} passed (${suite.durationMs.toFixed(1)} ms)`
      );

      for (const note of suite.notes) {
        console.log(`   ℹ️  ${note}`);
      }

      for (const test of suite.tests) {
        if (this.options.compact && test.passed) continue;
        if (test.passed) {
          console.log(`  ✅ PASS: ${test.name}`);
        } else {
          console.log(`  ❌ FAIL: ${test.name}${test.details ? ` (${test.details})` : ''}`);
        }
      }
    }

    console.log('\n======================================================================');
    console.log(
      `  SUITES: ${this.suites.length} | TOTAL TESTS: ${totalTests} | PASSED: ${totalPassed} | FAILED: ${totalFailed}`
    );
    console.log(`  SUCCESS RATE: ${successRate}% | TOTAL TIME: ${totalMs.toFixed(1)} ms`);
    console.log('======================================================================');

    return totalFailed > 0 ? 1 : 0;
  }
}
