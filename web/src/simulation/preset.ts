import type { BackgroundImage } from '../media/background.ts';

type FieldBase = { label: string; group: string; mode: 'reset' | 'live'; hint?: string; advanced?: boolean; visible?: (params: Parameters) => boolean };
type NumberField = FieldBase & { kind: 'number'; min: number; max: number; step: number; initial: number; unit?: string; vary?: readonly [number, number]; maxFor?: (params: Parameters) => number };
type ChoiceField = FieldBase & { kind: 'choice'; initial: string; options: Readonly<Record<string, string>>; segments?: boolean; vary?: false };
type ColorField = FieldBase & { kind: 'color'; initial: string };
export type Field = NumberField | ChoiceField | ColorField;
export type Schema = Readonly<Record<string, Field>>;
type Value<F extends Field> = F extends NumberField ? number : string;
export type Parameters<S extends Schema = Schema> = { -readonly [K in keyof S]: Value<S[K]> };

export type SimEvent = { kind: 'ring-pass'; cleared: number; total: number };

export type Run = {
  readonly tick: number;
  readonly finished: boolean;
  readonly resultLabel?: string | undefined;
  readonly status: readonly [number, number];
  step(): void;
  draw(ctx: CanvasRenderingContext2D, visual: Parameters, frameTick?: number, background?: BackgroundImage | null): void;
  drainEvents?(): readonly SimEvent[];
};

export type Preset = {
  id: string;
  version: number;
  name: string;
  description: string;
  schema: Schema;
  statusLabel: string;
  passSound?: boolean;
  /** Never finishes: «until finish» export is unavailable. */
  endless?(params: Parameters): boolean;
  validate(params: Parameters): string | null;
  create(params: Parameters, seed: number): Run;
};

export function definePreset<S extends Schema>(schema: S, config: Omit<Preset, 'schema' | 'validate' | 'create'> & {
  validate(params: Parameters<S>): string | null;
  create(params: Parameters<S>, seed: number): Run;
}): Preset {
  return {
    ...config, schema,
    validate,
    create(params, seed) {
      const error = validate(params);
      if (error) throw new Error(error);
      return config.create(params as Parameters<S>, seed);
    },
  };

  function validate(params: Parameters) {
    for (const [key, field] of Object.entries(schema)) {
      const value = params[key];
      const valid = field.kind === 'number'
        ? typeof value === 'number' && Number.isFinite(value) && value >= field.min && value <= field.max
          && Math.abs((value - field.min) / field.step - Math.round((value - field.min) / field.step)) < 1e-7
        : typeof value === 'string' && (field.kind === 'color' ? /^#[0-9a-f]{6}$/i.test(value) : Object.hasOwn(field.options, value));
      if (!valid) return `Проверьте параметр «${field.label}».`;
    }
    return config.validate(params as Parameters<S>);
  }
}

export function defaults(schema: Schema): Parameters {
  return Object.fromEntries(Object.entries(schema).map(([key, field]) => [key, field.initial]));
}

export function quantize(value: number, field: NumberField) {
  const scaled = field.min + Math.round((value - field.min) / field.step) * field.step;
  return +Math.min(field.max, Math.max(field.min, scaled)).toFixed(8);
}
