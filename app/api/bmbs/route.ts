import {
  dispatchBmbsAction,
  handleHealthCheck,
} from '@/src/server/bmbs/dispatcher';

export async function GET() {
  return handleHealthCheck();
}

export async function POST(request: Request) {
  return dispatchBmbsAction(request);
}
