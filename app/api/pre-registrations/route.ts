import { memberPreview } from '../member-preview';

export async function POST(request: Request) {
  return memberPreview(request, '/api/pre-registrations', 2048);
}
