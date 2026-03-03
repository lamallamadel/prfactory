# DoD V5 SaaS

Date: 2026-03-03  
Audience: VP Eng, SecOps, Platform

## Definition of Done (10 points)

1. **Reproducible boot**
- `docker compose --profile core up -d --build` fonctionne sur machine vierge.
- `docker compose ps` montre tous les services `core` en état `Up`.

2. **Health endpoints**
- `GET /healthz` répond `200` pour:
  - `control-plane:8090`
  - `orchestrator:8080`
  - `policy-gate:8081`
  - `vcs-adapter:8082`
  - `executor-adapter:8083`

3. **Tenant lifecycle**
- Bootstrap tenant réussi.
- API key utilisable sur endpoints protégés.
- Session JWT login fonctionnel (si activé dans l’environnement).

4. **Zone policy**
- CRUD zones opérationnel.
- Policy Gate applique les contraintes:
  - allowlists (hosts/repos/tools),
  - budgets (tool calls, iterations, executor minutes).

5. **Intent -> Run end-to-end**
- Création d’intent réussie.
- Démarrage de run réussi.
- Progression run observable (`queued -> running -> completed|failed`).

6. **Evidence & audit**
- Audit events/witness chain persistés.
- Export audit disponible (endpoint opérationnel + documentation d’usage).

7. **Concurrency fairness**
- Limites par tenant appliquées (semaphore Redis).
- Queues séparées (plan/execute/vcs) sans starvation observée en test de charge basique.

8. **Webhook automation**
- Ingestion webhook + vérification de signature/token opérationnelles.
- Rule engine exécute les règles attendues.
- Idempotence active via déduplication dispatch.

9. **Observability minimum viable**
- Logs structurés avec corrélation `tenantId` + `runId`.
- Endpoint KPI disponible sans crash de service.
- En local, un warning KPI est toléré uniquement s’il est documenté et non bloquant pour un POC client.

10. **Release governance**
- `docs/changes/v50-hotfix.md` présent et à jour.
- `scripts/smoke/saas-core.sh` présent et exécutable (CI recommandé).
- Docker `dev/prod` séparés et `infra/docker-compose.yml` profilé (`core/billing/runner`).
- `docs/spec/executor-backends.md` explicite le statut backends (`k8s` prêt prod, `dagger` experimental/disabled).

## Exit Criteria

V5 SaaS est validé uniquement si les 10 points ci-dessus sont satisfaits avec preuves d’exécution (logs, commandes, sorties de smoke test, endpoints).
