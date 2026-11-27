// Synthetic response from the Mini App login endpoint in openapi.json.
export function clientSession(provider = "telegram") {
  return {
    accessToken: "test-only",
    expiresAt: "2099-01-01T00:00:00Z",
    audience: "client",
    botKey: null,
    user: {
      id: "fa000000-0000-4000-8000-000000000001",
      provider,
      providerUserId: 123,
      username: null,
      displayName: null,
      role: "client",
    },
  };
}
