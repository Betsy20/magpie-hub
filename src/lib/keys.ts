import type { Plugin } from "./data";

export const ownerKey = (provider: string, owner: string) => `${provider}:${owner.toLowerCase()}`;

export const pluginKey = (plugin: Pick<Plugin, "provider" | "owner" | "repo">) =>
  `${plugin.provider}:${plugin.owner.toLowerCase()}/${plugin.repo}`;
