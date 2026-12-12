import { APICallError, RetryError } from "ai";
import { Problem, type Vendor } from "./model";

// Provider exceptions can contain the request, CV text or credentials.
// Only send fixed messages and the HTTP status to the browser.
export function providerProblem(provider: Vendor, failure: unknown): Problem {
  const error = RetryError.isInstance(failure) ? failure.lastError : failure;
  const api = APICallError.isInstance(error) ? error : undefined;
  const status = api?.statusCode;
  const prefix = provider + (status ? " (" + status + ")" : "") + " · ";
  const issue = (message: string) => new Problem(prefix + message);
  if (status === 401)
    return issue(
      "Authentification refusée. Vérifiez la clé API utilisée pour cette tâche dans Réglages.",
    );
  if (status === 403)
    return issue(
      "Accès refusé. Vérifiez les permissions du projet, de la clé API et du modèle.",
    );
  if (status === 404)
    return issue(
      "Modèle introuvable ou inaccessible. Vérifiez son identifiant et son accès dans votre compte API.",
    );
  if (api) {
    const details = [api.message, api.responseBody].join(" ");
    if (
      status === 402 ||
      /insufficient_quota|credit_balance_exhausted|spend_limit_exceeded|usage_limit_exceeded|billing_error|credit balance|spend limit|exceeded your current quota/i.test(
        details,
      )
    )
      return issue(
        "Vérifiez les crédits, la facturation API et le plafond du projet chez le fournisseur.",
      );
    if (status === 429)
      return issue(
        "Limite de requêtes atteinte. Patientez avant de réessayer et vérifiez les limites API.",
      );
    if (
      status === 413 ||
      /context_length_exceeded|prompt is too long/i.test(details)
    )
      return issue(
        "Texte trop long. Raccourcissez la description ou le profil.",
      );
    if (status === 400 || status === 422)
      return issue(
        "Requête refusée. Vérifiez le modèle sélectionné et les paramètres de la tâche.",
      );
  }
  if (
    status === 408 ||
    status === 504 ||
    (error instanceof Error &&
      ["AbortError", "TimeoutError"].includes(error.name))
  )
    return issue(
      "Délai de réponse dépassé. Réessayez avec un texte plus court.",
    );
  if (status && status >= 500)
    return issue("Service temporairement indisponible. Réessayez plus tard.");
  if (api && !status)
    return issue("Connexion au fournisseur impossible. Réessayez plus tard.");
  return issue(
    "Impossible de lire la réponse du modèle. Vérifiez le modèle sélectionné dans Réglages.",
  );
}
