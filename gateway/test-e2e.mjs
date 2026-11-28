// 端到端验证：v1.0 /api/models/execute -> 插件脚本 -> 网关(8190) -> ComfyUI(8188)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const stored = await (await fetch("http://127.0.0.1:17371/api/storage/scripts/state")).json();
const scripts = stored.value.state.pluginScripts;
const imageScript = scripts.find((s) => s.id === "comfyui-image");
if (!imageScript) throw new Error("未找到 comfyui-image 脚本");

const body = {
    action: "image",
    call: {
        groupId: "comfyui-group",
        model: "image-qwen21",
        scriptId: "comfyui-image",
        script: imageScript.source,
        systemPrompt: "",
        reasoningEffort: "auto",
    },
    prompt: "a red apple on a white table",
    options: { size: "256x256", count: 1 },
};

console.log("提交到 v1.0 /api/models/execute ...");
const started = Date.now();
const res = await fetch("http://127.0.0.1:17371/api/models/execute", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
});
console.log(`HTTP ${res.status}`);
const text = await res.text();
console.log(`耗时 ${((Date.now() - started) / 1000).toFixed(1)}s, 响应 ${text.length} 字节`);
console.log(text.slice(0, 500));
