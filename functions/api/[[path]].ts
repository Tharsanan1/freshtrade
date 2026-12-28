export interface ApiServiceBinding {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

export interface ApiProxyEnv {
  API?: ApiServiceBinding;
}

export interface ApiProxyContext {
  request: Request;
  env: ApiProxyEnv;
}

export async function onRequest(context: ApiProxyContext): Promise<Response> {
  if (!context.env.API) {
    return new Response(
      JSON.stringify({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'API service binding is not configured',
        },
      }),
      {
        status: 503,
        headers: { 'content-type': 'application/json; charset=utf-8' },
      }
    );
  }

  return context.env.API.fetch(context.request);
}
