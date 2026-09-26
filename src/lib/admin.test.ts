import { describe, expect, it } from "vitest";

import { isAdminUser } from "./admin";

describe("isAdminUser", () => {
  it("matches a login regardless of case and whitespace", () => {
    expect(isAdminUser("1", "EinsLucaaa", " einslucaaa , someone ")).toBe(true);
  });

  it("matches a numeric id", () => {
    expect(isAdminUser("583231", "renamed", "583231")).toBe(true);
  });

  it("is closed when the list is empty or does not match", () => {
    expect(isAdminUser("1", "octocat", "")).toBe(false);
    expect(isAdminUser("1", "octocat", "hubot, 2")).toBe(false);
    expect(isAdminUser("1", undefined, "octocat")).toBe(false);
  });
});
