/** Administrators are the GitHub logins or numeric ids listed in ADMIN_GITHUB_USERS (comma separated, logins are case-insensitive). */
export function isAdminUser(githubId: string, githubLogin: string | undefined, list: string): boolean {
  const allowed = list.split(",").map((entry) => entry.trim().toLowerCase()).filter(Boolean);
  return allowed.includes(githubId) || (githubLogin !== undefined && allowed.includes(githubLogin.toLowerCase()));
}
