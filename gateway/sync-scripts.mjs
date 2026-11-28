// 把插件里的 CallScript 源码同步到 v1.0 本地服务的 storage，
// 让服务端 assertCallScript 能校验通过（否则浏览器首次打开前无法用脚本调用）。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const sourceFile = path.join(ROOT, "plugins", "comfyui-canvas", "src", "call-scripts.ts");
const text = fs.readFileSync(sourceFile, "utf8");

function extractRaw(name) {
    const marker = `const ${name} = String.raw\``;
    const start = text.indexOf(marker);
    if (start < 0) throw new Error(`未找到 ${name}`);
    const bodyStart = start + marker.length;
    const end = text.indexOf("`;", bodyStart);
    if (end < 0) throw new Error(`${name} 未闭合`);
    return text.slice(bodyStart, end);
}

const scripts = [
    {
        id: "comfyui-image",
        name: "ComfyUI 网关生图",
        description: "走本地网关（8190）：Qwen Image 2.1 / MOSS 加速 / Krea2 二采 / Z-Image。支持文生图、图生图、局部重绘。",
        capability: "image",
        source: extractRaw("imageSource"),
    },
    {
        id: "comfyui-video",
        name: "ComfyUI 网关视频",
        description: "走本地网关（8190）：MiniMax H3 视频生成，无参考图时为文生图模式，含进度查询与下载。",
        capability: "video",
        source: extractRaw("videoSource"),
    },
];

const payload = {
    value: {
        state: { scripts: [], removedBuiltinIds: [], pluginScripts: scripts },
        version: 1,
    },
    clientId: "comfyui-sync",
};

const url = "http://127.0.0.1:17371/api/storage/scripts/state";
const res = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
});
const body = await res.text();
console.log(`同步脚本 HTTP ${res.status}: ${body.slice(0, 300)}`);
