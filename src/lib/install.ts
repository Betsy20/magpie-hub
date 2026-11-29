import { copyWithToast } from "./clipboard";
import type { Plugin } from "./data";

export function installOrCopy(plugin: Plugin | undefined, canOpenInMagpie: boolean) {
  if (!plugin) return;

  if (plugin.npmVersion && canOpenInMagpie) {
    window.location.href = `magpie://plugin?name=${encodeURIComponent(plugin.npmName ?? plugin.repo)}`;
    window.setTimeout(() => {
      if (document.visibilityState === "visible" && document.hasFocus()) {
        void copyWithToast(plugin.install, "没检测到 magpie 打开，安装命令已复制");
      }
    }, 1200);
    return;
  }

  void copyWithToast(plugin.install, "安装命令已复制");
}
