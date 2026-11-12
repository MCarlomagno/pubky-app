import { NextRequest, NextResponse } from 'next/server';
import { FeedbackController } from '@/controllers/feedback/feedback';
import { handleApiError } from '@/libs/api/route-error-handler';
import { HttpStatusCode } from '@/libs/http/http.types';
import { readSupportRequest } from '@/server/support/request';

/**
 * API Route for feedback submission
 *
 * This endpoint receives feedback from the UI and processes it through
 * the controller layer following Franky's architecture.
 *
 * All validation is handled by the controller layer.
 * This route only parses the request body and delegates to the controller.
 */
export async function POST(request: NextRequest) {
  try {
    const parsed = await readSupportRequest(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;
    const { pubky, comment, name } = body;

    // Delegate to controller - validation happens there
    await FeedbackController.submit({ pubky, comment, name });

    return NextResponse.json({ message: 'Success' });
  } catch (error) {
    return handleApiError(error, 'api.feedback.POST');
  }
}

export async function GET() {
  return NextResponse.json(
    { error: 'Method not allowed. Use POST instead.' },
    { status: HttpStatusCode.METHOD_NOT_ALLOWED },
  );
}

export async function OPTIONS() {
  return new Response(null, {
    headers: {
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}
