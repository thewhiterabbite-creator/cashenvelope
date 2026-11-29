import { setupConvexAuth } from "@convex-dev/auth/server";
import { setupUsernamePassword } from "@convex-dev/auth/methods/username-password/server";
import { components, internal } from "./_generated/api";

// Phones pause the app when you swipe away; a 1-minute pass (the default) often expired before it could renew.
const auth = setupConvexAuth({
  component: components.auth,
  accessTokenTtlSeconds: 60 * 60,                 // 1 hour (the maximum)
  sessionMaxLifetimeSeconds: 90 * 24 * 60 * 60,   // stay signed in up to 90 days
});
export const { signOut, refreshSession, isAuthenticated } = auth;

export const { signUpWithUsernamePassword, signInWithUsernamePassword, changePassword } =
  setupUsernamePassword(auth, {
    component: components.authPassword,
    usernameComponent: components.authUsername,
  }).attachUserCallbacks({ createUser: internal.users.createUserPassword });
