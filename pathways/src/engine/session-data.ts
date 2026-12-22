/** What a person has ticked or typed. Typed notes stay in memory and are never stored. */
export interface Responses {
  /** Checklist node id or outcome section key -> ticked item text. */
  ticks: Record<string, string[]>;
  notes: Record<string, string>;
}
export const noResponses = (): Responses => ({ ticks: {}, notes: {} });
