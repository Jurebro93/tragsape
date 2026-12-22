import type { ArticleStatus } from "@/lib/content/types";

/**
 * Tijek objave članka: nacrt → na pregledu → odobreno → objavljeno. Čista logika koju dijele
 * poslužiteljske akcije i sučelje, pa obje strane uvijek odlučuju isto. Bazu ovo ne zamjenjuje:
 * ograničenje `articles_publish_gate` odbija objavu bez vlasnikova odobrenja.
 *
 * Pregled veterinara je neobavezan (odluka vlasnika 26. 11. 2026.): zdravstveni članak se objavljuje i
 * prije njega, a stranica tada sama prikazuje napomenu da ga veterinar nije pregledao.
 */

export type ReviewState = {
  status: ArticleStatus;
  needsVetReview: boolean;
  vetReviewedAt: string | null;
  ownerApprovedAt: string | null;
};

export function vetReviewMissing(state: Pick<ReviewState, "needsVetReview" | "vetReviewedAt">): boolean {
  return state.needsVetReview && state.vetReviewedAt === null;
}

export const WORKFLOW_INTENTS = [
  "submit_review",
  "vet_review",
  "approve",
  "publish",
  "unpublish",
  "to_draft",
] as const;
export type WorkflowIntent = (typeof WORKFLOW_INTENTS)[number];

export function isWorkflowIntent(value: string): value is WorkflowIntent {
  return (WORKFLOW_INTENTS as readonly string[]).includes(value);
}

/** Stanja iz kojih korak redovito kreće. Pregled veterinara može se upisati i objavljenom članku. */
const INTENT_FROM: Record<WorkflowIntent, readonly ArticleStatus[]> = {
  submit_review: ["draft"],
  vet_review: ["in_review", "approved", "published"],
  approve: ["in_review"],
  publish: ["approved"],
  unpublish: ["published"],
  to_draft: ["archived"],
};

/**
 * Smije li poslužitelj pokušati korak iz zadanog stanja. Ovdje se gleda samo redoslijed koraka;
 * smije li članak doista biti objavljen, odlučuje baza. Odobrenje se može dati i članku koji je
 * označen kao odobren, a odobrenja nema (takvo stanje nastaje samo mimo sučelja).
 */
export function intentPermitted(state: ReviewState, intent: WorkflowIntent): boolean {
  if (intent === "approve" && state.status === "approved") {
    return state.ownerApprovedAt === null;
  }
  return INTENT_FROM[intent].includes(state.status);
}

/** Koraci koje sučelje nudi u zadanom stanju. Zdravstvenom članku uz njih se nudi i upis pregleda. */
export function allowedIntents(state: ReviewState): WorkflowIntent[] {
  const vetReview: WorkflowIntent[] = state.needsVetReview ? ["vet_review"] : [];
  switch (state.status) {
    case "draft":
      return ["submit_review"];
    case "in_review":
      return [...vetReview, "approve"];
    case "approved":
      return [...vetReview, publishBlocker(state) === null ? "publish" : "approve"];
    case "published":
      return [...vetReview, "unpublish"];
    case "archived":
      return ["to_draft"];
  }
}

export type PublishBlocker = "not_approved";

/** Zašto se članak još ne može objaviti; null znači da je sve na mjestu. */
export function publishBlocker(state: ReviewState): PublishBlocker | null {
  if (state.ownerApprovedAt === null || (state.status !== "approved" && state.status !== "published")) {
    return "not_approved";
  }
  return null;
}

export type EditEffect = { clearVetReview: boolean };

/**
 * Što izmjena znači za pregled: vrijedi za točno onaj tekst koji je pregledan, pa ga izmjena teksta
 * ili izvora briše, u kojem god stanju članak bio. Stanje članka i vlasnikovo odobrenje se ne mijenjaju:
 * objavljen članak ostaje objavljen, a stranica opet prikazuje napomenu da pregleda nema.
 */
export function reviewAfterEdit(current: ReviewState, edit: { contentChanged: boolean }): EditEffect {
  return { clearVetReview: edit.contentChanged && current.vetReviewedAt !== null };
}

/** Izmjena koja briše upisani pregled traži izričitu potvrdu prije spremanja. */
export function editNeedsConfirmation(effect: EditEffect): boolean {
  return effect.clearVetReview;
}
