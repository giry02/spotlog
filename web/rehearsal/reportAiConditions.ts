import { requestedPlanningPlaceCount } from '../src/planningConditions.ts';

export {
  requestedPlanningLocality as reportLocality,
  isInPlanningLocality as isInReportLocality,
  unverifiedPlanningConditions as reportUnverifiedConditions,
  contradictoryNightCount as reportNightCountIssue,
} from '../src/planningConditions.ts';

export function reportRequestedPlaceCount(prompt: string) {
  const { count, issue } = requestedPlanningPlaceCount(prompt, 8);
  return { count: count ?? 3, issue };
}
