import { memberPreview } from '../../member-preview';
import applications from '../../../../content/applications.json';

async function handle(request: Request, context: RouteContext<'/api/applications/[cohort]'>) {
  const { cohort } = await context.params;
  if (!Object.hasOwn(applications.cohorts, cohort)) return new Response(null, { status: 404 });
  return memberPreview(request, `/api/applications/${cohort}`, 128 * 1024);
}

export { handle as GET, handle as POST };
