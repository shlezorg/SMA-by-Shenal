"use client";

import { createAuthClient } from "better-auth/react";

/** Browser auth client. Sign-in and password reset go through Better Auth's rate-limited HTTP API. */
export const authClient = createAuthClient();
