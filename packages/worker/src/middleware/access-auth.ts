// Access JWT authentication middleware for browser endpoint
// Verifies Cloudflare Access JWT using jose library
// - localhost: verify supplied JWTs; otherwise require API keys downstream.
// - bat-ingest.*: skip (handled by apiKeyAuth)
// - bat.*: require valid Access JWT, set context flag on success

import type { Context, Next } from "hono";
import { createLocalJWKSet, createRemoteJWKSet, jwtVerify } from "jose";

import type { AppEnv } from "../types.js";
import { isLocalhost, isMachineEndpoint } from "./entry-control.js";

// Cache JWKS to avoid fetching on every request
let jwksCache: ReturnType<typeof createRemoteJWKSet> | null = null;
let jwksCacheTeamDomain: string | null = null;

function getJWKS(teamDomain: string) {
	if (jwksCache && jwksCacheTeamDomain === teamDomain) {
		return jwksCache;
	}
	jwksCache = createRemoteJWKSet(new URL(`https://${teamDomain}/cdn-cgi/access/certs`));
	jwksCacheTeamDomain = teamDomain;
	return jwksCache;
}

export async function accessAuth(c: Context<AppEnv>, next: Next) {
	const host =
		c.env?.ENVIRONMENT === "production"
			? new URL(c.req.url).hostname
			: c.req.header("host") || new URL(c.req.url).hostname;
	// localhost: skip Access JWT, continue with apiKeyAuth (local dev / E2E tests)
	if (isLocalhost(host) && !c.req.header("Cf-Access-Jwt-Assertion")) {
		return next();
	}

	// bat-ingest.* endpoint: already handled by entryControl, skip to apiKeyAuth
	if (isMachineEndpoint(host)) {
		return next();
	}

	// Public route: no JWT required
	if (c.req.path === "/api/live") {
		return next();
	}

	// bat.* endpoint: require Access JWT
	const teamDomain = c.env.CF_ACCESS_TEAM_DOMAIN;
	const aud = c.env.CF_ACCESS_AUD;

	// Fail closed: if Access is not configured on browser endpoint, reject
	// This prevents the fallback-to-apiKeyAuth path that could be bypassed
	// with a forged Cf-Access-Jwt-Assertion header
	if (!(teamDomain && aud)) {
		return c.json(
			{
				error: "Access authentication not configured. Set CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD.",
			},
			500,
		);
	}

	const jwt = c.req.header("Cf-Access-Jwt-Assertion");
	if (!jwt) {
		return c.json({ error: "Missing Access JWT" }, 401);
	}

	try {
		const jwks =
			c.env.ENVIRONMENT === "development" &&
			isLocalhost(new URL(c.req.url).hostname) &&
			c.env.CF_ACCESS_LOCAL_JWKS
				? createLocalJWKSet(JSON.parse(c.env.CF_ACCESS_LOCAL_JWKS))
				: getJWKS(teamDomain);
		const verified = await jwtVerify(jwt, jwks, {
			issuer: `https://${teamDomain}`,
			audience: aud,
		});
		if (typeof verified.payload.email === "string" && verified.payload.email.includes("@"))
			c.set("accessPrincipal", `email:${verified.payload.email.toLowerCase()}`);
		else if (typeof verified.payload.common_name === "string" && verified.payload.common_name)
			c.set("accessPrincipal", `service:${verified.payload.common_name}`);
	} catch {
		return c.json({ error: "Invalid Access JWT" }, 403);
	}

	// Set context flag: JWT signature verified successfully
	// apiKeyAuth checks this flag, not the raw header
	c.set("accessAuthenticated", true);

	return next();
}
